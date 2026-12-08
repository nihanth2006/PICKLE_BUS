import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { FilterChips } from '@/components/common/FilterChips';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import { translateStatus, useTranslation } from '@/lib/i18n';

export default function SupplierQuotationsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const quotations = useAppStore((s) => s.quotations);
  const [tab, setTab] = useState('NEW');
  const [sortBy, setSortBy] = useState('Deadline');

  const counts = useMemo(
    () => ({
      NEW: quotations.filter((q) => q.status === 'NEW').length,
      DRAFT: quotations.filter((q) => q.status === 'DRAFT').length,
      SUBMITTED: quotations.filter((q) => q.status === 'SUBMITTED').length,
      ACCEPTED: quotations.filter((q) => q.status === 'ACCEPTED').length,
    }),
    [quotations]
  );

  const visible = useMemo(() => {
    const list = quotations.filter((q) => q.status === tab);
    if (sortBy === 'Highest qty') {
      return [...list].sort((a, b) => b.quantityKg - a.quantityKg);
    }
    return list;
  }, [quotations, tab, sortBy]);

  return (
    <BurgundyCanvas>
      <View style={styles.root}>
        <TopBar title={t('supplier.screens.quotations')} showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <Text style={styles.heading}>{t('supplier.quotations.heading')}</Text>

        <TabBar
          activeKey={tab}
          onSelect={setTab}
          tabs={[
            { key: 'NEW', label: t('supplier.quotations.tabNew'), badge: counts.NEW },
            { key: 'DRAFT', label: t('supplier.quotations.tabDrafts'), badge: counts.DRAFT },
            { key: 'SUBMITTED', label: t('supplier.quotations.tabSubmitted'), badge: counts.SUBMITTED },
            { key: 'ACCEPTED', label: t('supplier.quotations.tabAccepted'), badge: counts.ACCEPTED },
          ]}
        />

        <View style={styles.sortRow}>
          <Text style={styles.sortLbl}>{t('supplier.quotations.sortBy')}</Text>
          <FilterChips
            options={['Deadline', 'Highest qty']}
            selected={sortBy}
            onSelect={setSortBy}
            getLabel={(opt) =>
              opt === 'Deadline'
                ? t('supplier.quotations.sortDeadline')
                : t('supplier.quotations.sortHighestQty')
            }
          />
        </View>

        <View style={styles.list}>
          {visible.length === 0 ? (
            <EmptyState
              icon="document-text-outline"
              title={t('supplier.quotations.emptyTitle')}
              description={t('supplier.quotations.emptyDesc')}
            />
          ) : (
            visible.map((q) => {
              const tone =
                q.status === 'ACCEPTED'
                  ? 'green'
                  : q.status === 'NEW'
                  ? 'amber'
                  : q.status === 'DECLINED'
                  ? 'red'
                  : 'blue';
              return (
                <Pressable
                  key={q.id}
                  onPress={() => router.push(`/supplier/quotation/${q.id}` as any)}
                  style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                >
                  <FrostedBackdrop intensity={22} />
                  <View style={styles.cardTop}>
                    <Text style={styles.quoteId}>{q.id}</Text>
                    <StatusBadge label={translateStatus(q.status)} tone={tone} />
                  </View>
                  <Text style={styles.buyer}>{q.manufacturerName}</Text>
                  <Text style={styles.item}>
                    {formatWeight(q.quantityKg)} · {q.ingredientName} ({q.grade})
                  </Text>
                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Ionicons name="time-outline" size={13} color={Burgundy.redText} />
                      <Text style={styles.deadlineText}>{q.timeRemaining}</Text>
                    </View>
                    <Text style={styles.deliverText}>
                      {t('supplier.quotations.deliverBy', { date: q.deliveryBy })}
                    </Text>
                  </View>
                  {q.offeredPricePerKg ? (
                    <Text style={styles.offerPreview}>
                      {t('supplier.quotations.yourQuoteLine', {
                        price: formatINR(q.offeredPricePerKg),
                        freight: formatINR(q.deliveryCharge ?? 0),
                      })}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })
          )}
        </View>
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
  heading: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream, marginTop: 14, marginBottom: 8 },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  sortLbl: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamMuted },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 5,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  pressed: { opacity: 0.9 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quoteId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  buyer: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream, marginTop: 2 },
  item: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  deadlineText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.redText },
  deliverText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  offerPreview: {
    marginTop: 6,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11,
    color: Burgundy.mintText,
    backgroundColor: Burgundy.mintBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
    overflow: 'hidden',
  },
});
