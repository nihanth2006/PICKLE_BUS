import React, { useEffect, useState } from 'react';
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
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  BusinessChatQuotation,
  ChatParticipantRole,
  formatFileSize,
  QuotationStatus,
} from '@/services/newBusinessChatRules';
import {
  CreateQuotationInput,
  newBusinessChatService,
  RespondQuotationInput,
} from '@/services/newBusinessChatService';
import {
  pickChatAttachment,
  PickedChatFile,
  revokePickedPreviewUrl,
} from '@/services/newChatFilePicker';
import { NewChatImageBubble, NewChatPdfCard } from './newChatAttachmentCard';

function getQuotationTone(
  status: QuotationStatus
): 'green' | 'blue' | 'amber' | 'red' | 'grey' {
  switch (status) {
    case 'Accepted':
      return 'green';
    case 'Quoted':
      return 'blue';
    case 'Negotiating':
    case 'Sent':
    case 'Viewed':
      return 'amber';
    case 'Rejected':
    case 'Expired':
      return 'red';
    default:
      return 'grey';
  }
}

interface QuotationCardProps {
  quotation: BusinessChatQuotation;
  viewerRole: ChatParticipantRole;
  busy?: boolean;
  onSupplierRespond?: (quotation: BusinessChatQuotation) => void;
  onManufacturerAccept?: (quotation: BusinessChatQuotation) => void;
  onManufacturerNegotiate?: (quotation: BusinessChatQuotation) => void;
  onManufacturerReject?: (quotation: BusinessChatQuotation) => void;
  onViewPurchaseOrder?: (poId: string) => void;
}

