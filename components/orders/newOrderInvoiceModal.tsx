import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, Shadows } from '@/constants/theme';
import type { AuthoritativeInvoiceSnapshot } from '@/services/newCustomerOrderRules';
import { downloadOrderInvoicePdf } from '@/services/newCustomerOrderService';

interface NewOrderInvoiceModalProps {
  visible: boolean;
  onClose: () => void;
  invoice: AuthoritativeInvoiceSnapshot | null;
  loading?: boolean;
  error?: string | null;
}

function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function NewOrderInvoiceModal({
  visible,
  onClose,
  invoice,
  loading = false,
  error = null,
}: NewOrderInvoiceModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleDownloadPdf = async () => {
    if (!invoice || downloading) return;
    setDownloading(true);
    setDownloadFeedback(null);
    const result = await downloadOrderInvoicePdf(invoice.orderId, invoice.invoiceNumber);
    setDownloading(false);
    if (result.ok) {
      setDownloadFeedback({
        type: 'success',
        message: `PDF invoice downloaded (${result.fileName || invoice.invoiceNumber}).`,
      });
    } else {
      setDownloadFeedback({
        type: 'error',
        message: result.error || 'Could not download PDF invoice.',
      });
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Top Brand Header */}
          <View style={styles.headerBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandKicker}>MA INTI PACHALLU · PICKLEPRO</Text>
              <Text style={styles.headerTitle}>Official Order Invoice</Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close invoice viewer"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color={BrandPalette.white} />
            </Pressable>
          </View>
          <View style={styles.goldRule} />

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={BrandPalette.blue} size="large" />
              <Text style={styles.centerText}>Loading authoritative invoice...</Text>
            </View>
          ) : error ? (
            <View style={styles.centerBox}>
              <Ionicons name="alert-circle-outline" size={32} color="#DC2626" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : !invoice ? (
            <View style={styles.centerBox}>
              <Text style={styles.centerText}>Invoice details are unavailable for this order.</Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.scrollBody}
              showsVerticalScrollIndicator={false}
            >
              {/* Invoice & Order Meta */}
              <View style={styles.metaGrid}>
                <View style={styles.metaCell}>
                  <Text style={styles.metaLabel}>INVOICE NUMBER</Text>
                  <Text style={styles.metaVal}>{invoice.invoiceNumber}</Text>
                </View>
                <View style={styles.metaCell}>
                  <Text style={styles.metaLabel}>ORDER NUMBER</Text>
                  <Text style={styles.metaVal}>{invoice.orderNumber}</Text>
                </View>
                <View style={styles.metaCell}>
                  <Text style={styles.metaLabel}>INVOICE DATE</Text>
                  <Text style={styles.metaVal}>
                    {String(invoice.invoiceDate || '').slice(0, 10) || '—'}
                  </Text>
                </View>
                <View style={styles.metaCell}>
                  <Text style={styles.metaLabel}>PAYMENT STATUS</Text>
                  <Text
                    style={[
                      styles.metaVal,
                      {
                        color:
                          ['SUCCESS', 'PAID'].includes(String(invoice.paymentStatus).toUpperCase())
                            ? '#059669'
                            : '#DC2626',
                      },
                    ]}
                  >
                    {invoice.paymentStatus}
                  </Text>
                </View>
              </View>

              {/* Parties */}
              <View style={styles.partiesRow}>
                <View style={styles.partyCard}>
                  <Text style={styles.partyKicker}>MANUFACTURER (SELLER)</Text>
                  <Text style={styles.partyName}>{invoice.manufacturer.businessName}</Text>
                  <Text style={styles.partyLine}>{invoice.manufacturer.address}</Text>
                  {Boolean(invoice.manufacturer.contactPhone) && (
                    <Text style={styles.partyLine}>Phone: {invoice.manufacturer.contactPhone}</Text>
                  )}
                  {Boolean(invoice.manufacturer.contactEmail) && (
                    <Text style={styles.partyLine}>Email: {invoice.manufacturer.contactEmail}</Text>
                  )}
                  {Boolean(invoice.manufacturer.gstin) && (
                    <Text style={styles.partyReg}>GSTIN: {invoice.manufacturer.gstin}</Text>
                  )}
                  {Boolean(invoice.manufacturer.fssai) && (
                    <Text style={styles.partyReg}>FSSAI: {invoice.manufacturer.fssai}</Text>
                  )}
                </View>

                <View style={styles.partyCard}>
                  <Text style={styles.partyKicker}>CUSTOMER (BUYER)</Text>
                  <Text style={styles.partyName}>{invoice.customer.name}</Text>
                  {Boolean(invoice.customer.phone) && (
                    <Text style={styles.partyLine}>Phone: {invoice.customer.phone}</Text>
                  )}
                  {Boolean(invoice.customer.email) && (
                    <Text style={styles.partyLine}>Email: {invoice.customer.email}</Text>
                  )}
                  <Text style={styles.partyLine}>{invoice.customer.deliveryAddress}</Text>
                </View>
              </View>

              {/* Payment info bar */}
              <View style={styles.paymentStrip}>
                <Text style={styles.paymentText}>
                  Method: <Text style={styles.paymentStrong}>{invoice.paymentMethod}</Text>
                </Text>
                {Boolean(invoice.transactionRef) && (
                  <Text style={styles.paymentText}>
                    Ref: <Text style={styles.paymentStrong}>{invoice.transactionRef}</Text>
                  </Text>
                )}
              </View>

              {/* Itemized Table */}
              <View style={styles.tableBox}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.th, { flex: 2.2 }]}>PICKLE ITEM</Text>
                  <Text style={[styles.th, { flex: 1, textAlign: 'center' }]}>QTY</Text>
                  <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>UNIT</Text>
                  <Text style={[styles.th, { flex: 1.1, textAlign: 'right' }]}>TOTAL</Text>
                </View>
                {invoice.items.map((item, idx) => (
                  <View
                    key={`${item.productId}-${item.sizeLabel}-${idx}`}
                    style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}
                  >
                    <View style={{ flex: 2.2 }}>
                      <Text style={styles.tdTitle}>{item.productName}</Text>
                      <Text style={styles.tdSub}>{item.sizeLabel}</Text>
                    </View>
                    <Text style={[styles.td, { flex: 1, textAlign: 'center' }]}>{item.quantity}</Text>
                    <Text style={[styles.td, { flex: 1, textAlign: 'right' }]}>
                      {formatInr(item.unitPrice)}
                    </Text>
                    <Text style={[styles.tdBold, { flex: 1.1, textAlign: 'right' }]}>
                      {formatInr(item.lineTotal)}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Totals */}
              <View style={styles.totalsCard}>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Subtotal</Text>
                  <Text style={styles.totalVal}>{formatInr(invoice.subtotal)}</Text>
                </View>
                {invoice.discountAmount > 0 && (
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Discount</Text>
                    <Text style={[styles.totalVal, { color: '#1E6B38' }]}>
                      - {formatInr(invoice.discountAmount)}
                    </Text>
                  </View>
                )}
                {invoice.deliveryCharge > 0 && (
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Delivery Charges</Text>
                    <Text style={styles.totalVal}>{formatInr(invoice.deliveryCharge)}</Text>
                  </View>
                )}
                {invoice.taxAmount > 0 && (
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>{invoice.taxLabel || 'Applicable Tax'}</Text>
                    <Text style={styles.totalVal}>{formatInr(invoice.taxAmount)}</Text>
                  </View>
                )}
                <View style={styles.grandDivider} />
                <View style={styles.totalRow}>
                  <Text style={styles.grandLabel}>Grand Total</Text>
                  <Text style={styles.grandVal}>{formatInr(invoice.grandTotal)}</Text>
                </View>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Amount Paid</Text>
                  <Text style={styles.totalVal}>{formatInr(invoice.amountPaid)}</Text>
                </View>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Amount Due</Text>
                  <Text
                    style={[
                      styles.totalVal,
                      { color: invoice.amountDue > 0 ? '#DC2626' : '#059669' },
                    ]}
                  >
                    {formatInr(invoice.amountDue)}
                  </Text>
                </View>
              </View>

              {downloadFeedback && (
                <View
                  style={[
                    styles.feedbackBox,
                    downloadFeedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
                  ]}
                >
                  <Ionicons
                    name={
                      downloadFeedback.type === 'error'
                        ? 'alert-circle-outline'
                        : 'checkmark-circle-outline'
                    }
                    size={16}
                    color={downloadFeedback.type === 'error' ? '#DC2626' : '#059669'}
                  />
                  <Text
                    style={[
                      styles.feedbackText,
                      { color: downloadFeedback.type === 'error' ? '#DC2626' : '#059669' },
                    ]}
                  >
                    {downloadFeedback.message}
                  </Text>
                </View>
              )}

              <Text style={styles.footnote}>
                Authoritative snapshot captured at order placement. Both Customer and Manufacturer view this exact invoice record.
              </Text>
            </ScrollView>
          )}

          {/* Footer Actions */}
          <View style={styles.footerBar}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>Close</Text>
            </Pressable>
            <Pressable
              onPress={handleDownloadPdf}
              disabled={!invoice || downloading}
              accessibilityRole="button"
              testID="download-invoice-pdf-btn"
              style={[styles.primaryBtn, (!invoice || downloading) && { opacity: 0.6 }]}
            >
              {downloading ? (
                <ActivityIndicator color={BrandPalette.white} size="small" />
              ) : (
                <Ionicons name="download-outline" size={18} color={BrandPalette.white} />
              )}
              <Text style={styles.primaryBtnText}>
                {downloading ? 'Preparing PDF...' : 'Download PDF Invoice'}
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
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    maxHeight: '92%',
    backgroundColor: BrandPalette.white,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: BrandPalette.borderEmerald,
    ...Shadows.card,
  },
  headerBanner: {
    backgroundColor: BrandPalette.emerald,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.1,
    color: BrandPalette.warmCream,
  },
  headerTitle: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: BrandPalette.white,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldRule: {
    height: 3,
    backgroundColor: BrandPalette.blue,
  },
  centerBox: {
    padding: 36,
    alignItems: 'center',
    gap: 10,
  },
  centerText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.textSecondary,
    textAlign: 'center',
  },
  errorText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: '#DC2626',
    textAlign: 'center',
  },
  scrollBody: {
    padding: 16,
    gap: 14,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaCell: {
    flexGrow: 1,
    minWidth: '46%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
  },
  metaLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.7,
    color: BrandPalette.textMuted,
  },
  metaVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.textDark,
    marginTop: 2,
  },
  partiesRow: {
    gap: 10,
  },
  partyCard: {
    backgroundColor: BrandPalette.white,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    gap: 3,
  },
  partyKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.8,
    color: BrandPalette.blue,
    marginBottom: 2,
  },
  partyName: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: BrandPalette.textDark,
  },
  partyLine: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textSecondary,
    lineHeight: 17,
  },
  partyReg: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: BrandPalette.textDark,
    marginTop: 2,
  },
  paymentStrip: {
    backgroundColor: BrandPalette.warmCream,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: BrandPalette.borderCream,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
  },
  paymentText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  paymentStrong: {
    fontFamily: Fonts.sansBold,
    color: BrandPalette.textDark,
  },
  tableBox: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    backgroundColor: BrandPalette.white,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: BrandPalette.blue,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  th: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.6,
    color: BrandPalette.white,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: BrandPalette.borderLight,
  },
  tableRowAlt: {
    backgroundColor: '#F8FAFC',
  },
  tdTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.textDark,
  },
  tdSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textMuted,
  },
  td: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  tdBold: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.textDark,
  },
  totalsCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    gap: 6,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: BrandPalette.textSecondary,
  },
  totalVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.textDark,
  },
  grandDivider: {
    height: 1,
    backgroundColor: BrandPalette.borderLight,
    marginVertical: 4,
  },
  grandLabel: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: BrandPalette.purple,
  },
  grandVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 17,
    color: BrandPalette.purple,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  feedbackSuccess: {
    backgroundColor: BrandPalette.emeraldSoft,
    borderColor: BrandPalette.borderEmerald,
  },
  feedbackError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  feedbackText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
  },
  footnote: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
  footerBar: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: BrandPalette.purpleSoft,
    borderTopWidth: 1,
    borderTopColor: BrandPalette.borderPurple,
  },
  secondaryBtn: {
    paddingHorizontal: 18,
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: BrandPalette.borderPurple,
    backgroundColor: BrandPalette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.purpleDark,
  },
  primaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.white,
  },
});

export default NewOrderInvoiceModal;
