import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerBatchDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const batches = useAppStore((s) => s.batches);
  const updateBatchStatus = useAppStore((s) => s.updateBatchStatus);

  const batch = batches.find((b) => b.id === id);

  const [reviewNote, setReviewNote] = useState('Salt variance verified against sensory sample; safe for release.');
  const [blockConfirm, setBlockConfirm] = useState(false);

  if (!batch) {
    return (
      <View style={styles.root}>
        <TopBar title="Batch Details" showBack avatarText="SL" />
        <EmptyState
          icon="flask-outline"
          title="Batch not found"
          description="Unable to locate this production batch record."
          actionLabel="Back to production"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const pct = Math.min(100, Math.round((batch.actualKg / Math.max(batch.targetKg, 1)) * 100));
  const tone =
    batch.status === 'COMPLETED'
      ? 'green'
      : batch.status === 'QUALITY REVIEW' || batch.status === 'BLOCKED'
      ? 'red'
      : batch.status === 'AWAITING APPROVAL'
      ? 'amber'
      : 'blue';

  return (
    <View style={styles.root}>
      <TopBar title={batch.id} showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <Text style={styles.batchId}>{batch.id}</Text>
            <StatusBadge label={batch.status} tone={tone} />
          </View>
          <Text style={styles.title}>{batch.productName}</Text>
          <Text style={styles.meta}>
            {batch.recipeVersion} · Lead {batch.operator} · {batch.startedAt}
          </Text>

          <View style={styles.progBlock}>
            <View style={styles.progHead}>
              <Text style={styles.progLbl}>Actual vs Target Yield</Text>
              <Text style={styles.progVal}>
                {batch.actualKg} / {batch.targetKg} kg ({pct}%)
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pct}%` }]} />
            </View>
          </View>
        </View>

        {/* Validation Centre */}
        <Text style={styles.sectionTitle}>Batch validation centre</Text>
        <View style={styles.card}>
          {batch.validations.map((val, idx) => {
            const vTone =
              val.status === 'PASS' ? 'green' : val.status === 'FAIL' ? 'red' : 'grey';
            return (
              <View
                key={val.id}
                style={[styles.valRow, idx === batch.validations.length - 1 && styles.rowLast]}
              >
                <Ionicons
                  name={
                    val.status === 'PASS'
                      ? 'checkmark-circle'
                      : val.status === 'FAIL'
                      ? 'close-circle'
                      : 'ellipse-outline'
                  }
                  size={20}
                  color={
                    val.status === 'PASS'
                      ? Colors.primaryGreen
                      : val.status === 'FAIL'
                      ? Colors.chiliRed
                      : Colors.muted
                  }
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.valTitle}>{val.title}</Text>
                  <Text style={styles.valDetail}>{val.detail}</Text>
                </View>
                <StatusBadge label={val.status} tone={vTone} />
              </View>
            );
          })}
        </View>

        {/* Raw Material Consumption */}
        <Text style={styles.sectionTitle}>Raw material consumption</Text>
        <View style={styles.card}>
          {batch.lotsUsed.length === 0 ? (
            <Text style={styles.emptyLots}>Lots will be allocated once batch enters production.</Text>
          ) : (
            batch.lotsUsed.map((lot, idx) => (
              <View
                key={`${lot.ingredient}-${lot.lotId}`}
                style={[styles.lotRow, idx === batch.lotsUsed.length - 1 && styles.rowLast]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.lotName}>{lot.ingredient}</Text>
                  <Text style={styles.lotId}>{lot.lotId}</Text>
                </View>
                <Text style={styles.lotQty}>{lot.quantityLabel}</Text>
              </View>
            ))
          )}
        </View>

        {/* Authorized QA Release Review */}
        {batch.status !== 'COMPLETED' && (
          <View style={styles.reviewCard}>
            <Text style={styles.reviewHeading}>Authorized quality release review</Text>
            <Text style={styles.reviewSub}>
              Every batch decision is recorded to the plant audit trail under Owner / QA Lead credentials.
            </Text>
            <TextInput
              value={reviewNote}
              onChangeText={setReviewNote}
              placeholder="Enter QA release or hold note..."
              multiline
              style={styles.input}
            />
            <View style={styles.btnStack}>
              <Button
                title="Approve & complete batch"
                fullWidth
                leftIcon={<Ionicons name="checkmark-circle-outline" size={18} color={Colors.white} />}
                onPress={() => updateBatchStatus(batch.id, 'COMPLETED', reviewNote)}
              />
              {batch.status !== 'BLOCKED' && (
                <Button
                  title="Place batch on QA hold"
                  variant="danger"
                  fullWidth
                  onPress={() => setBlockConfirm(true)}
                />
              )}
            </View>
          </View>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={blockConfirm}
        title="Block batch from jar filling?"
        message={`Holding ${batch.id} prevents finished-goods transfer until QA clears the variance.`}
        confirmLabel="Hold batch"
        danger
        onConfirm={() => {
          updateBatchStatus(batch.id, 'BLOCKED', `Placed on QA hold: ${reviewNote}`);
          setBlockConfirm(false);
        }}
        onCancel={() => setBlockConfirm(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  heroCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.white, marginTop: 4 },
  meta: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  progBlock: { marginTop: 12, gap: 6 },
  progHead: { flexDirection: 'row', justifyContent: 'space-between' },
  progLbl: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.mintText },
  progVal: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.goldLight },
  track: { height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.turmericYellow, borderRadius: 4 },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink, marginTop: 18, marginBottom: 8 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
  },
  valRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  rowLast: { borderBottomWidth: 0 },
  valTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  valDetail: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  lotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  lotName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  lotId: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  lotQty: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.primaryGreen },
  emptyLots: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  reviewCard: {
    marginTop: 18,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 10,
  },
  reviewHeading: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.darkGreen },
  reviewSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, lineHeight: 16 },
  input: {
    minHeight: 68,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.creamWarm,
    padding: 11,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.ink,
    textAlignVertical: 'top',
  },
  btnStack: { gap: 10 },
});
