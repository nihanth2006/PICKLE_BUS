import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { newBatchService } from '@/services/newBatchService';

export default function NewVerifiedBatchesScreen() {
  const router = useRouter();
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    newBatchService.fetchAllBatches().then((data) => {
      setBatches(data);
      setLoading(false);
    });
  }, []);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Verified Pre-Production Batches" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.cardTitle}>Production Batch Snapshots</Text>
          <Text style={styles.cardSub}>
            Here are all pre-production batches verified through the mandatory recipe gate and stored securely in Supabase.
          </Text>
        </View>

        <SectionTitle title={`Verified Batches (${batches.length})`} />

        {loading ? (
          <View style={styles.centerBox}>
            <Text style={styles.loadingText}>Loading verified batches from Supabase...</Text>
          </View>
        ) : batches.length === 0 ? (
          <View style={[styles.emptyCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Ionicons name="folder-open-outline" size={36} color={BrandPalette.blue} />
            <Text style={styles.emptyTitle}>No verified batches yet</Text>
            <Text style={styles.emptySub}>
              Complete a pre-production recipe verification to create and store your first batch snapshot.
            </Text>
            <Button
              title="Verify a Batch Now"
              compact
              onPress={() => router.push('/manufacturer/newBatchRecipeVerification')}
            />
          </View>
        ) : (
          <View style={styles.list}>
            {batches.map((b) => (
              <Pressable
                key={b.id || b.batch_id}
                onPress={() =>
                  router.push({
                    pathname: '/manufacturer/newBatchDetails',
                    params: { batchId: b.batch_id || b.id },
                  } as any)
                }
                style={({ pressed }) => [
                  styles.batchCard,
                  WebGlassStyle.card(20),
                  pressed && { opacity: 0.9 },
                ]}
              >
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                <View style={styles.rowBetween}>
                  <Text style={styles.batchId}>{b.batch_id}</Text>
                  <StatusBadge label={b.status ?? 'VERIFIED'} tone="green" />
                </View>
                <Text style={styles.pickleName}>{b.pickle_name}</Text>
                <Text style={styles.metaText}>Recipe: {b.recipe_id} (Ver {b.recipe_version})</Text>
                <Text style={styles.metaText}>Verified by: {b.verified_by}</Text>
                <Text style={styles.dateText}>Created: {new Date(b.verified_date || b.created_at).toLocaleString()}</Text>

                <View style={styles.ingBox}>
                  <Text style={styles.ingTitle}>Ingredients Verified ({b.ingredient_snapshot?.length ?? 0}):</Text>
                  {b.ingredient_snapshot?.map((ing: any, idx: number) => (
                    <Text key={idx} style={styles.ingItem}>
                      • {ing.name} ({ing.quantity} {ing.unit})
                    </Text>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 4 }}>
                  <Text style={{ fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blue }}>Open Batch Details</Text>
                  <Ionicons name="chevron-forward" size={14} color={BrandPalette.blue} />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  centerBox: { padding: 32, alignItems: 'center' },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: BrandPalette.textSecondary },
  card: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, lineHeight: 17 },
  emptyCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark, marginTop: 4 },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, textAlign: 'center', marginBottom: 6 },
  list: { gap: 12 },
  batchCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.blue },
  pickleName: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  metaText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  dateText: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textMuted, marginTop: 2 },
  ingBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: Radii.md,
    padding: 10,
    marginTop: 6,
    gap: 2,
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  ingTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.emeraldDark, marginBottom: 2 },
  ingItem: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textDark },
});
