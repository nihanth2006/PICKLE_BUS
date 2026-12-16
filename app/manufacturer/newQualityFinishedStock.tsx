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
import {
  NewWorkflowStepFooter,
  NewWorkflowStepTopBanner,
} from '@/components/manufacturer/newWorkflowStepChrome';
import { useAppStore } from '@/store/useAppStore';
import { formatWeight } from '@/utils/format';
import { supabase } from '@/lib/supabase';

export default function NewQualityFinishedStockScreen() {
  const router = useRouter();
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approvedQtyInput, setApprovedQtyInput] = useState('');
  const [rejectedQtyInput, setRejectedQtyInput] = useState('0');
  const [workflowTick, setWorkflowTick] = useState(0);
  const showToast = useAppStore((s) => s.showToast);

  const loadBatches = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);

    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) {
      setBatches([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('production_batches')
      .select('*')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      const qaBatches = data.filter((b: any) => {
        const st = String(b.status || '');
        return (
          st === 'READY_FOR_QA' ||
          st === 'PRESERVING' ||
          st === 'Production Completed' ||
          st === 'COMPLETED' ||
          st === 'RELEASED'
        );
      });
      setBatches(qaBatches);
    } else {
      setBatches([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  useFocusEffect(
    useCallback(() => {
      loadBatches();
    }, [loadBatches])
  );

  const handleApproveAndRelease = async (batch: any) => {
    if (!supabase) return;
    const totalQty = Number(batch.actual_kg || batch.target_kg || 50);
    const approvedQty = Number(approvedQtyInput || totalQty);
    const rejectedQty = Number(rejectedQtyInput || 0);

    if (approvedQty <= 0) {
      showToast('Enter valid approved quantity.');
      return;
    }
    if (approvedQty + rejectedQty > totalQty) {
      showToast('Approved + Rejected cannot exceed total batch output quantity.');
      return;
    }

    setApprovingId(batch.id);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const userId = userRes.user?.id;
      if (!userId) {
        showToast('Authenticated manufacturer session required.');
        return;
      }

      // Idempotent duplicate release guard: check if this batch already has a finished lot
      const { data: existingLot } = await supabase
        .from('finished_inventory_lots')
        .select('id')
        .eq('batch_id', batch.id)
        .eq('owner_id', userId)
        .maybeSingle();

      // 1. Update batch status to RELEASED scoped to owner
      await supabase
        .from('production_batches')
        .update({
          status: 'RELEASED',
          approved_quantity: approvedQty,
          rejected_quantity: rejectedQty,
          qa_approved_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', batch.id)
        .eq('owner_id', userId);

      // 2. Insert into finished_inventory_lots only if not already released
      if (!existingLot) {
        const lotId = `FIN-${String(batch.id).replace(/[^A-Za-z0-9]/g, '').slice(-8)}`;
        await supabase.from('finished_inventory_lots').insert({
          id: lotId,
          owner_id: userId,
          product_id: batch.product_id || 'prod-mango-01',
          product_name: batch.product_name || batch.raw_material || 'Pickle Product',
          batch_id: batch.id,
          lot_code: `LOT-${String(batch.id).slice(0, 6)}`,
          jar_size: '500 g',
          total_jars: Math.round(approvedQty * 2),
          accepted_jars: Math.round(approvedQty * 2),
          reserved_jars: 0,
          sold_jars: 0,
          selling_price: 350,
          status: 'Published',
          published_to_shop: true,
          expiry_date: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
        });
      }

      // 2b. Sync linked Preservation & Maturation batch to RELEASED for automatic FIFO allocation
      const { data: linkedPres } = await supabase
        .from('new_preservation_records')
        .select('id, allocated_quantity_kg')
        .eq('batch_id', batch.id)
        .eq('manufacturer_id', userId)
        .maybeSingle();

      if (linkedPres?.id) {
        const alreadyAllocated = Math.max(0, Number(linkedPres.allocated_quantity_kg ?? 0));
        const availKg = Math.max(0, approvedQty - alreadyAllocated);
        const nowIso = new Date().toISOString();
        await supabase
          .from('new_preservation_records')
          .update({
            fifo_status: availKg <= 0 ? 'EXHAUSTED' : 'RELEASED',
            maturation_status: 'Completed',
            original_quantity_kg: approvedQty,
            available_quantity_kg: availKg,
            actual_release_date: nowIso.slice(0, 10),
            released_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', linkedPres.id)
          .eq('manufacturer_id', userId);
      }

      // 3. Automatically update Customer Product stock
      const productId = batch.product_id || 'prod-mango-01';
      const { data: existingProd } = await supabase
        .from('customer_products')
        .select('id, price')
        .eq('id', productId)
        .maybeSingle();

      if (existingProd) {
        await supabase
          .from('customer_products')
          .update({ is_available: true })
          .eq('id', productId);
      }

      showToast(
        existingLot
          ? `Batch #${batch.id} was already released to Finished Stock.`
          : `Batch #${batch.id} approved! ${approvedQty} kg released to Finished Stock & Customer Explore.`
      );
      setApprovedQtyInput('');
      setRejectedQtyInput('0');
      setWorkflowTick((t) => t + 1);
      loadBatches();
    } catch (err: any) {
      showToast(err?.message || 'Failed to release stock.');
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="7. Quality Check & Finished Stock" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <NewWorkflowStepTopBanner stepNumber={7} refreshKey={workflowTick} />
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>QUALITY APPROVAL · STEP 7</Text>
          <Text style={styles.heroTitle}>Quality Check & Finished Stock</Text>
          <Text style={styles.heroSub}>
            Inspect preserved pickle batches, record approved quantities, and release finished stock into customer exploration.
          </Text>
        </View>

        {batches.length === 0 && !loading ? (
          <EmptyState
            icon="shield-checkmark-outline"
            title="No batches awaiting QA"
            description="Complete preservation batches to perform quality checks."
          />
        ) : (
          <View style={styles.list}>
            {batches.map((b) => {
              const st = String(b.status || 'PENDING');
              const totalQty = Number(b.actual_kg || b.target_kg || 50);

              return (
                <View key={b.id} style={[styles.card, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                  <View style={styles.topRow}>
                    <View style={styles.idWrap}>
                      <Text style={styles.batchId}>Batch #{b.id}</Text>
                      <Text style={styles.dateText}>Status: {st.replace('_', ' ')}</Text>
                    </View>
                    <StatusBadge label={st === 'RELEASED' ? 'RELEASED' : 'READY FOR QA'} tone={st === 'RELEASED' ? 'green' : 'amber'} />
                  </View>

                  <View style={styles.details}>
                    <Text style={styles.pickleName}>{b.product_name || b.raw_material || 'Pickle Batch'}</Text>
                    <Text style={styles.meta}>Total Prepared: {formatWeight(totalQty)}</Text>
                  </View>

                  {st !== 'RELEASED' ? (
                    <View style={styles.formSection}>
                      <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Approved Qty (kg)</Text>
                        <TextInput
                          style={styles.input}
                          placeholder={String(totalQty)}
                          placeholderTextColor="#6B7280"
                          keyboardType="numeric"
                          value={approvedQtyInput}
                          onChangeText={setApprovedQtyInput}
                        />
                      </View>
                      <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Rejected Qty (kg)</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="0"
                          placeholderTextColor="#6B7280"
                          keyboardType="numeric"
                          value={rejectedQtyInput}
                          onChangeText={setRejectedQtyInput}
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={styles.releasedBox}>
                      <Text style={styles.releasedText}>
                        Approved & Released: {formatWeight(Number(b.approved_quantity || totalQty))}
                      </Text>
                    </View>
                  )}

                  <View style={styles.footerRow}>
                    <View>
                      <Text style={styles.valLabel}>Action</Text>
                      <Text style={styles.valText}>{st === 'RELEASED' ? 'Available in Customer Shop' : 'Ready for QA Approval'}</Text>
                    </View>
                    {st !== 'RELEASED' ? (
                      <Button
                        title={approvingId === b.id ? 'Releasing...' : 'Approve & Release Stock'}
                        compact
                        disabled={approvingId === b.id}
                        onPress={() => handleApproveAndRelease(b)}
                      />
                    ) : (
                      <Button
                        title="View Customer Shop →"
                        compact
                        onPress={() => router.push('/manufacturer/newCustomerExploreStock')}
                      />
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <NewWorkflowStepFooter stepNumber={7} continueLabel="Next: Customer Explore Sync" />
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
  formSection: { flexDirection: 'row', gap: 10, marginTop: 4 },
  inputGroup: { flex: 1, gap: 4 },
  inputLabel: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  input: {
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: Burgundy.cream,
    fontFamily: Fonts.sansMedium,
    fontSize: 14,
  },
  releasedBox: { backgroundColor: 'rgba(34, 168, 96, 0.2)', padding: 10, borderRadius: Radii.md },
  releasedText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.mintText },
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
