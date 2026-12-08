import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function SupplierQualityCertificateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const records = useAppStore((s) => s.qualityRecords);
  const showToast = useAppStore((s) => s.showToast);

  const rec = records.find((r) => r.id === id) ?? records[0];

  if (!rec) {
    return (
      <BurgundyCanvas>
        <View style={styles.root}>
          <TopBar title="Quality Certificate" showBack avatarText="GS" />
          <EmptyState
            icon="shield-checkmark-outline"
            title="Certificate not found"
            description="Unable to locate this lot inspection certificate."
            actionLabel="Go back"
            onAction={() => router.back()}
          />
        </View>
      </BurgundyCanvas>
    );
  }

  const tone =
    rec.status === 'ACCEPTED' ? 'green' : rec.status === 'REVIEW DUE' ? 'amber' : 'red';

  return (
    <BurgundyCanvas>
      <View style={styles.root}>
        <TopBar title="Lot Certificate" showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.certCard}>
            <FrostedBackdrop variant="elevated" intensity={28} />
            <View style={styles.certTop}>
              <View style={styles.sealIcon}>
                <Ionicons name="shield-checkmark" size={24} color={Burgundy.creamBtnText} />
              </View>
              <StatusBadge label={rec.status} tone={tone} />
            </View>
            <Text style={styles.certNo}>{rec.certificateNo}</Text>
            <Text style={styles.certTitle}>{rec.ingredientName}</Text>
            <Text style={styles.certSub}>Lot {rec.lotId} · {rec.origin}</Text>
          </View>

        <View style={styles.card}>
          <FrostedBackdrop intensity={22} />
          <Text style={styles.cardHeading}>Inspection measurements</Text>
          {[
            ['Inspection date', rec.inspectionDate],
            ['QA Inspector', rec.inspector],
            ['Moisture reading', rec.moisturePct],
            ['Grade assessment', rec.gradeResult],
            ['FPO Registration', 'FPO-AP-0241 · GreenHarvest FPO'],
          ].map(([k, v], idx, arr) => (
            <View key={k} style={[styles.row, idx === arr.length - 1 && styles.rowLast]}>
              <Text style={styles.lbl}>{k}</Text>
              <Text style={styles.val}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <FrostedBackdrop intensity={22} />
          <Text style={styles.cardHeading}>Traceability & QA notes</Text>
          <Text style={styles.notes}>{rec.notes}</Text>
          <View style={styles.traceItem}>
            <Ionicons name="leaf-outline" size={16} color={Burgundy.mintText} />
            <Text style={styles.traceText}>
              Farm-gate harvest logged in Chittoor cluster & tagged with FPO lot barcode.
            </Text>
          </View>
          <View style={styles.traceItem}>
            <Ionicons name="cube-outline" size={16} color={Burgundy.mintText} />
            <Text style={styles.traceText}>
              Crate sample inspection completed before dispatch allocation.
            </Text>
          </View>
        </View>

        <Button
          title="Share certificate with buyer"
          fullWidth
          leftIcon={<Ionicons name="share-outline" size={17} color={Burgundy.creamBtnText} />}
          onPress={() => showToast(`Certificate ${rec.certificateNo} shared in buyer chat`)}
          style={{ marginTop: 6 }}
        />
        </ScrollView>
      </View>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  certCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 6,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(24),
  },
  certTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sealIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Burgundy.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certNo: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, marginTop: 6 },
  certTitle: { fontFamily: Fonts.serif, fontSize: 25, color: Burgundy.cream },
  certSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  card: {
    marginTop: 14,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  cardHeading: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, marginBottom: 2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  lbl: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  val: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream, textAlign: 'right', flex: 1, marginLeft: 12 },
  notes: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20, color: Burgundy.creamSoft },
  traceItem: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.mintBg,
    borderWidth: 1,
    borderColor: 'rgba(167, 227, 184, 0.28)',
    padding: 10,
    borderRadius: Radii.sm,
    alignItems: 'center',
  },
  traceText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.mintText, flex: 1 },
});
