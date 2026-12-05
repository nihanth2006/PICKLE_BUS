import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { FilterChips } from '@/components/common/FilterChips';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function QuotationComparisonScreen() {
  const router = useRouter();
  const suppliers = useAppStore((s) => s.supplierComparisons);
  const createManufacturerPO = useAppStore((s) => s.createManufacturerPO);
  const setActiveConversation = useAppStore((s) => s.setActiveConversation);
  const showToast = useAppStore((s) => s.showToast);

  const [ingredient, setIngredient] = useState('Raw Mango · 1,200 kg');

  const handleIssuePO = (supplierName: string, pricePerKg: number) => {
    createManufacturerPO(supplierName, ingredient.split('·')[0].trim(), 1200, pricePerKg);
    router.push('/manufacturer/purchase-orders');
  };

  return (
    <View style={styles.root}>
      <TopBar title="Quotation Comparison" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Rule-based FPO ranking</Text>
        <Text style={styles.sub}>
          Weighted scoring: Quality (30%) · On-time Delivery (25%) · Price (25%) · Stock Availability (20%)
        </Text>

        <FilterChips
          options={['Raw Mango · 1,200 kg', 'Green Chilli · 400 kg', 'Lemon · 800 kg']}
          selected={ingredient}
          onSelect={setIngredient}
        />

        <View style={styles.disclaimerBox}>
          <Ionicons name="information-circle-outline" size={18} color={Colors.blue} />
          <Text style={styles.disclaimerText}>
            Scores reflect transparent deterministic weights from historical FPO records. Always verify compliance documents before issuing a PO.
          </Text>
        </View>

        {suppliers.map((sup, idx) => (
          <View key={sup.id} style={[styles.card, idx === 0 && styles.topCard]}>
            <View style={styles.topRow}>
              <View style={styles.rankBadge}>
                <Text style={styles.rankText}>#{idx + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.supName}>{sup.name}</Text>
                <Text style={styles.supLoc}>{sup.location} · {sup.fssaiOrReg}</Text>
              </View>
              <View style={styles.scorePill}>
                <Text style={styles.scoreNum}>{sup.score}</Text>
                <Text style={styles.scoreLbl}>/100</Text>
              </View>
            </View>

            <View style={styles.rateRow}>
              <Text style={styles.rateText}>{formatINR(sup.pricePerKg)}/kg</Text>
              <Text style={styles.availText}>{formatWeight(sup.availableKg)} ready</Text>
              <StatusBadge
                label={`Docs: ${sup.docsStatus}`}
                tone={sup.docsStatus === 'Reviewed' ? 'green' : 'amber'}
              />
            </View>

            <View style={styles.breakdown}>
              {[
                ['Quality (30%)', sup.qualityScore],
                ['Delivery (25%)', sup.deliveryScore],
                ['Price (25%)', sup.priceScore],
                ['Availability (20%)', sup.availabilityScore],
              ].map(([lbl, val]) => (
                <View key={String(lbl)} style={styles.metricRow}>
                  <Text style={styles.metricLbl}>{lbl}</Text>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${Number(val)}%` }]} />
                  </View>
                  <Text style={styles.metricVal}>{val}</Text>
                </View>
              ))}
            </View>

            <View style={styles.actions}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Issue PO"
                  compact
                  onPress={() => handleIssuePO(sup.name, sup.pricePerKg)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Request quote"
                  variant="secondary"
                  compact
                  onPress={() => showToast(`RFQ sent to ${sup.name} for ${ingredient}`)}
                />
              </View>
              <Button
                variant="ghost"
                compact
                leftIcon={<Ionicons name="chatbubble-outline" size={17} color={Colors.primaryGreen} />}
                onPress={() => {
                  setActiveConversation('conv-4');
                  router.push('/shared/chat');
                }}
              />
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.ink, marginTop: 14 },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, marginTop: 3, marginBottom: 10 },
  disclaimerBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Colors.blueSoft,
    borderRadius: Radii.md,
    padding: 11,
    marginVertical: 10,
    alignItems: 'center',
  },
  disclaimerText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.blue, flex: 1, lineHeight: 16 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    marginBottom: 12,
    gap: 12,
  },
  topCard: { borderColor: Colors.primaryGreen, borderWidth: 1.5 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  supName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
  supLoc: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  scorePill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: Colors.darkGreen,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.md,
  },
  scoreNum: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.goldLight },
  scoreLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.mintText },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.creamWarm,
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  rateText: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.darkGreen },
  availText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.ink },
  breakdown: { gap: 6 },
  metricRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, width: 105 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Colors.creamDark, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryGreen, borderRadius: 3 },
  metricVal: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.ink, width: 24, textAlign: 'right' },
  actions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});