export function NewChatQuotationCard({
  quotation,
  viewerRole,
  busy = false,
  onSupplierRespond,
  onManufacturerAccept,
  onManufacturerNegotiate,
  onManufacturerReject,
  onViewPurchaseOrder,
}: QuotationCardProps) {
  const isFinal = ['Accepted', 'Rejected', 'Expired'].includes(quotation.status);
  const hasQuote = quotation.quotedPricePerUnit != null;
  const estTotal =
    hasQuote && quotation.availableQuantity != null
      ? Math.round(quotation.quotedPricePerUnit! * quotation.availableQuantity * 100) / 100
      : null;

  const canSupplierRespond =
    viewerRole === 'supplier' &&
    !isFinal &&
    ['Sent', 'Viewed', 'Quoted', 'Negotiating'].includes(quotation.status);

  const canManufacturerDecide =
    viewerRole === 'manufacturer' &&
    !isFinal &&
    ['Quoted', 'Negotiating'].includes(quotation.status);

  return (
    <View style={styles.quoteCard}>
      <View style={styles.quoteHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.quoteKicker}>
            {hasQuote ? 'QUOTATION & PRICING OFFER' : 'QUOTATION REQUEST'}
          </Text>
          <Text style={styles.quoteTitle}>{quotation.materialName}</Text>
        </View>
        <StatusBadge label={quotation.status.toUpperCase()} tone={getQuotationTone(quotation.status)} />
      </View>

      {/* Manufacturer Request Specification */}
      <View style={styles.specGrid}>
        <View style={styles.specCell}>
          <Text style={styles.specLabel}>Required Qty</Text>
          <Text style={styles.specValue}>
            {quotation.requiredQuantity.toLocaleString('en-IN')} {quotation.unit}
          </Text>
        </View>
        <View style={styles.specCell}>
          <Text style={styles.specLabel}>Quality Grade</Text>
          <Text style={styles.specValue}>{quotation.requiredGrade}</Text>
        </View>
        {quotation.expectedPrice != null && (
          <View style={styles.specCell}>
            <Text style={styles.specLabel}>Expected Rate</Text>
            <Text style={styles.specValue}>
              ₹{quotation.expectedPrice.toLocaleString('en-IN')}/{quotation.unit}
            </Text>
          </View>
        )}
        {quotation.purchaseDate && (
          <View style={styles.specCell}>
            <Text style={styles.specLabel}>Purchase Date</Text>
            <Text style={styles.specValue}>{quotation.purchaseDate}</Text>
          </View>
        )}
        {quotation.expectedDeliveryDate && (
          <View style={styles.specCell}>
            <Text style={styles.specLabel}>Delivery By</Text>
            <Text style={styles.specValue}>{quotation.expectedDeliveryDate}</Text>
          </View>
        )}
      </View>

      {quotation.additionalRequirements && (
        <Text style={styles.notesText}>Spec Notes: {quotation.additionalRequirements}</Text>
      )}

      {/* Optional Supporting Spec Document / Image */}
      {quotation.specAttachmentPath && (
        <View style={styles.attachmentSection}>
          <Text style={styles.attachmentHeading}>MANUFACTURER SPECIFICATION ATTACHMENT</Text>
          {quotation.specAttachmentMimeType?.startsWith('image/') ? (
            <NewChatImageBubble
              conversationId={quotation.conversationId}
              attachmentPath={quotation.specAttachmentPath}
              attachmentName={quotation.specAttachmentName}
              attachmentSize={quotation.specAttachmentSize}
              isMe={false}
            />
          ) : (
            <NewChatPdfCard
              conversationId={quotation.conversationId}
              attachmentPath={quotation.specAttachmentPath}
              attachmentName={quotation.specAttachmentName}
              attachmentSize={quotation.specAttachmentSize}
              compact
            />
          )}
        </View>
      )}

      {/* Supplier Quoted Terms Section */}
      {hasQuote && (
        <View style={styles.supplierOfferBox}>
          <View style={styles.offerTopRow}>
            <Text style={styles.offerKicker}>SUPPLIER QUOTED OFFER</Text>
            {estTotal != null && (
              <Text style={styles.offerTotal}>
                Est. Total ₹{estTotal.toLocaleString('en-IN')}
              </Text>
            )}
          </View>

          <View style={styles.specGrid}>
            <View style={styles.specCell}>
              <Text style={styles.specLabel}>Quoted Price</Text>
              <Text style={styles.offerPriceValue}>
                ₹{quotation.quotedPricePerUnit!.toLocaleString('en-IN')}/{quotation.unit}
              </Text>
            </View>
            <View style={styles.specCell}>
              <Text style={styles.specLabel}>Available Qty</Text>
              <Text style={styles.specValue}>
                {(quotation.availableQuantity ?? quotation.requiredQuantity).toLocaleString('en-IN')}{' '}
                {quotation.unit}
              </Text>
            </View>
            {quotation.quotedGrade && (
              <View style={styles.specCell}>
                <Text style={styles.specLabel}>Offered Grade</Text>
                <Text style={styles.specValue}>{quotation.quotedGrade}</Text>
              </View>
            )}
            {quotation.deliveryCommitment && (
              <View style={styles.specCell}>
                <Text style={styles.specLabel}>Delivery Commitment</Text>
                <Text style={styles.specValue}>{quotation.deliveryCommitment}</Text>
              </View>
            )}
          </View>

          {quotation.additionalTerms && (
            <Text style={styles.notesText}>Supplier Terms: {quotation.additionalTerms}</Text>
          )}

          {quotation.quotePdfPath && (
            <View style={{ marginTop: 4 }}>
              <NewChatPdfCard
                conversationId={quotation.conversationId}
                attachmentPath={quotation.quotePdfPath}
                attachmentName={quotation.quotePdfName || 'Supplier_Quotation.pdf'}
                attachmentSize={quotation.quotePdfSize}
                compact
              />
            </View>
          )}
        </View>
      )}

      {/* Linked Purchase Order Confirmation Banner */}
      {quotation.status === 'Accepted' && quotation.linkedPurchaseOrderId && (
        <Pressable
          onPress={() => onViewPurchaseOrder?.(quotation.linkedPurchaseOrderId!)}
          style={styles.poLinkedBanner}
          accessibilityRole="button"
          accessibilityLabel={`View Purchase Order ${quotation.linkedPurchaseOrderId}`}
        >
          <Ionicons name="checkmark-circle" size={18} color="#0E6626" />
          <View style={{ flex: 1 }}>
            <Text style={styles.poLinkedTitle}>
              Purchase Order Created: {quotation.linkedPurchaseOrderId}
            </Text>
            <Text style={styles.poLinkedSub}>
              Live 5-Step Delivery Tracker initialized · Tap to view deliveries
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color="#0E6626" />
        </Pressable>
      )}

      {/* Role-Specific Action Controls */}
      {canSupplierRespond && onSupplierRespond && (
        <Pressable
          onPress={() => onSupplierRespond(quotation)}
          disabled={busy}
          style={({ pressed }) => [styles.primaryActionBtn, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="pricetag-outline" size={16} color="#FFFFFF" />
          <Text style={styles.primaryActionText}>
            {hasQuote ? 'Update Quotation Offer' : 'Submit Quotation'}
          </Text>
        </Pressable>
      )}

      {canManufacturerDecide && (
        <View style={styles.decisionRow}>
          <Pressable
            onPress={() => onManufacturerAccept?.(quotation)}
            disabled={busy}
            style={({ pressed }) => [styles.acceptBtn, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
            <Text style={styles.acceptBtnText}>Accept & Create PO</Text>
          </Pressable>
          <Pressable
            onPress={() => onManufacturerNegotiate?.(quotation)}
            disabled={busy}
            style={({ pressed }) => [styles.negotiateBtn, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.negotiateBtnText}>Negotiate</Text>
          </Pressable>
          <Pressable
            onPress={() => onManufacturerReject?.(quotation)}
            disabled={busy}
            style={({ pressed }) => [styles.rejectBtn, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.rejectBtnText}>Reject</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

interface QuotationRequestModalProps {
  visible: boolean;
  conversationId: string;
  defaultMaterialName?: string;
  defaultQuantity?: number;
  defaultUnit?: string;
  defaultPurchaseDate?: string;
  defaultDeliveryDate?: string;
  onClose: () => void;
  onSubmitted: (result: { quotation: BusinessChatQuotation; message?: any }) => void;
}

const UNITS = ['kg', 'litres', 'bags', 'quintal'] as const;

export function NewQuotationRequestModal({
  visible,
  conversationId,
  defaultMaterialName = '',
  defaultQuantity = 0,
  defaultUnit = 'kg',
  defaultPurchaseDate = '',
  defaultDeliveryDate = '',
  onClose,
  onSubmitted,
}: QuotationRequestModalProps) {
  const [materialName, setMaterialName] = useState(defaultMaterialName);
  const [quantity, setQuantity] = useState(defaultQuantity > 0 ? String(defaultQuantity) : '');
  const [unit, setUnit] = useState(defaultUnit || 'kg');
  const [grade, setGrade] = useState('Premium Grade A');
  const [expectedPrice, setExpectedPrice] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(defaultPurchaseDate);
  const [deliveryDate, setDeliveryDate] = useState(defaultDeliveryDate);
  const [notes, setNotes] = useState('');
  const [specFile, setSpecFile] = useState<PickedChatFile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setMaterialName(
        defaultMaterialName && defaultMaterialName !== 'Direct Business Inquiry'
          ? defaultMaterialName
          : ''
      );
      setQuantity(defaultQuantity > 0 ? String(defaultQuantity) : '');
      setUnit(defaultUnit || 'kg');
      setPurchaseDate(defaultPurchaseDate || '');
      setDeliveryDate(defaultDeliveryDate || '');
      setError(null);
    }
  }, [visible, defaultMaterialName, defaultQuantity, defaultUnit, defaultPurchaseDate, defaultDeliveryDate]);

  const handlePickSpec = async () => {
    setError(null);
    const res = await pickChatAttachment('any');
    if (res.cancelled) return;
    if (!res.ok || !res.file) {
      setError(res.error || 'Could not select specification file.');
      return;
    }
    if (specFile?.previewUrl) revokePickedPreviewUrl(specFile.previewUrl);
    setSpecFile(res.file);
  };

  const handleClearSpec = () => {
    if (specFile?.previewUrl) revokePickedPreviewUrl(specFile.previewUrl);
    setSpecFile(null);
  };

  const handleSubmit = async () => {
    setError(null);
    const cleanMaterial = materialName.trim();
    const qtyNum = Number(quantity);
    if (!cleanMaterial) {
      setError('Please enter the raw material or product name.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Please enter a valid required quantity greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      let specMeta: Partial<CreateQuotationInput> = {};
      if (specFile) {
        const upRes = await newBusinessChatService.uploadAttachment(conversationId, specFile, {
          sendAsMessage: false,
        });
        if (!upRes.ok || !upRes.attachment) {
          setError(upRes.error || 'Failed to upload supporting specification file.');
          setSubmitting(false);
          return;
        }
        specMeta = {
          specAttachmentPath: upRes.attachment.path,
          specAttachmentName: upRes.attachment.name,
          specAttachmentMimeType: upRes.attachment.mimeType,
          specAttachmentSize: upRes.attachment.size,
        };
      }

      const res = await newBusinessChatService.createQuotationRequest({
        conversationId,
        materialName: cleanMaterial,
        requiredQuantity: qtyNum,
        unit,
        requiredGrade: grade.trim() || 'Premium',
        expectedPrice: expectedPrice.trim() ? Number(expectedPrice) : null,
        purchaseDate: purchaseDate.trim() || null,
        expectedDeliveryDate: deliveryDate.trim() || null,
        additionalRequirements: notes.trim() || null,
        ...specMeta,
      });

      if (!res.ok || !res.quotation) {
        setError(res.error || 'Unable to send quotation request.');
        return;
      }

      handleClearSpec();
      setExpectedPrice('');
      setNotes('');
      onSubmitted({ quotation: res.quotation, message: res.message });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalKicker}>PROCUREMENT QUOTE REQUEST</Text>
              <Text style={styles.modalTitle}>Request Supplier Quotation</Text>
            </View>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            <Text style={styles.fieldLabel}>Material / Product Name *</Text>
            <TextInput
              value={materialName}
              onChangeText={setMaterialName}
              placeholder="e.g., Raw Green Mango (Totapuri), Guntur Mirchi"
              placeholderTextColor="#9CA3AF"
              style={styles.fieldInput}
            />

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Required Quantity *</Text>
                <TextInput
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="numeric"
                  placeholder="e.g., 500"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Unit</Text>
                <View style={styles.unitRow}>
                  {UNITS.map((u) => (
                    <Pressable
                      key={u}
                      onPress={() => setUnit(u)}
                      style={[styles.unitChip, unit === u && styles.unitChipActive]}
                    >
                      <Text style={[styles.unitChipText, unit === u && styles.unitChipTextActive]}>
                        {u}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Required Quality Grade</Text>
                <TextInput
                  value={grade}
                  onChangeText={setGrade}
                  placeholder="Grade A / Export"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Target Price (₹/{unit})</Text>
                <TextInput
                  value={expectedPrice}
                  onChangeText={setExpectedPrice}
                  keyboardType="numeric"
                  placeholder="Optional"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Purchase Date (YYYY-MM-DD)</Text>
                <TextInput
                  value={purchaseDate}
                  onChangeText={setPurchaseDate}
                  placeholder="2026-05-15"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Expected Delivery Date</Text>
                <TextInput
                  value={deliveryDate}
                  onChangeText={setDeliveryDate}
                  placeholder="2026-05-20"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Additional Requirements</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Packaging, moisture level, transport or payment notes..."
              placeholderTextColor="#9CA3AF"
              multiline
              style={[styles.fieldInput, styles.fieldMultiline]}
            />

            <Text style={styles.fieldLabel}>Optional Spec Attachment (Image ≤10 MB or PDF ≤25 MB)</Text>
            {specFile ? (
              <View style={styles.attachedPill}>
                <Ionicons
                  name={specFile.kind === 'pdf' ? 'document-text' : 'image'}
                  size={18}
                  color="#0E6626"
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.attachedName} numberOfLines={1}>
                    {specFile.fileName}
                  </Text>
                  <Text style={styles.attachedMeta}>{formatFileSize(specFile.size)}</Text>
                </View>
                <Pressable onPress={handleClearSpec} style={styles.removeSmallBtn}>
                  <Ionicons name="close" size={16} color="#374151" />
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={handlePickSpec} style={styles.pickFileBtn}>
                <Ionicons name="attach" size={18} color="#0E6626" />
                <Text style={styles.pickFileBtnText}>Attach Quality Spec Image or PDF</Text>
              </Pressable>
            )}

            {error && <Text style={styles.formError}>{error}</Text>}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={[styles.submitModalBtn, submitting && styles.disabledBtn]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="send" size={16} color="#FFFFFF" />
              )}
              <Text style={styles.submitModalBtnText}>
                {submitting ? 'Sending Quotation Request...' : 'Send Quotation Request'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

interface QuotationResponseModalProps {
  visible: boolean;
  quotation: BusinessChatQuotation | null;
  onClose: () => void;
  onSubmitted: (result: { quotation: BusinessChatQuotation; message?: any }) => void;
}

export function NewQuotationResponseModal({
  visible,
  quotation,
  onClose,
  onSubmitted,
}: QuotationResponseModalProps) {
  const [quotedPrice, setQuotedPrice] = useState('');
  const [availableQty, setAvailableQty] = useState('');
  const [quotedGrade, setQuotedGrade] = useState('');
  const [deliveryCommitment, setDeliveryCommitment] = useState('');
  const [additionalTerms, setAdditionalTerms] = useState('');
  const [pdfFile, setPdfFile] = useState<PickedChatFile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && quotation) {
      setQuotedPrice(
        quotation.quotedPricePerUnit != null
          ? String(quotation.quotedPricePerUnit)
          : quotation.expectedPrice != null
          ? String(quotation.expectedPrice)
          : ''
      );
      setAvailableQty(
        String(quotation.availableQuantity ?? quotation.requiredQuantity ?? '')
      );
      setQuotedGrade(quotation.quotedGrade || quotation.requiredGrade || 'Premium');
      setDeliveryCommitment(quotation.deliveryCommitment || 'Within 3-5 business days');
      setAdditionalTerms(quotation.additionalTerms || '');
      setPdfFile(null);
      setError(null);
    }
  }, [visible, quotation]);

  const handlePickPdf = async () => {
    setError(null);
    const res = await pickChatAttachment('pdf');
    if (res.cancelled) return;
    if (!res.ok || !res.file) {
      setError(res.error || 'Only PDF documents up to 25 MB are allowed.');
      return;
    }
    setPdfFile(res.file);
  };

  const handleSubmit = async () => {
    if (!quotation) return;
    setError(null);
    const priceNum = Number(quotedPrice);
    const qtyNum = Number(availableQty);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setError('Please enter a valid quoted price per unit.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Please enter a valid available quantity.');
      return;
    }

    setSubmitting(true);
    try {
      let pdfMeta: Partial<RespondQuotationInput> = {};
      if (pdfFile) {
        const upRes = await newBusinessChatService.uploadAttachment(
          quotation.conversationId,
          pdfFile,
          { sendAsMessage: false }
        );
        if (!upRes.ok || !upRes.attachment) {
          setError(upRes.error || 'Unable to upload quotation PDF.');
          setSubmitting(false);
          return;
        }
        pdfMeta = {
          quotePdfPath: upRes.attachment.path,
          quotePdfName: upRes.attachment.name,
          quotePdfMimeType: upRes.attachment.mimeType,
          quotePdfSize: upRes.attachment.size,
        };
      }

      const res = await newBusinessChatService.respondToQuotation(quotation.id, {
        quotedPricePerUnit: priceNum,
        availableQuantity: qtyNum,
        quotedGrade: quotedGrade.trim() || quotation.requiredGrade,
        deliveryCommitment: deliveryCommitment.trim() || 'As scheduled',
        additionalTerms: additionalTerms.trim() || undefined,
        ...pdfMeta,
      });

      if (!res.ok || !res.quotation) {
        setError(res.error || 'Failed to submit quotation.');
        return;
      }

      onSubmitted({ quotation: res.quotation, message: res.message });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalKicker}>SUPPLIER PRICING OFFER</Text>
              <Text style={styles.modalTitle} numberOfLines={1}>
                Quote: {quotation?.materialName || 'Material'}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            {quotation && (
              <View style={styles.summaryStrip}>
                <Text style={styles.summaryStripText}>
                  Requested: {quotation.requiredQuantity.toLocaleString('en-IN')} {quotation.unit} ·{' '}
                  {quotation.requiredGrade}
                  {quotation.expectedPrice != null
                    ? ` · Target ₹${quotation.expectedPrice}/${quotation.unit}`
                    : ''}
                </Text>
              </View>
            )}

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>
                  Quoted Price (₹/{quotation?.unit || 'kg'}) *
                </Text>
                <TextInput
                  value={quotedPrice}
                  onChangeText={setQuotedPrice}
                  keyboardType="numeric"
                  placeholder="e.g., 68"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>
                  Available Qty ({quotation?.unit || 'kg'}) *
                </Text>
                <TextInput
                  value={availableQty}
                  onChangeText={setAvailableQty}
                  keyboardType="numeric"
                  placeholder="e.g., 500"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Offered Product Grade</Text>
            <TextInput
              value={quotedGrade}
              onChangeText={setQuotedGrade}
              placeholder="Grade A Fresh Harvest"
              placeholderTextColor="#9CA3AF"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>Delivery Commitment</Text>
            <TextInput
              value={deliveryCommitment}
              onChangeText={setDeliveryCommitment}
              placeholder="e.g., Dispatch within 48 hrs via covered tempo"
              placeholderTextColor="#9CA3AF"
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>Additional Terms & Payment Conditions</Text>
            <TextInput
              value={additionalTerms}
              onChangeText={setAdditionalTerms}
              placeholder="e.g., GST included, 30% advance on dispatch, moisture < 10%..."
              placeholderTextColor="#9CA3AF"
              multiline
              style={[styles.fieldInput, styles.fieldMultiline]}
            />

            <Text style={styles.fieldLabel}>Optional Official PDF Quotation (Max 25 MB)</Text>
            {pdfFile ? (
              <View style={styles.attachedPill}>
                <Ionicons name="document-text" size={18} color="#991B1B" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.attachedName} numberOfLines={1}>
                    {pdfFile.fileName}
                  </Text>
                  <Text style={styles.attachedMeta}>{formatFileSize(pdfFile.size)}</Text>
                </View>
                <Pressable onPress={() => setPdfFile(null)} style={styles.removeSmallBtn}>
                  <Ionicons name="close" size={16} color="#374151" />
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={handlePickPdf} style={styles.pickFileBtn}>
                <Ionicons name="document-attach-outline" size={18} color="#0E6626" />
                <Text style={styles.pickFileBtnText}>Attach Official Quotation PDF</Text>
              </Pressable>
            )}

            {error && <Text style={styles.formError}>{error}</Text>}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={[styles.submitModalBtn, submitting && styles.disabledBtn]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="checkmark-done" size={16} color="#FFFFFF" />
              )}
              <Text style={styles.submitModalBtnText}>
                {submitting ? 'Submitting Quotation...' : 'Send Official Quotation'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  quoteCard: {
    backgroundColor: '#FFFDF7',
    borderWidth: 1.4,
    borderColor: '#D4AF37',
    borderRadius: 16,
    padding: 13,
    gap: 10,
    width: '100%',
  },
  quoteHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  quoteKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.8,
    color: '#0E6626',
  },
  quoteTitle: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: '#083A15',
    marginTop: 2,
  },
  specGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  specCell: {
    minWidth: '45%',
    flexGrow: 1,
    backgroundColor: '#FAF5E6',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
  },
  specLabel: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#6B7280',
  },
  specValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#111827',
    marginTop: 1,
  },
  notesText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: '#374151',
  },
  attachmentSection: {
    gap: 6,
    paddingTop: 4,
  },
  attachmentHeading: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.7,
    color: '#6B7280',
  },
  supplierOfferBox: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#0E6626',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  offerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  offerKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: '#0E6626',
  },
  offerTotal: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#065F46',
  },
  offerPriceValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: '#0E6626',
    marginTop: 1,
  },
  poLinkedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#16A34A',
    borderRadius: 12,
    padding: 10,
  },
  poLinkedTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#14532D',
  },
  poLinkedSub: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#166534',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0E6626',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 11,
    paddingVertical: 11,
    minHeight: 44,
  },
  primaryActionText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  decisionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  acceptBtn: {
    flex: 2,
    minWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#0E6626',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 10,
    paddingVertical: 10,
    minHeight: 42,
  },
  acceptBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  negotiateBtn: {
    flex: 1,
    minWidth: 82,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 10,
    paddingVertical: 10,
    minHeight: 42,
  },
  negotiateBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#92400E',
  },
  rejectBtn: {
    flex: 1,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 10,
    paddingVertical: 10,
    minHeight: 42,
  },
  rejectBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#991B1B',
  },
  pressed: { opacity: 0.86 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 14, 12, 0.65)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: '#FAF8F2',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0E6626',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
    borderBottomColor: '#D4AF37',
  },
  modalKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.9,
    color: '#F5D56E',
  },
  modalTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: '#FFFFFF',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
    gap: 10,
    paddingBottom: 28,
  },
  summaryStrip: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#0E6626',
    borderRadius: 10,
    padding: 10,
  },
  summaryStripText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#065F46',
  },
  fieldLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#374151',
    marginTop: 4,
  },
  fieldInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#D1D5DB',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: '#111827',
    minHeight: 44,
  },
  fieldMultiline: {
    minHeight: 74,
    textAlignVertical: 'top',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  unitRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  unitChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  unitChipActive: {
    backgroundColor: '#0E6626',
    borderColor: '#D4AF37',
  },
  unitChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#374151',
  },
  unitChipTextActive: {
    color: '#FFFFFF',
  },
  pickFileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: '#0E6626',
    borderRadius: 12,
    paddingVertical: 12,
    minHeight: 46,
  },
  pickFileBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#0E6626',
  },
  attachedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#0E6626',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  attachedName: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#111827',
  },
  attachedMeta: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#4B5563',
  },
  removeSmallBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formError: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#B91C1C',
  },
  submitModalBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0E6626',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    borderRadius: Radii.pill,
    paddingVertical: 13,
    minHeight: 48,
  },
  disabledBtn: { opacity: 0.65 },
  submitModalBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
});
