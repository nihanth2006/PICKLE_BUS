import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { translateStatus, useTranslation } from '@/lib/i18n';

export default function ManufacturerComplaintsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const complaints = useAppStore((s) => s.manufacturerComplaints);
  const updateComplaintSeverity = useAppStore((s) => s.updateComplaintSeverity);

  const openCount = complaints.filter((c) => c.severity !== 'RESOLVED').length;

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.complaints')} showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <Text style={styles.sumKicker}>{t('manufacturer.complaints.openIssues')}</Text>
          <Text style={styles.sumVal}>{t('manufacturer.more.complaintsBatchLinksSub', { count: openCount })}</Text>
          <Text style={styles.sumSub}>
            {t('manufacturer.dashboard.linkedToBatchesSub')}
          </Text>
        </View>

        <View style={styles.disclaimerBox}>
          <FrostedBackdrop />
          <Ionicons name="sparkles-outline" size={16} color={Burgundy.goldLight} />
          <Text style={styles.disclaimerText}>
            {t('manufacturer.complaints.tasteIntelSub')}
          </Text>
        </View>

        {complaints.map((cmp) => {
          const tone =
            cmp.severity === 'HIGH' ? 'red' : cmp.severity === 'RESOLVED' ? 'green' : 'amber';
          return (
            <View key={cmp.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.topRow}>
                <Text style={styles.cmpId}>{cmp.id} · {cmp.customerCity}</Text>
                <StatusBadge label={translateStatus(cmp.severity)} tone={tone} />
              </View>
              <Text style={styles.prodName}>{cmp.productName}</Text>
              <Text style={styles.quote}>{cmp.quote}</Text>
              <View style={styles.catBadge}>
                <Text style={styles.catText}>{cmp.suggestedCategory}</Text>
              </View>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/manufacturer/preservation',
                    params: { query: cmp.linkedBatch },
                  } as any)
                }
                style={styles.batchLink}
              >
                <Ionicons name="flask-outline" size={14} color={Burgundy.goldLight} />
                <Text style={styles.batchLinkText}>
                  {t('manufacturer.complaints.batchIdPrefix', { id: cmp.linkedBatch })} →
                </Text>
              </Pressable>

              {cmp.severity !== 'RESOLVED' && (
                <View style={styles.actions}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={t('manufacturer.complaints.markResolved')}
                      compact
                      onPress={() => updateComplaintSeverity(cmp.id, 'RESOLVED')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={translateStatus('HIGH')}
                      variant="secondary"
                      compact
                      onPress={() => updateComplaintSeverity(cmp.id, 'HIGH')}
                    />
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  summaryCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  sumKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  sumVal: { fontFamily: Fonts.serif, fontSize: 28, color: Burgundy.cream },
  sumSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  disclaimerBox: {
    position: 'relative',
    overflow: 'hidden',
    marginVertical: 12,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
    ...WebGlassStyle.card(Radii.md),
  },
  disclaimerText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight, flex: 1, lineHeight: 16 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    marginBottom: 12,
    gap: 8,
    ...WebGlassStyle.card(Radii.lg),
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cmpId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamMuted },
  prodName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  quote: { fontFamily: Fonts.serifItalic, fontSize: 15, color: Burgundy.creamSoft },
  catBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
  },
  catText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.cream },
  batchLink: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  batchLinkText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
