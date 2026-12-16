import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterChips } from '@/components/common/FilterChips';
import { getProductImageSource } from '@/data/mock/images';
import { pickLocalFile, uploadCustomerMedia } from '@/lib/supabaseStorage';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import {
  getOrderStatusLabel,
  normalizeOrderStatus,
  type ManagedCustomerOrder,
} from '@/services/newCustomerOrderRules';
import { fetchCustomerMyOrders } from '@/services/newCustomerOrderService';
import {
  findExistingReturnTicketForOrder,
  formatReturnOrderSummary,
  isOrderEligibleForReturnTicket,
  resolvePreselectedOrderForReturn,
  type ReturnEligibleOrderSummary,
} from '@/services/newReturnTicketNavigation';
import {
  fetchCustomerReturnsApi,
  submitCustomerReturnApi,
} from '@/services/newReturnTicketService';

const REASONS = ['Damaged jar', 'Oil leakage', 'Wrong item delivered', 'Seal broken'];

function formatOrderDate(dateStr?: string): string {
  if (!dateStr) return 'Recent';
  const trimmed = dateStr.trim();
  if (/^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[parsed.getMonth()];
    const year = parsed.getFullYear();
    return `${day} ${month} ${year}`;
  }
  return trimmed;
}

function mapManagedOrderToSummary(o: ManagedCustomerOrder): ReturnEligibleOrderSummary {
  return {
    id: o.id,
    orderNumber: o.orderNumber || o.id,
    customerId: o.customerId,
    status: o.status,
    statusLabel: o.statusLabel || getOrderStatusLabel(o.status),
    dateLabel: o.dateLabel || o.createdAt?.slice(0, 10) || 'Recent',
    deliveredAt: o.deliveredAt,
    total: o.total,
    manufacturerName: o.manufacturerName || 'MA INTI PACHALLU',
    items: (o.items ?? []).map((it) => ({
      productId: it.productId,
      name: it.name,
      sizeLabel: it.sizeLabel,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      image: it.image,
    })),
  };
}

