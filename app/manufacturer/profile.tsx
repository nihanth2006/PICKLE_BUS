import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { buildDemandForecastReport } from '@/services/demandForecastingEngine';
import { useTranslation } from '@/lib/i18n';

export default function ManufacturerProfileScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const signOut = useAppStore((s) => s.signOut);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const manufacturerProducts = useAppStore((s) => s.manufacturerProducts);
  const digitizedNotebooks = useAppStore((s) => s.digitizedNotebooks);
  const customerOrders = useAppStore((s) => s.customerOrders);
  const customerProducts = useAppStore((s) => s.customerProducts);
  const pickleRecipes = useAppStore((s) => s.pickleRecipes);
  const inventoryLots = useAppStore((s) => s.inventoryLots);
  const finishedGoods = useAppStore((s) => s.finishedGoods);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const batches = useAppStore((s) => s.batches);
  const supplierOrders = useAppStore((s) => s.supplierOrders);

  const forecastSummary = useMemo(
    () =>
      buildDemandForecastReport({
        digitizedNotebooks,
        customerOrders,
        customerProducts,
        pickleRecipes,
        inventoryLots,
        finishedGoods,
        finishedInventoryLots,
        batches,
        supplierOrders,
        safetyStockPct: 0.15,
      }),
    [
      digitizedNotebooks,
      customerOrders,
      customerProducts,
      pickleRecipes,
      inventoryLots,
      finishedGoods,
      finishedInventoryLots,
      batches,
      supplierOrders,
    ]
  );

  const companyName = manufacturerProfile?.companyName || 'Sri Lakshmi Foods';
  const contactOwner =
    manufacturerProfile?.contactPersonName ||
    manufacturerProfile?.fullName ||
    customerUser?.fullName ||
    'K. Narayana';
  const designation = manufacturerProfile?.designation || 'Managing Owner';
  const cityState =
    [manufacturerProfile?.city, manufacturerProfile?.state].filter(Boolean).join(', ') ||
    'Hyderabad';
  const avatarText =
    companyName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';
  const statusLabel = manufacturerProfile?.status?.toUpperCase() || 'FSSAI LICENSED PLANT';
  const statusTone =
    manufacturerProfile?.status === 'Rejected' || manufacturerProfile?.status === 'Suspended'
      ? 'red'
      : manufacturerProfile?.status === 'Pending' ||
        manufacturerProfile?.status === 'Under Review'
      ? 'amber'
      : 'green';

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.profile.title')} showBack avatarText={avatarText} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarText}</Text>
          </View>
          <Text style={styles.name}>{companyName}</Text>
          <Text style={styles.sub}>
            {contactOwner} ({designation}) · {cityState}
          </Text>
          <View style={{ marginTop: 8 }}>
            <StatusBadge label={statusLabel} tone={statusTone} />
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>{t('manufacturer.profile.credentials')}</Text>
          {[
            [t('manufacturer.profile.businessType'), manufacturerProfile?.businessType || 'Sole Proprietorship'],
            [t('manufacturer.profile.panNumber'), manufacturerProfile?.panNumber || 'AABCS1429B'],
            [t('manufacturer.profile.gstin'), manufacturerProfile?.gstin || '36AABCS1429B1Z5'],
            [t('manufacturer.profile.fssaiLicense'), manufacturerProfile?.fssaiNumber || '13624012000481'],
            [
              t('manufacturer.profile.facilityAddress'),
              manufacturerProfile?.manufacturingUnitAddress ||
                'Plot 42, Jeedimetla Industrial Area, Hyderabad 500055',
            ],
            [
              t('manufacturer.profile.productionCapacity'),
              manufacturerProfile?.productionCapacity || '850 kg / shift',
            ],
            [
              t('manufacturer.profile.pickleSpecialties'),
              manufacturerProfile?.pickleTypes?.length
                ? manufacturerProfile.pickleTypes.join(', ')
                : 'Mango, Lemon, Gongura, Chilli Pickles',
            ],
            [
              t('manufacturer.profile.activeSkus'),
              manufacturerProducts.length > 0
                ? `${manufacturerProducts.length} registered pickle SKU(s)`
                : '12 traditional regional pickles',
            ],
          ].map(([k, v], idx, arr) => (
            <View key={k} style={[styles.row, idx === arr.length - 1 && styles.rowLast]}>
              <Text style={styles.lbl}>{k}</Text>
              <Text style={styles.val}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>{t('manufacturer.profile.qualityStandards')}</Text>
          {(manufacturerProfile?.hygieneCertifications
            ? manufacturerProfile.hygieneCertifications.split(',').map((s) => s.trim()).filter(Boolean)
            : [
                'FSSAI Hygiene & GMP Audit (2026)',
                'ISO 22000:2018 Food Safety Management',
                'Batch Lot Traceability Protocol',
              ]
          ).map((cert) => (
            <View key={cert} style={styles.certRow}>
              <Ionicons name="checkmark-circle" size={18} color={Burgundy.mintText} />
              <Text style={styles.certText}>{cert}</Text>
            </View>
          ))}
        </View>

        {/* DEMAND FORECASTING SECTION IN PROFILE INTERFACE */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.forecastHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.forecastKicker}>
                {t('manufacturer.profile.demandForecastingKicker')}
              </Text>
              <Text style={styles.cardTitle}>
                {t('manufacturer.profile.twoMonthOutlook', {
                  m1: forecastSummary.forecastMonth1Label,
                  m2: forecastSummary.forecastMonth2Label,
                })}
              </Text>
            </View>
            <StatusBadge
              label={`${forecastSummary.deduplication.approvedNotebooksEvaluated} ${t('statuses.APPROVED')}`}
              tone={
                forecastSummary.deduplication.approvedNotebooksEvaluated > 0
                  ? 'green'
                  : 'amber'
              }
            />
          </View>

          <View style={styles.forecastGrid}>
            <View style={styles.forecastTile}>
              <Text style={styles.forecastLbl}>{t('manufacturer.profile.combinedHistory')}</Text>
              <Text style={styles.forecastVal}>
                {forecastSummary.totalHistoricalKg.toLocaleString('en-IN')} kg
              </Text>
              <Text style={styles.forecastSub}>
                {forecastSummary.totalHistoricalNotebookKg} kg · {forecastSummary.totalHistoricalShopKg} kg
              </Text>
            </View>
            <View style={styles.forecastTile}>
              <Text style={styles.forecastLbl}>{t('manufacturer.profile.twoMonthForecast')}</Text>
              <Text style={[styles.forecastVal, { color: Burgundy.goldLight }]}>
                {forecastSummary.totalTwoMonthForecastKg.toLocaleString('en-IN')} kg
              </Text>
              <Text style={styles.forecastSub}>
                {forecastSummary.totalNetRecommendedProductionKg} kg
              </Text>
            </View>
          </View>

          {forecastSummary.deduplication.unapprovedNotebooksExcluded > 0 && (
            <View style={styles.pendingWarn}>
              <Ionicons name="alert-circle-outline" size={15} color={Burgundy.goldLight} />
              <Text style={styles.pendingWarnText}>
                {t('manufacturer.forecast.pendingLedgersWarn', {
                  count: forecastSummary.deduplication.unapprovedNotebooksExcluded,
                })}
              </Text>
            </View>
          )}

          {forecastSummary.productForecasts.slice(0, 3).map((pf) => (
            <View key={pf.productId} style={styles.skuForecastRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.skuForecastName}>{pf.productName}</Text>
                <Text style={styles.skuForecastMeta}>
                  {pf.forecastMethod} · {pf.confidence}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.skuForecastKg}>{pf.twoMonthForecastKg} kg</Text>
                <Text style={styles.skuForecastNet}>
                  {pf.netRecommendedProductionKg} kg
                </Text>
              </View>
            </View>
          ))}

          <View style={styles.forecastBtnRow}>
            <View style={{ flex: 1 }}>
              <Button
                title={t('manufacturer.profile.openDemandForecasting')}
                variant="primary"
                fullWidth
                leftIcon={<Ionicons name="trending-up-outline" size={16} color={Burgundy.creamBtnText} />}
                onPress={() => router.push('/manufacturer/demand-forecasting' as any)}
              />
            </View>
            <Button
              title={t('manufacturer.profile.notebookOcr')}
              variant="secondary"
              onPress={() => router.push('/manufacturer/notebook-digitization' as any)}
            />
          </View>
        </View>

        <Button
          title={t('manufacturer.profile.verificationStatusBtn')}
          variant="secondary"
          fullWidth
          onPress={() => router.push('/manufacturer/onboarding-status')}
          style={{ marginTop: 14 }}
        />

        {manufacturerProfile?.status === 'Approved' && (
          <Button
            title={t('manufacturer.profile.manageProductsBtn')}
            variant="secondary"
            fullWidth
            onPress={() => router.push('/manufacturer/products')}
            style={{ marginTop: 10 }}
          />
        )}

        <Button
          title={t('manufacturer.profile.signOut')}
          variant="secondary"
          fullWidth
          onPress={() => {
            signOut();
            router.replace('/auth/login');
          }}
          style={{ marginTop: 10 }}
        />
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
  header: { alignItems: 'center', paddingVertical: 18 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1.5,
    borderColor: Burgundy.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  name: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, marginTop: 3 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 12,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.card(Radii.lg),
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, marginBottom: 2 },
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
  certRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  certText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  forecastHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  forecastKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Burgundy.goldLight, marginBottom: 2 },
  forecastGrid: { flexDirection: 'row', gap: 10 },
  forecastTile: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    gap: 2,
    ...WebGlassStyle.card(Radii.md),
  },
  forecastLbl: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.creamMuted },
  forecastVal: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  forecastSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  pendingWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.sm,
    padding: 8,
  },
  pendingWarnText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight, flex: 1 },
  skuForecastRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  skuForecastName: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  skuForecastMeta: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  skuForecastKg: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  skuForecastNet: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  forecastBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
