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
import { SectionTitle } from '@/components/common/SectionTitle';
import { useAppStore } from '@/store/useAppStore';
import { formatWeight } from '@/utils/format';

export default function ManufacturerProcurementScreen() {
  const router = useRouter();
  const rawMaterials = useAppStore((s) => s.supplierIngredients);
  const quotations = useAppStore((s) => s.quotations);
  const orders = useAppStore((s) => s.supplierOrders);
  const procurementRequests = useAppStore((s) => s.procurementRequests);
  const registeredFpos = useAppStore((s) => s.registeredFpos);

  const lowStock = rawMaterials.filter((i) => i.status !== 'Available');

  return (
    <BurgundyCanvas>
      <TopBar title="Procurement Hub" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <Text style={styles.kicker}>SOURCING NETWORK</Text>
          <Text style={styles.heroTitle}>Raw Ingredient Procurement</Text>
          <Text style={styles.heroSub}>
            {procurementRequests.length} procurement requests · {registeredFpos.length} registered FPOs · {orders.length} POs tracked
          </Text>
          <View style={styles.heroBtns}>
            <Button
              title="Find & Rank FPOs"
              variant="turmeric"
              compact
              onPress={() => router.push('/manufacturer/quotation-comparison')}
            />
            <Button
              title="Purchase orders"
              variant="secondary"
              compact
              onPress={() => router.push('/manufacturer/purchase-orders')}
            />
          </View>
        </View>

        {procurementRequests.length > 0 && (
          <>
            <SectionTitle title="Saved procurement requirements" />
            {procurementRequests.map((req) => (
              <Pressable
                key={req.id}
                onPress={() => router.push('/manufacturer/quotation-comparison')}
                style={styles.card}
              >
                <FrostedBackdrop />
                <View style={styles.topRow}>
                  <Text style={styles.rfqId}>{req.id}</Text>
                  <StatusBadge
                    label={req.status}
                    tone={req.status === 'ORDERED' ? 'green' : req.status === 'QUOTED' ? 'blue' : 'amber'}
                  />
                </View>
                <Text style={styles.title}>
                  {req.rawMaterial} · {formatWeight(req.requiredQuantity, req.unit)}
                </Text>
                <Text style={styles.meta}>
                  Grade {req.qualityGrade} · Max ₹{req.maxPricePerUnit}/{req.unit} · By {req.requiredDeliveryDate}
                </Text>
              </Pressable>
            ))}
          </>
        )}

        <SectionTitle title="Reorder alerts" />
        {lowStock.map((item) => (
          <View key={item.id} style={styles.card}>
            <FrostedBackdrop />
            <View style={styles.topRow}>
              <Text style={styles.title}>{item.name}</Text>
              <StatusBadge
                label={item.status}
                tone={item.status === 'Unavailable' ? 'red' : 'amber'}
              />
            </View>
            <Text style={styles.meta}>
              {item.grade} · Remaining: {formatWeight(item.availableKg, item.unit)}
            </Text>
            <Button
              title="Find & Rank FPOs"
              compact
              variant="secondary"
              onPress={() =>
                router.push(
                  `/manufacturer/quotation-comparison?material=${encodeURIComponent(item.name)}` as any
                )
              }
              style={{ marginTop: 8 }}
            />
          </View>
        ))}

        <SectionTitle title="Active supplier RFQs" />
        {quotations.map((q) => (
          <Pressable
            key={q.id}
            onPress={() => router.push('/manufacturer/quotation-comparison')}
            style={styles.card}
          >
            <FrostedBackdrop intensity={22} />
            <View style={styles.topRow}>
              <Text style={styles.rfqId}>{q.id}</Text>
              <StatusBadge
                label={q.status}
                tone={q.status === 'NEW' ? 'amber' : 'blue'}
              />
            </View>
            <Text style={styles.title}>{q.ingredientName} · {formatWeight(q.quantityKg, q.unit ?? 'kg')}</Text>
            <Text style={styles.meta}>
              Target delivery {q.deliveryBy} · {q.packaging}
            </Text>
          </Pressable>
        ))}

        <Pressable
          onPress={() => router.push('/shared/conversations')}
          style={styles.chatLinkCard}
        >
          <FrostedBackdrop variant="elevated" intensity={24} />
          <Ionicons name="chatbubble-ellipses-outline" size={20} color={Burgundy.goldLight} />
          <View style={{ flex: 1 }}>
            <Text style={styles.chatTitle}>Open supplier conversations</Text>
            <Text style={styles.chatSub}>Negotiate freight, crate sizes & QA records</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={Burgundy.creamMuted} />
        </Pressable>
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
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 5,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  heroBtns: { flexDirection: 'row', gap: 10, marginTop: 10 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 4,
    ...WebGlassStyle.card(Radii.lg),
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rfqId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  meta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  chatLinkCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 8,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...WebGlassStyle.card(Radii.lg),
  },
  chatTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  chatSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
});