export default function CustomerReturnsScreen() {
  const params = useLocalSearchParams<{ orderId?: string; orderNumber?: string }>();
  const storeOrders = useAppStore((s) => s.customerOrders);
  const returns = useAppStore((s) => s.returns);
  const setReturns = useAppStore((s) => s.setReturns);
  const customerUser = useAppStore((s) => s.customerUser);
  const submitReturnRequest = useAppStore((s) => s.submitReturnRequest);
  const showToast = useAppStore((s) => s.showToast);

  const [liveOrders, setLiveOrders] = useState<ReturnEligibleOrderSummary[] | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(isSupabaseConfigured());
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [paramWarning, setParamWarning] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [reason, setReason] = useState(REASONS[0]);
  const [notes, setNotes] = useState('');
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [uploadedPhotoName, setUploadedPhotoName] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const loadLiveOrdersAndReturns = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoadingOrders(false);
      return;
    }
    setLoadingOrders(true);
    try {
      const [fetchedOrders, fetchedReturns] = await Promise.all([
        fetchCustomerMyOrders().catch(() => null),
        fetchCustomerReturnsApi().catch(() => null),
      ]);
      if (fetchedOrders) {
        setLiveOrders(fetchedOrders.map(mapManagedOrderToSummary));
      }
      if (fetchedReturns) {
        setReturns(fetchedReturns);
      }
    } finally {
      setLoadingOrders(false);
    }
  }, [setReturns]);

  useFocusEffect(
    useCallback(() => {
      loadLiveOrdersAndReturns();
    }, [loadLiveOrdersAndReturns])
  );

  // Unified list of the authenticated customer's orders (preferring live DB orders)
  const ownedOrders = useMemo<ReturnEligibleOrderSummary[]>(() => {
    if (liveOrders !== null) {
      return liveOrders;
    }
    return storeOrders.map((o) => {
      const normalized = normalizeOrderStatus(o.status);
      return {
        id: o.id,
        orderNumber: o.id,
        customerId: customerUser?.id,
        status: normalized,
        statusLabel: getOrderStatusLabel(normalized),
        dateLabel: o.date,
        deliveredAt: null,
        total: o.total,
        manufacturerName: o.items[0]?.maker || 'MA INTI PACHALLU',
        items: o.items.map((it) => ({
          productId: it.productId,
          name: it.name,
          sizeLabel: it.sizeLabel,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          image: it.image,
        })),
      };
    });
  }, [liveOrders, storeOrders, customerUser?.id]);

  // Deterministically resolve preselected order whenever incoming route params or loaded orders change.
  // Guarantees switching Order A -> Back -> Order B selects Order B cleanly and rejects unauthorized IDs.
  useEffect(() => {
    if (loadingOrders && isSupabaseConfigured() && liveOrders === null) {
      return;
    }

    const resolution = resolvePreselectedOrderForReturn({
      paramOrderId: params.orderId,
      paramOrderNumber: params.orderNumber,
      ownedOrders,
      authenticatedUserId: customerUser?.id,
    });

    setParamWarning(resolution.warningMessage);
    setSubmitError(null);

    if (resolution.selectedOrder) {
      setSelectedOrderId(resolution.selectedOrder.id);
    } else if (resolution.status === 'unauthorized_or_not_found') {
      setSelectedOrderId('');
    }
  }, [params.orderId, params.orderNumber, ownedOrders, customerUser?.id, loadingOrders, liveOrders]);

  const currentOrder = useMemo(
    () => ownedOrders.find((o) => o.id === selectedOrderId) ?? null,
    [ownedOrders, selectedOrderId]
  );

  const productOptions = useMemo(() => {
    const items = currentOrder?.items ?? [];
    if (items.length === 0) return [];
    return items.map((item) => `${item.name} · ${item.sizeLabel}`);
  }, [currentOrder]);

  const [selectedProduct, setSelectedProduct] = useState<string>('');

  useEffect(() => {
    setSelectedProduct(productOptions[0] ?? '');
  }, [productOptions]);

  const selectedItemObj = useMemo(() => {
    return currentOrder?.items.find(
      (item) => `${item.name} · ${item.sizeLabel}` === selectedProduct
    );
  }, [currentOrder, selectedProduct]);

  const selectedOrderSummary = useMemo(
    () => (currentOrder ? formatReturnOrderSummary(currentOrder) : null),
    [currentOrder]
  );

  const isSelectedOrderEligible = currentOrder
    ? isOrderEligibleForReturnTicket(currentOrder.status)
    : false;

  const duplicateTicketForSelection = useMemo(() => {
    if (!currentOrder || !selectedProduct) return undefined;
    return findExistingReturnTicketForOrder(returns, currentOrder, selectedProduct);
  }, [returns, currentOrder, selectedProduct]);

  const handleSelectOrderChip = (order: ReturnEligibleOrderSummary) => {
    setSelectedOrderId(order.id);
    setSubmitError(null);
    if (!isOrderEligibleForReturnTicket(order.status)) {
      setParamWarning(
        `Order #${order.orderNumber} is currently "${order.statusLabel}". Return & refund tickets can only be submitted for delivered orders.`
      );
    } else {
      setParamWarning(null);
    }
  };

  const handleAttachPhoto = async () => {
    const picked = await pickLocalFile('image/*');
    if (!picked) {
      showToast('Supporting photo selection cancelled');
      return;
    }
    setUploadingPhoto(true);
    const uploaded = await uploadCustomerMedia({
      folder: 'returns',
      file: picked.blob,
      fileName: picked.name,
      mimeType: picked.mimeType,
    });
    setUploadingPhoto(false);
    if (uploaded.data) {
      setUploadedPhotoUrl(uploaded.data.url);
      setUploadedPhotoName(uploaded.data.fileName);
      showToast('Photo uploaded to secure storage');
    } else {
      setUploadedPhotoUrl(picked.previewUri);
      setUploadedPhotoName(picked.name);
      showToast(uploaded.error ? `Attached locally (${uploaded.error})` : 'Photo attached');
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitError(null);

    if (!currentOrder) {
      const msg = 'Please select one of your delivered orders before submitting a ticket.';
      setSubmitError(msg);
      showToast(msg);
      return;
    }

    if (!isSelectedOrderEligible) {
      const msg = `Order #${currentOrder.orderNumber} is not eligible for return yet (status: ${currentOrder.statusLabel}).`;
      setSubmitError(msg);
      showToast(msg);
      return;
    }

    if (!selectedProduct) {
      const msg = 'Please select an item from the order.';
      setSubmitError(msg);
      showToast(msg);
      return;
    }

    if (duplicateTicketForSelection) {
      const msg = `A return ticket (${duplicateTicketForSelection.id}) already exists for this item in Order #${currentOrder.orderNumber}.`;
      setSubmitError(msg);
      showToast(msg);
      return;
    }

    if (!notes.trim()) {
      const msg = 'Please add brief details about the return';
      setSubmitError(msg);
      showToast(msg);
      return;
    }

    if (isSupabaseConfigured()) {
      setSubmitting(true);
      try {
        const res = await submitCustomerReturnApi({
          orderId: currentOrder.id,
          orderNumber: currentOrder.orderNumber,
          productName: selectedProduct,
          reason,
          notes: notes.trim(),
          image: uploadedPhotoUrl ?? selectedItemObj?.image ?? null,
        });

        if (!res.ok || !res.returnRequest) {
          // Preserve all user inputs on failure
          const errMsg = res.error || 'Could not submit return request. Please try again.';
          setSubmitError(errMsg);
          showToast(errMsg);
          return;
        }

        const nextReturns = [
          res.returnRequest,
          ...returns.filter((r) => r.id !== res.returnRequest!.id),
        ];
        setReturns(nextReturns);
        setNotes('');
        setUploadedPhotoUrl(null);
        setUploadedPhotoName(null);
        setSubmitError(null);
        showToast(`Return ticket ${res.returnRequest.id} submitted for Order #${currentOrder.orderNumber}`);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Local prototype fallback when Supabase is not configured
    submitReturnRequest({
      orderId: currentOrder.orderNumber,
      productName: selectedProduct,
      reason,
      notes: notes.trim(),
      image: uploadedPhotoUrl ?? selectedItemObj?.image,
    });
    setNotes('');
    setUploadedPhotoUrl(null);
    setUploadedPhotoName(null);
    showToast('Return request submitted successfully');
  };

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <TopBar title="Returns & refunds" showBack />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.formCard}>
            <Text style={styles.title}>Request a return or replacement</Text>
            <Text style={styles.subtitle}>
              Select a delivered order from your account to log an issue with photo evidence.
            </Text>

            {paramWarning && (
              <View style={styles.warningBanner} testID="returns-order-warning-banner">
                <Ionicons name="alert-circle-outline" size={18} color="#B45309" />
                <Text style={styles.warningText}>{paramWarning}</Text>
              </View>
            )}

            <Text style={styles.label}>Select order</Text>
            {loadingOrders && ownedOrders.length === 0 ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={BrandPalette.emerald} />
                <Text style={styles.loadingText}>Loading your orders...</Text>
              </View>
            ) : ownedOrders.length === 0 ? (
              <View style={styles.emptyOrdersBox}>
                <Text style={styles.emptyOrdersText}>
                  No orders found in your account yet. Delivered orders will appear here for returns & refunds.
                </Text>
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.orderChipsContainer}
              >
                {ownedOrders.map((o) => {
                  const isSelected = o.id === selectedOrderId;
                  const eligible = isOrderEligibleForReturnTicket(o.status);
                  return (
                    <Pressable
                      key={o.id}
                      onPress={() => handleSelectOrderChip(o)}
                      testID={`returns-order-chip-${o.id}`}
                      style={[
                        styles.orderChipCard,
                        isSelected && styles.orderChipCardSelected,
                        !eligible && styles.orderChipCardMuted,
                        isSelected &&
                          Platform.OS === 'web' &&
                          ({
                            boxShadow: '0 8px 22px rgba(37, 99, 235, 0.22), 0 0 0 1.5px #2563EB',
                          } as any),
                      ]}
                    >
                      <Text style={[styles.orderChipId, isSelected && styles.orderChipIdSelected]}>
                        #{o.orderNumber}
                      </Text>
                      <Text
                        style={[
                          styles.orderChipDateLabel,
                          isSelected && styles.orderChipDateLabelSelected,
                        ]}
                      >
                        {o.statusLabel}
                      </Text>
                      <Text style={[styles.orderChipDate, isSelected && styles.orderChipDateSelected]}>
                        {formatOrderDate(o.dateLabel)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {/* Preselected Order Summary Card */}
            {currentOrder && selectedOrderSummary && (
              <View style={styles.selectedOrderSummary} testID="returns-selected-order-summary">
                <View style={styles.summaryTopRow}>
                  <Text style={styles.summaryOrderNum}>
                    Order #{selectedOrderSummary.displayOrderNumber}
                  </Text>
                  <StatusBadge
                    label={selectedOrderSummary.deliveryStatus}
                    tone={isSelectedOrderEligible ? 'green' : 'amber'}
                  />
                </View>
                <Text style={styles.summaryLine}>
                  Product: <Text style={styles.summaryVal}>{selectedOrderSummary.primaryProductLabel}</Text>
                </Text>
                <Text style={styles.summaryLine}>
                  Quantity: <Text style={styles.summaryVal}>{selectedOrderSummary.totalQuantity} jar{selectedOrderSummary.totalQuantity === 1 ? '' : 's'}</Text> · Order Date: <Text style={styles.summaryVal}>{formatOrderDate(selectedOrderSummary.orderDate)}</Text>
                </Text>
                <Text style={styles.summaryLine}>
                  Amount: <Text style={styles.summaryVal}>{formatINR(currentOrder.total)}</Text> · {currentOrder.manufacturerName}
                </Text>
              </View>
            )}

            <Text style={styles.label}>Select item from order</Text>
            <View style={styles.itemList}>
              {(currentOrder?.items ?? []).map((item) => {
                const key = `${item.name} · ${item.sizeLabel}`;
                const active = selectedProduct === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      setSelectedProduct(key);
                      setSubmitError(null);
                    }}
                    style={[styles.itemCard, active && styles.itemCardActive]}
                  >
                    <FrostedBackdrop />
                    <Image source={getProductImageSource(item.image)} style={styles.itemThumb} contentFit="cover" />
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      <Text style={styles.itemSub}>{item.sizeLabel} · Qty: {item.quantity}</Text>
                    </View>
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={active ? Burgundy.goldLight : Burgundy.creamMuted}
                    />
                  </Pressable>
                );
              })}
            </View>

            {duplicateTicketForSelection && (
              <View style={styles.duplicateBanner} testID="returns-duplicate-ticket-banner">
                <Ionicons name="checkmark-circle-outline" size={18} color="#065F46" />
                <Text style={styles.duplicateText}>
                  Ticket {duplicateTicketForSelection.id} ({duplicateTicketForSelection.status}) is already logged for this item in Order #{currentOrder?.orderNumber}.
                </Text>
              </View>
            )}

            <Text style={styles.label}>Return reason</Text>
            <FilterChips options={REASONS} selected={reason} onSelect={setReason} />

            <Text style={styles.label}>Additional details *</Text>
            <TextInput
              value={notes}
              onChangeText={(txt) => {
                setNotes(txt);
                if (submitError) setSubmitError(null);
              }}
              placeholder="Describe jar condition or package issue"
              placeholderTextColor={Burgundy.creamMuted}
              multiline
              style={styles.textarea}
            />

            <Pressable
              onPress={handleAttachPhoto}
              style={styles.uploadBox}
            >
              <FrostedBackdrop />
              <Ionicons name="camera-outline" size={20} color={Burgundy.goldLight} />
              <View>
                <Text style={styles.uploadTitle}>
                  {uploadingPhoto
                    ? 'Uploading supporting photo...'
                    : uploadedPhotoName
                    ? `Attached: ${uploadedPhotoName}`
                    : 'Add supporting photos'}
                </Text>
                <Text style={styles.uploadSub}>
                  {uploadedPhotoName ? 'Tap to replace · JPG or PNG' : 'Optional · JPG or PNG'}
                </Text>
              </View>
            </Pressable>

            {submitError && (
              <View style={styles.errorBanner} testID="returns-submit-error">
                <Ionicons name="warning-outline" size={16} color="#B91C1C" />
                <Text style={styles.errorText}>{submitError}</Text>
              </View>
            )}

            <Button
              title={
                submitting
                  ? 'Submitting return request...'
                  : duplicateTicketForSelection
                  ? 'Ticket already submitted'
                  : 'Submit return request'
              }
              fullWidth
              loading={submitting}
              disabled={
                submitting ||
                !currentOrder ||
                !isSelectedOrderEligible ||
                Boolean(duplicateTicketForSelection)
              }
              onPress={handleSubmit}
              testID="returns-submit-btn"
            />
          </View>

          <View style={styles.sectionHeaderPill}>
            <Text style={styles.sectionTitle}>Your return requests</Text>
          </View>
          {returns.length === 0 ? (
            <View style={styles.emptyOrdersBox}>
              <Text style={styles.emptyOrdersText}>
                You have not submitted any return or refund tickets yet.
              </Text>
            </View>
          ) : (
            returns.map((r) => (
              <View key={r.id} style={styles.card}>
                <FrostedBackdrop />
                <View style={styles.cardTop}>
                  <Text style={styles.ref}>{r.id}</Text>
                  <StatusBadge
                    label={r.status}
                    tone={
                      r.status === 'COMPLETED' || r.status === 'APPROVED'
                        ? 'green'
                        : 'amber'
                    }
                  />
                </View>
                <View style={styles.cardBodyRow}>
                  {r.image && (
                    <Image source={getProductImageSource(r.image)} style={styles.cardThumb} contentFit="cover" />
                  )}
                  <View style={styles.cardCopy}>
                    <Text style={styles.cardProduct}>{r.productName}</Text>
                    <Text style={styles.cardMeta}>
                      Order #{r.orderId} · {r.reason}
                    </Text>
                    <Text style={styles.cardNotes}>{r.notes}</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 34 },
  formCard: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 16,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: Radii.md,
    padding: 11,
    marginBottom: 8,
  },
  warningText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: '#92400E',
    lineHeight: 17,
  },
  duplicateBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: Radii.md,
    padding: 11,
    marginTop: 6,
  },
  duplicateText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: '#065F46',
    lineHeight: 17,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: Radii.md,
    padding: 10,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: '#B91C1C',
    lineHeight: 17,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  loadingText: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: Burgundy.creamSoft,
  },
  emptyOrdersBox: {
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.md,
    padding: 14,
    marginBottom: 8,
  },
  emptyOrdersText: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: Burgundy.creamSoft,
    lineHeight: 18,
  },
  selectedOrderSummary: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    borderRadius: Radii.md,
    padding: 12,
    gap: 4,
    marginBottom: 6,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  summaryOrderNum: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#1E3A8A',
  },
  summaryLine: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  summaryVal: {
    fontFamily: Fonts.sansSemiBold,
    color: '#0F172A',
  },
  sectionHeaderPill: {
    alignSelf: 'flex-start',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 20,
    marginBottom: 10,
  },
  title: { fontFamily: Fonts.serif, fontSize: 23, color: Burgundy.cream },
  subtitle: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 4, marginBottom: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, marginTop: 12, marginBottom: 6 },
  itemList: { gap: 8, marginBottom: 4 },
  itemCard: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.md,
    padding: 10,
    gap: 12,
    ...WebGlassStyle.card(Radii.md),
  },
  itemCardActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  itemThumb: { width: 44, height: 44, borderRadius: 8, backgroundColor: Burgundy.wineDeep },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  itemSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  textarea: {
    height: 82,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    padding: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    textAlignVertical: 'top',
    ...WebGlassStyle.input(Radii.md),
  },
  uploadBox: {
    position: 'relative',
    overflow: 'hidden',
    minHeight: 68,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.goldSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginVertical: 14,
    ...WebGlassStyle.card(Radii.md),
  },
  uploadTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  uploadSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 13,
    marginBottom: 10,
    gap: 6,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ref: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  cardBodyRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  cardThumb: { width: 50, height: 50, borderRadius: 8, backgroundColor: Burgundy.wineDeep },
  cardCopy: { flex: 1, gap: 2 },
  cardProduct: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  cardMeta: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  cardNotes: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  orderChipsContainer: {
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginBottom: 10,
  },
  orderChipCard: {
    minWidth: 142,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: Radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 2px 8px rgba(17, 24, 39, 0.06)',
          transition: 'all 0.2s ease-in-out',
        } as any)
      : {}),
  },
  orderChipCardSelected: {
    borderColor: '#2563EB',
    borderWidth: 1.5,
    backgroundColor: '#EFF6FF',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.20,
    shadowRadius: 12,
    elevation: 6,
  },
  orderChipCardMuted: {
    opacity: 0.72,
  },
  orderChipId: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#111827',
    marginBottom: 4,
  },
  orderChipIdSelected: {
    color: '#1D4ED8',
  },
  orderChipDateLabel: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: '#6B7280',
  },
  orderChipDateLabelSelected: {
    color: '#2563EB',
  },
  orderChipDate: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#111827',
    marginTop: 2,
  },
  orderChipDateSelected: {
    color: '#1E40AF',
  },
});
