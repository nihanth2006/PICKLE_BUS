import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatWeight } from '@/utils/format';
import { supabase } from '@/lib/supabase';

export default function NewPreservationManagementScreen() {
  const router = useRouter();
  const [batches, setBatches] = useState<any[]>([]);
  const [preservationMap, setPreservationMap] = useState<Map<string, any>>(new Map());
  const [loading, setLoading] = useState(true);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [storageLoc, setStorageLoc] = useState('Traditional Oil Seal Vat #3');
  const [processDetails, setProcessDetails] = useState('Ceramic Barni Oil Immersion Curing (14 days)');
  const [remarks, setRemarks] = useState('Optimal oil seal and temperature maintained');
  const showToast = useAppStore((s) => s.showToast);

  const loadData = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);

    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) {
      setBatches([]);
      setPreservationMap(new Map());
      setLoading(false);
      return;
    }

    const [{ data: bData }, { data: pData }] = await Promise.all([
      supabase
        .from('production_batches')
        .select('*')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('new_preservation_records')
        .select('*')
        .eq('manufacturer_id', userId),
    ]);

    setBatches(bData ?? []);

    const map = new Map<string, any>();
    for (const p of pData ?? []) {
      map.set(p.batch_id, p);
    }
    setPreservationMap(map);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const handleStartPreservation = async (batch: any) => {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) {
      showToast('Please sign in as a Manufacturer to start preservation.');
      return;
    }

    const actualQty = Number(batch.actual_kg || batch.target_kg || 50);
    const presId = `PRES-${Math.floor(100000 + Math.random() * 900000)}`;
    const expectedDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

    const { error: insErr } = await supabase.from('new_preservation_records').insert({
      id: presId,
      manufacturer_id: userId,
      batch_id: batch.id,
      product_name: batch.product_name || batch.raw_material || 'Pickle Batch',
      recipe_version: batch.recipe_version || '1.0',
      actual_quantity_kg: actualQty,
      storage_location: storageLoc,
      process_details: processDetails,
      remarks,
      preservation_start_date: new Date().toISOString().slice(0, 10),
      expected_completion_date: expectedDate,
      maturation_status: 'In Progress',
    });

    if (insErr) {
      showToast(insErr.message || 'Failed to start preservation.');
      return;
    }

    await supabase
      .from('production_batches')
      .update({ status: 'PRESERVING', updated_at: new Date().toISOString() })
      .eq('id', batch.id)
      .eq('owner_id', userId);

    showToast(`Preservation started for Batch #${batch.id}!`);
    setActiveBatchId(null);
    loadData();
  };

  const handleMarkReadyForQA = async (batchId: string, presRecordId: string) => {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) return;

    await supabase
      .from('new_preservation_records')
      .update({ maturation_status: 'Ready for Quality Check', updated_at: new Date().toISOString() })
      .eq('id', presRecordId)
      .eq('manufacturer_id', userId);

    await supabase
      .from('production_batches')
      .update({ status: 'READY_FOR_QA', updated_at: new Date().toISOString() })
      .eq('id', batchId)
      .eq('owner_id', userId);

    showToast('Batch marked Ready for Quality Check! Now available in Step 7.');
    loadData();
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="6. Preservation & Maturation" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>TRADITIONAL MATURATION · STEP 6</Text>
          <Text style={styles.heroTitle}>Preservation & Maturation</Text>
          <Text style={styles.heroSub}>
            Preserve completed production batches in traditional oil seal vats until ready for quality inspection and release.
          </Text>
        </View>

        {batches.length === 0 && !loading ? (
          <EmptyState
            icon="flask-outline"
            title="No production batches found"
            description="Complete a production batch in Production Management to begin preservation."
            actionLabel="Go to Production"
            onAction={() => router.push('/manufacturer/newProductionManagement')}
          />
        ) : (
          <View style={styles.list}>
            {batches.map((b) => {
              const pres = preservationMap.get(b.id);
              const isPreserving = Boolean(pres);
              const matStatus = pres?.maturation_status || 'Not Started';
              const tone =
                matStatus === 'Ready for Quality Check' || matStatus === 'Completed'
                  ? 'green'
                  : matStatus === 'In Progress'
                  ? 'amber'
                  : 'blue';

              const actualQty = Number(b.actual_kg || b.target_kg || 50);

              return (
                <View key={b.id} style={[styles.card, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                  <View style={styles.topRow}>
                    <View style={styles.idWrap}>
                      <Text style={styles.batchId}>Batch #{b.id}</Text>
                      <Text style={styles.dateText}>Completed: {b.updated_at ? b.updated_at.slice(0, 10) : 'Today'}</Text>
                    </View>
                    <StatusBadge label={matStatus} tone={tone} />
                  </View>

                  <View style={styles.details}>
                    <Text style={styles.pickleName}>{b.product_name || b.raw_material || 'Pickle Batch'}</Text>
                    <Text style={styles.meta}>
                      Actual Output Quantity: {formatWeight(actualQty)} · v{b.recipe_version || '1.0'}
                    </Text>
                    {isPreserving ? (
                      <>
                        <Text style={styles.storage}>Storage: {pres.storage_location}</Text>
                        <Text style={styles.storage}>Expected Ready: {pres.expected_completion_date}</Text>
                        {pres.remarks ? <Text style={styles.remarks}>Notes: {pres.remarks}</Text> : null}
                      </>
                    ) : null}
                  </View>

                  {!isPreserving ? (
                    activeBatchId === b.id ? (
                      <View style={styles.formSection}>
                        <Text style={styles.formTitle}>Start Preservation Details</Text>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Storage Location / Container</Text>
                          <TextInput
                            style={styles.input}
                            value={storageLoc}
                            onChangeText={setStorageLoc}
                            placeholderTextColor="#6B7280"
                          />
                        </View>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Process Details</Text>
                          <TextInput
                            style={styles.input}
                            value={processDetails}
                            onChangeText={setProcessDetails}
                            placeholderTextColor="#6B7280"
                          />
                        </View>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Remarks</Text>
                          <TextInput
                            style={styles.input}
                            value={remarks}
                            onChangeText={setRemarks}
                            placeholderTextColor="#6B7280"
                          />
                        </View>
                        <View style={styles.btnRow}>
                          <Button title="Cancel" variant="secondary" compact onPress={() => setActiveBatchId(null)} />
                          <Button title="START PRESERVATION" compact onPress={() => handleStartPreservation(b)} />
                        </View>
                      </View>
                    ) : (
                      <View style={styles.footerRow}>
                        <View>
                          <Text style={styles.valLabel}>Status</Text>
                          <Text style={styles.valText}>Ready to Begin Preservation</Text>
                        </View>
                        <Button title="Open Preservation Form" compact onPress={() => setActiveBatchId(b.id)} />
                      </View>
                    )
                  ) : (
                    <View style={styles.footerRow}>
                      <View>
                        <Text style={styles.valLabel}>Maturation Status</Text>
                        <Text style={styles.valText}>{matStatus}</Text>
                      </View>
                      {matStatus !== 'Ready for Quality Check' ? (
                        <Button
                          title="Mark Ready for QA"
                          compact
                          onPress={() => handleMarkReadyForQA(b.id, pres.id)}
                        />
                      ) : (
                        <Button
                          title="Proceed to Step 7 →"
                          compact
                          onPress={() => router.push('/manufacturer/newQualityFinishedStock')}
                        />
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 110 },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  idWrap: { gap: 2 },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  dateText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  details: { gap: 3 },
  pickleName: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  meta: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  storage: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  remarks: { fontFamily: Fonts.sans, fontStyle: 'italic', fontSize: 11, color: Burgundy.goldLight },
  formSection: { backgroundColor: Burgundy.glassDark, padding: 12, borderRadius: Radii.lg, gap: 8, marginTop: 4 },
  formTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  inputGroup: { gap: 3 },
  inputLabel: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  input: {
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: Burgundy.cream,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
  },
  btnRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 224, 190, 0.15)',
    paddingTop: 10,
    marginTop: 4,
  },
  valLabel: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  valText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
});
