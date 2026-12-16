import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { newOpenRequestService, OpenRequestRecord } from '@/services/newOpenRequestService';
import { newSupplierHubService } from '@/services/newSupplierHubService';
import { ManufacturerHubRequirement } from '@/services/newSupplierHubRules';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

export default function NewIncomingRequestsScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const [privateRequests, setPrivateRequests] = useState<ManufacturerHubRequirement[]>([]);
  const [requests, setRequests] = useState<OpenRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyPrivateId, setBusyPrivateId] = useState<string | null>(null);

  // Selected request for details modal & quotation response
  const [selectedRequest, setSelectedRequest] = useState<OpenRequestRecord | null>(null);
  const [offeredQty, setOfferedQty] = useState('');
  const [offeredPrice, setOfferedPrice] = useState('');
  const [responseMessage, setResponseMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    const [hubRes, openData] = await Promise.all([
      newSupplierHubService.getSupplierDashboard().catch(() => ({ ok: false, requirements: [] })),
      newOpenRequestService.getMyRequests('all', {
        userId: manufacturerProfile?.id || customerUser?.id,
        companyName: manufacturerProfile?.companyName,
        fullName:
          manufacturerProfile?.contactPersonName ||
          manufacturerProfile?.fullName ||
          customerUser?.fullName,
      }),
    ]);

    if (hubRes.ok && Array.isArray(hubRes.requirements)) {
      setPrivateRequests(hubRes.requirements);
    } else {
      setPrivateRequests([]);
    }

    const published = openData.filter((r) => r.status !== 'draft' && r.status !== 'cancelled');
    setRequests(published);
    setLoading(false);
  }, [manufacturerProfile?.companyName, manufacturerProfile?.contactPersonName, manufacturerProfile?.fullName, manufacturerProfile?.id, customerUser?.fullName, customerUser?.id]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useFocusEffect(
    useCallback(() => {
      loadRequests();
    }, [loadRequests])
  );

  const filteredPrivateRequests = privateRequests.filter((r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      r.ingredientName.toLowerCase().includes(q) ||
      r.manufacturerBusinessName.toLowerCase().includes(q) ||
      r.manufacturerDeliveryLocation.toLowerCase().includes(q) ||
      r.godownName.toLowerCase().includes(q)
    );
  });

  const filteredRequests = requests.filter((r) => {
    const matchesSearch =
      r.ingredientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.deliveryLocation.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.ingredientCategory.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.manufacturerName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  const handlePrivateAction = async (
    req: ManufacturerHubRequirement,
    action: 'confirm' | 'reject' | 'fulfill'
  ) => {
    setBusyPrivateId(req.id);
    const res = await newSupplierHubService.respondToRequirement(req.id, {
      action,
      acceptedQuantityKg: action === 'confirm' ? req.requiredQuantityKg : undefined,
      proposedDeliveryDate: action === 'confirm' ? req.desiredDeliveryDate : undefined,
      note:
        action === 'confirm'
          ? `Accepted ${req.requiredQuantityKg} kg from ${req.godownName}`
          : action === 'fulfill'
          ? 'Dispatched from godown stock'
          : 'Unable to fulfill requirement at this time',
    });
    setBusyPrivateId(null);
    if (!res.ok) {
      showToast(res.error || 'Could not update private requirement.');
      return;
    }
    showToast(
      action === 'confirm'
        ? `Accepted ${req.requiredQuantityKg} kg for ${req.manufacturerBusinessName}. Now visible in Manufacturer Material Receiving.`
        : action === 'fulfill'
        ? 'Marked fulfilled / dispatched.'
        : 'Private request declined.'
    );
    loadRequests();
  };

  const handleContactChat = (req: OpenRequestRecord) => {
    router.push({
      pathname: '/supplier/newDirectManufacturerChat',
      params: { requestId: req.id },
    });
  };

  const handleSubmitQuotation = async () => {
    if (!selectedRequest) return;
    if (!responseMessage.trim()) {
      showToast('Please enter a message or quotation notes for the manufacturer.');
      return;
    }
    setSubmitting(true);
    const supplierId =
      role === 'supplier' && customerUser?.id ? customerUser.id : 'supplier-user-id';
    const res = await newOpenRequestService.submitResponse(
      selectedRequest.id,
      supplierId,
      responseMessage,
      offeredQty ? parseFloat(offeredQty) : undefined,
      offeredPrice ? parseFloat(offeredPrice) : undefined
    );
    setSubmitting(false);

    if (!res.ok) {
      showToast(res.error || 'Failed to submit response.');
      return;
    }

    showToast('Quotation & message successfully sent to Manufacturer!');
    setSelectedRequest(null);
    setResponseMessage('');
    setOfferedQty('');
    setOfferedPrice('');
    loadRequests();
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Incoming Manufacturer Requests" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>SUPPLIER PROCUREMENT HUB</Text>
              <Text style={styles.heroTitle}>Incoming Manufacturer Requests</Text>
              <Text style={styles.heroSub}>
                Review private requirements sent exclusively to your profile and respond directly to buyers.
              </Text>
            </View>
            <Button
              title="Refresh"
              compact
              variant="secondary"
              onPress={loadRequests}
            />
          </View>
        </View>

        {/* Search Bar */}
        <View style={[styles.searchBox, WebGlassStyle.card(16)]}>
          <FrostedBackdrop intensity={20} variant="default" highlightOpacity={0.15} />
          <Ionicons name="search" size={18} color={BrandPalette.blue} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by ingredient, category or location..."
            placeholderTextColor={BrandPalette.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={BrandPalette.textMuted} />
            </Pressable>
          )}
        </View>

        {filteredPrivateRequests.length > 0 && (
          <>
            <SectionTitle title={`Private Supplier Hub Requests (${filteredPrivateRequests.length})`} />
            <View style={styles.list}>
              {filteredPrivateRequests.map((req) => {
                const tone =
                  req.status === 'confirmed' || req.status === 'fulfilled'
                    ? 'green'
                    : req.status === 'rejected' || req.status === 'cancelled'
                    ? 'red'
                    : 'amber';
                return (
                  <View key={req.id} style={[styles.card, WebGlassStyle.card(20)]}>
                    <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                    <View style={styles.cardHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.catBadge}>PRIVATE DIRECT REQUEST</Text>
                        <Text style={styles.ingTitle}>{req.ingredientName}</Text>
                      </View>
                      <StatusBadge label={req.status.toUpperCase()} tone={tone} />
                    </View>

                    <View style={styles.metricsBox}>
                      <View style={styles.metricItem}>
                        <Text style={styles.mLabel}>REQUIRED QUANTITY</Text>
                        <Text style={styles.mVal}>{req.requiredQuantityKg.toLocaleString('en-IN')} kg</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <Text style={styles.mLabel}>QUALITY GRADE</Text>
                        <Text style={styles.mVal}>{req.requiredQualityGrade || 'Grade A'}</Text>
                      </View>
                      <View style={styles.metricItem}>
                        <Text style={styles.mLabel}>DELIVERY DATE</Text>
                        <Text style={styles.mVal}>{req.desiredDeliveryDate}</Text>
                      </View>
                    </View>

                    <View style={styles.infoRow}>
                      <Ionicons name="business-outline" size={14} color={BrandPalette.blue} />
                      <Text style={styles.infoText}>Manufacturer: {req.manufacturerBusinessName}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Ionicons name="location-outline" size={14} color={BrandPalette.emerald} />
                      <Text style={styles.infoText}>Delivery: {req.manufacturerDeliveryLocation}</Text>
                    </View>

                    <View style={styles.cardFooter}>
                      {(req.status === 'pending' || req.status === 'in_discussion') && (
                        <>
                          <View style={{ flex: 1 }}>
                            <Button
                              title="Accept Request"
                              compact
                              loading={busyPrivateId === req.id}
                              onPress={() => handlePrivateAction(req, 'confirm')}
                            />
                          </View>
                          <Button
                            title="Reject"
                            compact
                            variant="danger"
                            disabled={busyPrivateId === req.id}
                            onPress={() => handlePrivateAction(req, 'reject')}
                          />
                        </>
                      )}
                      {req.status === 'confirmed' && (
                        <View style={{ flex: 1 }}>
                          <Button
                            title="Mark Dispatched"
                            compact
                            variant="turmeric"
                            loading={busyPrivateId === req.id}
                            onPress={() => handlePrivateAction(req, 'fulfill')}
                          />
                        </View>
                      )}
                      <Button
                        title="Chat"
                        compact
                        variant="secondary"
                        onPress={() =>
                          router.push({
                            pathname: '/supplier/newDirectManufacturerChat',
                            params: {
                              requestId: req.id,
                              requirementId: req.id,
                              listingId: req.ingredientListingId,
                              manufacturerId: req.manufacturerUserId,
                              ingredientName: req.ingredientName,
                            },
                          })
                        }
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        <SectionTitle title={`Published Requirements (${filteredRequests.length})`} />

        {loading ? (
          <View style={styles.centerBox}>
            <Text style={styles.loadingText}>Loading manufacturer requests from Supabase...</Text>
          </View>
        ) : filteredRequests.length === 0 && filteredPrivateRequests.length === 0 ? (
          <View style={[styles.emptyCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Ionicons name="storefront-outline" size={38} color={Burgundy.goldLight} />
            <Text style={styles.emptyTitle}>No New Manufacturer Requests</Text>
            <Text style={styles.emptySub}>
              Private Supplier Hub requests addressed to your profile or Open Requests will appear here.
            </Text>
          </View>
        ) : filteredRequests.length === 0 ? null : (
          <View style={styles.list}>
            {filteredRequests.map((req) => {
              const tone =
                req.status === 'fulfilled'
                  ? 'green'
                  : req.status === 'responses_received' || req.status === 'in_discussion'
                  ? 'blue'
                  : 'amber';
              return (
                <View key={req.id} style={[styles.card, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                  
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.catBadge}>{req.ingredientCategory}</Text>
                      <Text style={styles.ingTitle}>{req.ingredientName}</Text>
                    </View>
                    <StatusBadge label={req.status.toUpperCase()} tone={tone} />
                  </View>

                  <View style={styles.metricsBox}>
                    <View style={styles.metricItem}>
                      <Text style={styles.mLabel}>REQUIRED QUANTITY</Text>
                      <Text style={styles.mVal}>{req.requiredQuantity.toLocaleString('en-IN')} {req.unit}</Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={styles.mLabel}>TARGET BUDGET</Text>
                      <Text style={styles.mVal}>
                        {req.maximumExpectedPrice ? `${formatINR(req.maximumExpectedPrice)}/${req.unit}` : 'Negotiable'}
                      </Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={styles.mLabel}>DELIVERY DATE</Text>
                      <Text style={styles.mVal}>{req.requiredDeliveryDate}</Text>
                    </View>
                  </View>

                  {req.manufacturerName && (
                    <View style={styles.infoRow}>
                      <Ionicons name="business-outline" size={14} color={BrandPalette.blue} />
                      <Text style={styles.infoText}>Manufacturer: {req.manufacturerName}</Text>
                    </View>
                  )}

                  <View style={styles.infoRow}>
                    <Ionicons name="location-outline" size={14} color={BrandPalette.emerald} />
                    <Text style={styles.infoText}>Delivery: {req.deliveryLocation}</Text>
                  </View>

                  {req.qualityGrade && (
                    <View style={styles.infoRow}>
                      <Ionicons name="shield-checkmark-outline" size={14} color={BrandPalette.emeraldDark} />
                      <Text style={styles.infoText}>Quality: {req.qualityGrade}</Text>
                    </View>
                  )}

                  <View style={styles.cardFooter}>
                    <Button
                      title="View Details"
                      compact
                      variant="secondary"
                      onPress={() => {
                        setSelectedRequest(req);
                        setOfferedQty(String(req.requiredQuantity));
                        setOfferedPrice(req.maximumExpectedPrice ? String(req.maximumExpectedPrice) : '');
                      }}
                    />
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Contact Manufacturer"
                        compact
                        onPress={() => handleContactChat(req)}
                      />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Details & Quotation Modal */}
        <Modal
          visible={Boolean(selectedRequest)}
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedRequest(null)}
        >
          <Pressable style={styles.backdrop} onPress={() => setSelectedRequest(null)}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <FrostedBackdrop variant="elevated" intensity={38} />
              {selectedRequest ? (
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
                  <View style={styles.modalHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modalKicker}>MANUFACTURER OPEN REQUEST</Text>
                      <Text style={styles.modalTitle}>{selectedRequest.ingredientName}</Text>
                      <Text style={styles.modalSub}>{selectedRequest.ingredientCategory}</Text>
                    </View>
                    <Pressable onPress={() => setSelectedRequest(null)} style={styles.closeBtn}>
                      <Ionicons name="close" size={20} color={BrandPalette.textDark} />
                    </Pressable>
                  </View>

                  <View style={styles.detailGrid}>
                    {selectedRequest.manufacturerName && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailKey}>Manufacturer</Text>
                        <Text style={styles.detailVal}>{selectedRequest.manufacturerName}</Text>
                      </View>
                    )}
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Required Quantity</Text>
                      <Text style={styles.detailVal}>{selectedRequest.requiredQuantity.toLocaleString('en-IN')} {selectedRequest.unit}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Max Expected Price</Text>
                      <Text style={styles.detailVal}>
                        {selectedRequest.maximumExpectedPrice ? formatINR(selectedRequest.maximumExpectedPrice) + '/' + selectedRequest.unit : 'Open / Negotiable'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Delivery Location</Text>
                      <Text style={styles.detailVal}>{selectedRequest.deliveryLocation}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailKey}>Required Delivery Date</Text>
                      <Text style={styles.detailVal}>{selectedRequest.requiredDeliveryDate}</Text>
                    </View>
                    {selectedRequest.qualityGrade && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailKey}>Quality & Grade</Text>
                        <Text style={styles.detailVal}>{selectedRequest.qualityGrade}</Text>
                      </View>
                    )}
                    {selectedRequest.specifications && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailKey}>Specifications</Text>
                        <Text style={styles.detailVal}>{selectedRequest.specifications}</Text>
                      </View>
                    )}
                    {selectedRequest.additionalInstructions && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailKey}>Instructions</Text>
                        <Text style={styles.detailVal}>{selectedRequest.additionalInstructions}</Text>
                      </View>
                    )}
                  </View>

                  <SectionTitle title="Submit Quotation & Message" />
                  <View style={styles.formBox}>
                    <View style={styles.fieldRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Offered Quantity ({selectedRequest.unit})</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 500"
                          placeholderTextColor={BrandPalette.textMuted}
                          keyboardType="numeric"
                          value={offeredQty}
                          onChangeText={setOfferedQty}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Offered Price (₹/{selectedRequest.unit})</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 42"
                          placeholderTextColor={BrandPalette.textMuted}
                          keyboardType="numeric"
                          value={offeredPrice}
                          onChangeText={setOfferedPrice}
                        />
                      </View>
                    </View>
                    <View style={{ gap: 4 }}>
                      <Text style={styles.label}>Message / Terms *</Text>
                      <TextInput
                        style={[styles.input, styles.multiline]}
                        placeholder="Detail your lot availability, delivery dispatch date, quality guarantees..."
                        placeholderTextColor={BrandPalette.textMuted}
                        multiline
                        numberOfLines={3}
                        value={responseMessage}
                        onChangeText={setResponseMessage}
                      />
                    </View>
                  </View>

                  <View style={styles.modalActions}>
                    <Button
                      title="Open Business Chat"
                      variant="secondary"
                      onPress={() => {
                        setSelectedRequest(null);
                        handleContactChat(selectedRequest);
                      }}
                    />
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Submit Quotation"
                        loading={submitting}
                        onPress={handleSubmitQuotation}
                      />
                    </View>
                  </View>
                </ScrollView>
              ) : null}
            </Pressable>
          </Pressable>
        </Modal>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17, marginTop: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  searchInput: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream },
  tabsRow: { gap: 6, paddingVertical: 4 },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
  },
  tabPillActive: { backgroundColor: BrandPalette.blue, borderColor: BrandPalette.blueDark },
  tabText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamSoft },
  tabTextActive: { color: BrandPalette.white },
  centerBox: { padding: 32, alignItems: 'center' },
  loadingText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  emptyCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 4 },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, textAlign: 'center' },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  catBadge: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight, letterSpacing: 0.6 },
  ingTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 2 },
  metricsBox: {
    flexDirection: 'row',
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    gap: 8,
  },
  metricItem: { flex: 1, gap: 2 },
  mLabel: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted, letterSpacing: 0.5 },
  mVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  cardFooter: { flexDirection: 'row', gap: 8, marginTop: 4, alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.56)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: BrandPalette.white,
    borderTopWidth: 2,
    borderColor: BrandPalette.blue,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 14,
    maxHeight: '90%',
    ...Shadows.floating,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  modalKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.8, color: Burgundy.goldLight },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream, marginTop: 2 },
  modalSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailGrid: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    gap: 8,
  },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  detailKey: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamMuted },
  detailVal: { flex: 1, textAlign: 'right', fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  formBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    gap: 10,
  },
  fieldRow: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, marginBottom: 4 },
  input: {
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
  multiline: { height: 72, textAlignVertical: 'top' },
  modalActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});
