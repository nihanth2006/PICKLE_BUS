import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii } from '@/constants/theme';
import {
  EligibleOrderForPayment,
  formatInrAmount,
  isOrderAlreadyPaid,
  SupplierPaymentRequestRecord,
  validateAndConvertRupeesToPaise,
} from '@/services/newSupplierPaymentRules';
import { newSupplierPaymentService } from '@/services/newSupplierPaymentService';
import type { BusinessChatMessage } from '@/services/newBusinessChatService';

export interface NewSupplierPaymentRequestModalProps {
  visible: boolean;
  conversationId: string;
  manufacturerName: string;
  preselectedOrderId?: string | null;
  onClose: () => void;
  onCreated: (result: {
    paymentRequest: SupplierPaymentRequestRecord;
    message?: BusinessChatMessage | null;
  }) => void;
}

export function NewSupplierPaymentRequestModal(props: NewSupplierPaymentRequestModalProps) {
  const { visible, conversationId, manufacturerName, preselectedOrderId, onClose, onCreated } =
    props;

  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orders, setOrders] = useState<EligibleOrderForPayment[]>([]);
  const [razorpayMode, setRazorpayMode] = useState<'test' | 'live' | 'unconfigured'>('test');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !conversationId) return;
    let active = true;
    setLoadingOrders(true);
    setErrorText(null);
    setRemarks('');

    newSupplierPaymentService
      .getEligibleOrders(conversationId)
      .then((res) => {
        if (!active) return;
        if (!res.ok) {
          setErrorText(res.error || 'Unable to load orders for this conversation.');
          setOrders([]);
          return;
        }
        setOrders(res.orders);
        if (res.razorpayMode) setRazorpayMode(res.razorpayMode);

        // Auto-select preselected order, or first unpaid eligible order without an active request
        const preferred =
          (preselectedOrderId && res.orders.find((o) => o.id === preselectedOrderId)) ||
          res.orders.find((o) => !isOrderAlreadyPaid(o.paymentStatus) && !o.hasActivePaymentRequest) ||
          res.orders.find((o) => !isOrderAlreadyPaid(o.paymentStatus)) ||
          res.orders[0];

        if (preferred) {
          setSelectedOrderId(preferred.id);
          setAmountInput(preferred.totalValue > 0 ? String(preferred.totalValue) : '');
          setDescription(`Agreed payment for ${preferred.id} (${preferred.productName})`);
        } else {
          setSelectedOrderId('');
          setAmountInput('');
          setDescription('');
        }
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });

    return () => {
      active = false;
    };
  }, [visible, conversationId, preselectedOrderId]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  const amountValidation = useMemo(
    () => (amountInput.trim() ? validateAndConvertRupeesToPaise(amountInput) : null),
    [amountInput]
  );

  const handleSelectOrder = (order: EligibleOrderForPayment) => {
    setSelectedOrderId(order.id);
    setErrorText(null);
    if (order.totalValue > 0) {
      setAmountInput(String(order.totalValue));
    }
    setDescription(`Agreed payment for ${order.id} (${order.productName})`);
  };

  const handleSubmit = async () => {
    setErrorText(null);
    if (!selectedOrder) {
      setErrorText('Select a linked Purchase Order first. General non-order requests are not permitted.');
      return;
    }
    if (isOrderAlreadyPaid(selectedOrder.paymentStatus)) {
      setErrorText('This order is already PAID and cannot be requested again.');
      return;
    }
    if (selectedOrder.hasActivePaymentRequest) {
      setErrorText(
        'This order already has an active payment request. Cancel the earlier request in chat before generating a new one.'
      );
      return;
    }

    const check = validateAndConvertRupeesToPaise(amountInput);
    if (!check.ok || !check.amountInr) {
      setErrorText(check.error || 'Enter a valid agreed amount in ₹.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await newSupplierPaymentService.createPaymentRequest({
        conversationId,
        orderId: selectedOrder.id,
        agreedAmountInr: check.amountInr,
        description:
          description.trim() || `Agreed payment for ${selectedOrder.id} (${selectedOrder.productName})`,
        remarks: remarks.trim() || undefined,
      });

      if (!res.ok || !res.paymentRequest) {
        setErrorText(res.error || 'Unable to generate Razorpay payment request.');
        return;
      }

      onCreated({
        paymentRequest: res.paymentRequest,
        message: res.message,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const selectedIsPaid = selectedOrder ? isOrderAlreadyPaid(selectedOrder.paymentStatus) : false;
  const selectedHasActive = Boolean(selectedOrder?.hasActivePaymentRequest);
  const canGenerate =
    !submitting &&
    Boolean(selectedOrder) &&
    !selectedIsPaid &&
    !selectedHasActive &&
    Boolean(amountValidation?.ok);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Request Razorpay Payment</Text>
              <Text style={styles.subtitle}>
                Send an order-linked payment card to {manufacturerName}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color="#083A15" />
            </Pressable>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {razorpayMode === 'test' && (
              <View style={styles.testModeBanner}>
                <Ionicons name="flask-outline" size={15} color="#92400E" />
                <Text style={styles.testModeText}>
                  Razorpay Test Mode active — generates real Test Mode Razorpay orders verified via Supabase Edge Functions & Razorpay API.
                </Text>
              </View>
            )}

            <Text style={styles.sectionLabel}>1. Select Linked Order</Text>
            {loadingOrders ? (
              <View style={styles.loaderBox}>
                <ActivityIndicator size="small" color="#0E6626" />
                <Text style={styles.loaderText}>Loading orders for this manufacturer...</Text>
              </View>
            ) : orders.length === 0 ? (
              <View style={styles.emptyOrdersBox}>
                <Ionicons name="receipt-outline" size={22} color="#B45309" />
                <Text style={styles.emptyOrdersTitle}>No Linked Purchase Orders Yet</Text>
                <Text style={styles.emptyOrdersSub}>
                  Accept a quotation in this chat to generate a Purchase Order first. Every payment request must link to a specific order.
                </Text>
              </View>
            ) : (
              <View style={styles.orderList}>
                {orders.map((order) => {
                  const isSelected = order.id === selectedOrderId;
                  const paid = isOrderAlreadyPaid(order.paymentStatus);
                  return (
                    <Pressable
                      key={order.id}
                      onPress={() => handleSelectOrder(order)}
                      style={[
                        styles.orderRow,
                        isSelected && styles.orderRowSelected,
                        paid && styles.orderRowPaid,
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={styles.orderTitleRow}>
                          <Text style={styles.orderIdText}>{order.id}</Text>
                          {paid ? (
                            <View style={styles.paidBadge}>
                              <Text style={styles.paidBadgeText}>PAID</Text>
                            </View>
                          ) : order.hasActivePaymentRequest ? (
                            <View style={styles.activeBadge}>
                              <Text style={styles.activeBadgeText}>Active Request</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.orderMeta}>
                          {order.productName} · {order.quantity.toLocaleString('en-IN')} {order.unit}
                          {order.pricePerUnit > 0
                            ? ` @ ₹${order.pricePerUnit.toLocaleString('en-IN')}/${order.unit}`
                            : ''}
                        </Text>
                      </View>
                      <Ionicons
                        name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                        size={20}
                        color={isSelected ? '#0E6626' : '#9CA3AF'}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}

            {selectedOrder && (
              <>
                <View style={styles.orderSummaryCard}>
                  <View style={styles.summaryPair}>
                    <Text style={styles.summaryKey}>Order ID</Text>
                    <Text style={styles.summaryVal}>{selectedOrder.id}</Text>
                  </View>
                  <View style={styles.summaryPair}>
                    <Text style={styles.summaryKey}>Product</Text>
                    <Text style={styles.summaryVal}>{selectedOrder.productName}</Text>
                  </View>
                  <View style={styles.summaryPair}>
                    <Text style={styles.summaryKey}>Quantity</Text>
                    <Text style={styles.summaryVal}>
                      {selectedOrder.quantity.toLocaleString('en-IN')} {selectedOrder.unit}
                    </Text>
                  </View>
                </View>

                <Text style={styles.sectionLabel}>2. Agreed Final Payable Amount (₹)</Text>
                <View style={styles.amountInputWrap}>
                  <Text style={styles.rupeePrefix}>₹</Text>
                  <TextInput
                    value={amountInput}
                    onChangeText={(txt) => {
                      setAmountInput(txt);
                      setErrorText(null);
                    }}
                    keyboardType="decimal-pad"
                    editable={!selectedIsPaid && !submitting}
                    placeholder="e.g. 850"
                    placeholderTextColor="#9CA3AF"
                    style={styles.amountInput}
                  />
                </View>

                {amountValidation?.ok && amountValidation.amountInr && amountValidation.amountPaise ? (
                  <View style={styles.amountPreviewBox}>
                    <View>
                      <Text style={styles.amountPreviewLabel}>Payable Amount to Request</Text>
                      <Text style={styles.amountPreviewPaise}>
                        Razorpay Order Value: {amountValidation.amountPaise.toLocaleString('en-IN')} paise (INR)
                      </Text>
                    </View>
                    <Text style={styles.amountPreviewValue}>
                      {formatInrAmount(amountValidation.amountInr)}
                    </Text>
                  </View>
                ) : amountValidation && !amountValidation.ok ? (
                  <Text style={styles.inlineErr}>{amountValidation.error}</Text>
                ) : null}

                <Text style={styles.sectionLabel}>3. Payment Description</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  editable={!selectedIsPaid && !submitting}
                  placeholder="e.g. Final agreed payment for 50 kg Raw Mango @ ₹17/kg"
                  placeholderTextColor="#9CA3AF"
                  style={styles.textInput}
                />

                <Text style={styles.sectionLabel}>Optional Remarks</Text>
                <TextInput
                  value={remarks}
                  onChangeText={setRemarks}
                  editable={!selectedIsPaid && !submitting}
                  multiline
                  placeholder="Optional invoice note, batch/lot reference, or dispatch schedule"
                  placeholderTextColor="#9CA3AF"
                  style={[styles.textInput, styles.remarksInput]}
                />
              </>
            )}

            {errorText && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={16} color="#991B1B" />
                <Text style={styles.errorText}>{errorText}</Text>
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={styles.cancelBtn} disabled={submitting}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={!canGenerate}
              style={[styles.submitBtn, !canGenerate && styles.submitBtnDisabled]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="card-outline" size={17} color="#FFFFFF" />
              )}
              <Text style={styles.submitBtnText}>
                {submitting ? 'Generating...' : 'Generate Payment Request'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 30, 15, 0.55)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 500,
    maxHeight: '90%',
    backgroundColor: '#FAF8F2',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 2,
    borderColor: '#D4AF37',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFDF7',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(212, 175, 55, 0.45)',
    gap: 10,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: '#083A15',
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#4B5563',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    maxHeight: 500,
  },
  bodyContent: {
    padding: 16,
    gap: 10,
  },
  testModeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  testModeText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 15,
    color: '#92400E',
  },
  sectionLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#083A15',
    marginTop: 4,
  },
  loaderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  loaderText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#4B5563',
  },
  emptyOrdersBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 6,
  },
  emptyOrdersTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#92400E',
  },
  emptyOrdersSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#78350F',
    textAlign: 'center',
    lineHeight: 17,
  },
  orderList: {
    gap: 8,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  orderRowSelected: {
    borderColor: '#0E6626',
    borderWidth: 1.5,
    backgroundColor: '#ECFDF5',
  },
  orderRowPaid: {
    opacity: 0.72,
  },
  orderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  orderIdText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#083A15',
  },
  orderMeta: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#4B5563',
    marginTop: 2,
  },
  paidBadge: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#16A34A',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  paidBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#14532D',
  },
  activeBadge: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  activeBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#92400E',
  },
  orderSummaryCard: {
    backgroundColor: '#FFFDF7',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.5)',
    borderRadius: 12,
    padding: 11,
    gap: 5,
  },
  summaryPair: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryKey: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#6B7280',
  },
  summaryVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#111827',
    textAlign: 'right',
    flexShrink: 1,
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0E6626',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  rupeePrefix: {
    fontFamily: Fonts.sansBold,
    fontSize: 18,
    color: '#0E6626',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    height: 46,
    fontFamily: Fonts.sansBold,
    fontSize: 18,
    color: '#083A15',
  },
  amountPreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#16A34A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  amountPreviewLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#065F46',
  },
  amountPreviewPaise: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#047857',
    marginTop: 1,
  },
  amountPreviewValue: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: '#083A15',
  },
  inlineErr: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: '#B91C1C',
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: '#111827',
  },
  remarksInput: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#991B1B',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  cancelBtn: {
    paddingHorizontal: 16,
    height: 44,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#374151',
  },
  submitBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.md,
    backgroundColor: '#0E6626',
    borderWidth: 1.2,
    borderColor: '#D4AF37',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  submitBtnDisabled: {
    opacity: 0.45,
  },
  submitBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
});
