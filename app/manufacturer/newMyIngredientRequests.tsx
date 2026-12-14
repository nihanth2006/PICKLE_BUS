import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import {
  newSupplierHubService,
  SupplierHubRequirementWithSupplier,
} from '@/services/newSupplierHubService';

export default function NewMyIngredientRequestsScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);

  const [requirements, setRequirements] = useState<SupplierHubRequirementWithSupplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setErrorMsg(null);
    const res = await newSupplierHubService.getManufacturerRequirements();
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to load your ingredient enquiries.');
      setLoading(false);
      return;
    }
    setRequirements(res.requirements ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useFocusEffect(
    useCallback(() => {
      loadRequests();
    }, [loadRequests])
  );

  const handleCancel = async (reqId: string) => {
    setBusyId(reqId);
    const res = await newSupplierHubService.respondToRequirement(reqId, { action: 'cancel' });
    setBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Unable to cancel request.');
      return;
    }
    showToast('Ingredient enquiry cancelled.');
    loadRequests();
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="My Ingredient Requests" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" />
          <Text style={styles.kicker}>SUPPLIER HUB PROCUREMENT ENQUIRIES</Text>
          <Text style={styles.title}>Submitted Enquiries ({requirements.length})</Text>
          <Text style={styles.sub}>
            Track supplier confirmations, stock reservations, or continue price and delivery discussions privately.
          </Text>
          <Button
            title="Browse Supplier Hub"
            compact
            onPress={() => router.push('/manufacturer/newSupplierHub')}
          />
        </View>

        {errorMsg && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={Burgundy.redText} />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {loading ? (
          <Text style={styles.loadingText}>Loading your ingredient enquiries...</Text>
        ) : requirements.length === 0 ? (
          <EmptyState
            icon="cart-outline"
            title="No ingredient requests submitted yet"
            description="Browse live raw material listings in Supplier Hub and send your quantity and delivery dates."
            actionLabel="Open Supplier Hub"
            onAction={() => router.push('/manufacturer/newSupplierHub')}
          />
        ) : (
          <View style={styles.list}>
            {requirements.map((req) => {
              const tone =
                req.status === 'confirmed' || req.status === 'fulfilled'
                  ? 'green'
                  : req.status === 'rejected' || req.status === 'cancelled'
                  ? 'red'
                  : 'amber';
              return (
                <View key={req.id} style={[styles.card, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={22} variant="default" />
                  <View style={styles.rowBetween}>
                    <Text style={styles.supplierName}>{req.supplierBusinessName || 'Supplier Partner'}</Text>
                    <StatusBadge label={req.status.toUpperCase()} tone={tone} />
                  </View>
                  <Text style={styles.itemTitle}>
                    {req.ingredientName} · {req.requiredQuantityKg} kg
                  </Text>
                  <Text style={styles.metaText}>
                    Grade: {req.requiredQualityGrade} · Purchase: {req.desiredPurchaseDate} · Delivery: {req.desiredDeliveryDate}
                  </Text>
                  <Text style={styles.metaText}>
                    Godown: {req.godownName} ({req.supplierCity}, {req.supplierState})
                  </Text>
                  <Text style={styles.metaText}>Deliver To: {req.manufacturerDeliveryLocation}</Text>
                  {req.supplierResponseNote ? (
                    <Text style={styles.noteText}>Supplier Note: {req.supplierResponseNote}</Text>
                  ) : null}

                  <View style={styles.btnRow}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Open Chat"
                        variant="chilli"
                        compact
                        leftIcon={<Ionicons name="chatbubble-outline" size={14} color={Burgundy.cream} />}
                        onPress={() =>
                          router.push({
                            pathname: '/manufacturer/newManufacturerChatConversation',
                            params: {
                              listingId: req.ingredientListingId,
                              requirementId: req.id,
                              requestId: req.id,
                              supplierId: req.supplierUserId,
                              ingredientName: req.ingredientName,
                              requestedQty: String(req.requiredQuantityKg),
                              purchaseDate: req.desiredPurchaseDate,
                              deliveryDate: req.desiredDeliveryDate,
                              godownName: req.godownName,
                              supplierCity: req.supplierCity,
                              supplierState: req.supplierState,
                            },
                          })
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Listing"
                        variant="secondary"
                        compact
                        onPress={() =>
                          router.push({
                            pathname: '/manufacturer/newSupplierIngredientDetails',
                            params: { listingId: req.ingredientListingId },
                          })
                        }
                      />
                    </View>
                    {(req.status === 'confirmed' || req.status === 'fulfilled') && (
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Material Receiving"
                          variant="turmeric"
                          compact
                          onPress={() =>
                            router.push({
                              pathname: '/manufacturer/newMaterialReceiving',
                              params: { poId: (req as any).purchaseOrderId || req.id },
                            })
                          }
                        />
                      </View>
                    )}
                    {(req.status === 'pending' || req.status === 'in_discussion' || req.status === 'confirmed') && (
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Cancel"
                          variant="danger"
                          compact
                          loading={busyId === req.id}
                          onPress={() => handleCancel(req.id)}
                        />
                      </View>
                    )}
                  </View>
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
  scroll: {
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 90,
    gap: 14,
  },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.redText,
    backgroundColor: 'rgba(140, 20, 20, 0.35)',
  },
  errorText: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamMuted, textAlign: 'center', padding: 24 },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  supplierName: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  itemTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  metaText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  noteText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight, fontStyle: 'italic' },
  btnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 },
});
