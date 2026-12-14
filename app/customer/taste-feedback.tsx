import React, { useState, useMemo, useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Pressable,
  Image,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterChips } from '@/components/common/FilterChips';
import { useAppStore } from '@/store/useAppStore';
import {
  SpiceFeedbackOption,
  SournessFeedbackOption,
  SaltinessFeedbackOption,
  OilLevelFeedbackOption,
  SweetnessFeedbackOption,
  AdditionalTasteIssue,
  TasteFeedbackSubmission,
} from '@/types';

const SPICE_OPTIONS: SpiceFeedbackOption[] = ['Too mild', 'Slightly mild', 'Just right', 'Too spicy', 'Extremely spicy'];
const SOUR_OPTIONS: SournessFeedbackOption[] = ['Not sour enough', 'Slightly sour', 'Just right', 'Too sour', 'Extremely sour'];
const SALT_OPTIONS: SaltinessFeedbackOption[] = ['Not salty enough', 'Slightly low', 'Just right', 'Too salty', 'Extremely salty'];
const OIL_OPTIONS: OilLevelFeedbackOption[] = ['Too little oil', 'Slightly less oil', 'Just right', 'Too much oil'];
const SWEET_OPTIONS: SweetnessFeedbackOption[] = ['Not sweet enough', 'Slightly sweet', 'Balanced', 'Too sweet'];

const ADDITIONAL_ISSUES_LIST: AdditionalTasteIssue[] = [
  'Bitter taste',
  'Unusual taste',
  'Unusual smell',
  'Unpleasant mango texture',
  'Hard mango pieces',
  'Too much chilli flavour',
  'Too much salt flavour',
  'Other',
];

export default function CustomerTasteFeedbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ orderId?: string; productId?: string }>();
  const showToast = useAppStore((s) => s.showToast);
  const customerOrders = useAppStore((s) => s.customerOrders);
  const submitTasteFeedback = useAppStore((s) => s.submitTasteFeedback);
  const tasteFeedbacks = useAppStore((s) => s.tasteFeedbacks);
  const customerUser = useAppStore((s) => s.customerUser);

  const [activeTab, setActiveTab] = useState<'submit' | 'history'>('submit');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<TasteFeedbackSubmission | null>(null);

  // Delivered/eligible orders
  const eligibleOrders = useMemo(() => {
    const list = customerOrders.filter(
      (o) => o.status === 'DELIVERED' || o.status === 'CONFIRMED' || o.status === 'DISPATCHED'
    );
    return list.length > 0 ? list : customerOrders;
  }, [customerOrders]);

  const initialOrderId =
    params.orderId && eligibleOrders.some((o) => o.id === params.orderId)
      ? params.orderId
      : eligibleOrders[0]?.id ?? 'ORD-2026-891';

  const [selectedOrderId, setSelectedOrderId] = useState<string>(initialOrderId);

  const currentOrder = useMemo(
    () => eligibleOrders.find((o) => o.id === selectedOrderId) ?? eligibleOrders[0],
    [eligibleOrders, selectedOrderId]
  );

  const productOptions = useMemo(() => {
    if (!currentOrder || !currentOrder.items || currentOrder.items.length === 0) {
      return [{ productId: 'fg-avakaya-500', name: 'Andhra Avakaya Mango Pickle', size: '500 g' }];
    }
    return currentOrder.items.map((i) => ({
      productId: i.productId,
      name: i.name,
      size: i.sizeLabel,
    }));
  }, [currentOrder]);

  const [selectedProduct, setSelectedProduct] = useState(
    productOptions[0] ?? { productId: 'fg-avakaya-500', name: 'Andhra Avakaya Mango Pickle', size: '500 g' }
  );

  // Taste Questionnaire State
  const [spice, setSpice] = useState<SpiceFeedbackOption>('Just right');
  const [sourness, setSourness] = useState<SournessFeedbackOption>('Just right');
  const [saltiness, setSaltiness] = useState<SaltinessFeedbackOption>('Just right');
  const [oil, setOil] = useState<OilLevelFeedbackOption>('Just right');
  const [sweetness, setSweetness] = useState<SweetnessFeedbackOption>('Balanced');
  const [additionalIssues, setAdditionalIssues] = useState<AdditionalTasteIssue[]>([]);
  const [rating, setRating] = useState<number>(4);
  const [wouldBuyAgain, setWouldBuyAgain] = useState<'Yes' | 'Maybe' | 'No'>('Yes');
  const [comment, setComment] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string>(
    'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=600&q=85'
  );
  const [step, setStep] = useState<'form' | 'review' | 'success'>('form');
  const [submittedRecord, setSubmittedRecord] = useState<TasteFeedbackSubmission | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleAdditionalIssue = (issue: AdditionalTasteIssue) => {
    if (additionalIssues.includes(issue)) {
      setAdditionalIssues(additionalIssues.filter((i) => i !== issue));
    } else {
      setAdditionalIssues([...additionalIssues, issue]);
    }
  };

  const handleReview = () => {
    setStep('review');
  };

  const handleSubmit = () => {
    setSubmitting(true);
    setTimeout(() => {
      const record = submitTasteFeedback({
        customerId: customerUser?.id ?? 'cust-1',
        customerName: customerUser?.fullName ?? 'Aarav Sharma',
        orderId: selectedOrderId,
        productId: selectedProduct.productId,
        productName: `${selectedProduct.name} (${selectedProduct.size})`,
        batchRef: 'BAT-AVA-260610-02',
        spiceFeedback: spice,
        sournessFeedback: sourness,
        saltinessFeedback: saltiness,
        oilFeedback: oil,
        sweetnessFeedback: sweetness,
        additionalIssues,
        overallRating: rating,
        wouldBuyAgain,
        writtenComment: comment,
        photoUrl,
      });
      setSubmitting(false);
      setSubmittedRecord(record);
      setStep('success');
    }, 600);
  };

  const mySubmissions = useMemo(() => {
    return tasteFeedbacks.filter(
      (tf) => tf.customerId === (customerUser?.id ?? 'cust-1') || tf.customerName === (customerUser?.fullName ?? 'Aarav Sharma')
    );
  }, [tasteFeedbacks, customerUser]);

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <TopBar title="Taste Complaint Detective" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        
        {/* TOP TAB SWITCHER */}
        <View style={styles.tabRow}>
          <FrostedBackdrop variant="pill" intensity={24} />
          <Pressable
            style={[styles.tabBtn, activeTab === 'submit' && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab('submit');
              setStep('form');
            }}
          >
            <Text style={[styles.tabText, activeTab === 'submit' && styles.tabTextActive]}>
              Share Taste Feedback
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
            onPress={() => setActiveTab('history')}
          >
            <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
              My Taste Feedback ({mySubmissions.length})
            </Text>
          </Pressable>
        </View>

        {activeTab === 'history' ? (
          <View style={{ gap: 12 }}>
            <View style={styles.sectionHeaderPill}>
              <Text style={styles.sectionHeader}>Your Submitted Taste Reports</Text>
            </View>
            {mySubmissions.length === 0 ? (
              <View style={styles.emptyCard}>
                <FrostedBackdrop />
                <Ionicons name="chatbubbles-outline" size={36} color={Burgundy.goldLight} />
                <Text style={styles.emptyTitle}>No taste feedback submitted yet</Text>
                <Text style={styles.emptySub}>
                  Select a delivered pickle order and submit structured feedback to help our manufacturers improve quality.
                </Text>
                <Button
                  title="Share Feedback Now"
                  variant="turmeric"
                  compact
                  onPress={() => {
                    setActiveTab('submit');
                    setStep('form');
                  }}
                  style={{ marginTop: 8 }}
                />
              </View>
            ) : (
              mySubmissions.map((tf) => (
                <Pressable
                  key={tf.id}
                  style={styles.historyCard}
                  onPress={() => setSelectedHistoryItem(tf)}
                >
                  <FrostedBackdrop />
                  <View style={styles.historyTop}>
                    <Text style={styles.historyId}>{tf.id}</Text>
                    <StatusBadge
                      label={tf.investigationStatus}
                      tone={
                        tf.investigationStatus === 'Investigation Completed'
                          ? 'green'
                          : tf.investigationStatus === 'Under Review'
                          ? 'amber'
                          : 'blue'
                      }
                    />
                  </View>
                  <Text style={styles.historyTitle}>{tf.productName}</Text>
                  <Text style={styles.historyMeta}>
                    Order #{tf.orderId} · {tf.createdAt} · {tf.overallRating}★
                  </Text>
                  <View style={styles.tagRow}>
                    {tf.categories.map((c, i) => (
                      <View key={i} style={styles.catPill}>
                        <Text style={styles.catPillText}>
                          {c.category}: {c.subcategory}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {tf.writtenComment ? (
                    <Text style={styles.historyComment}>"{tf.writtenComment}"</Text>
                  ) : null}
                  {tf.findings ? (
                    <View style={styles.findingBox}>
                      <Text style={styles.findingTitle}>Manufacturer QA Finding:</Text>
                      <Text style={styles.findingText}>{tf.findings}</Text>
                    </View>
                  ) : null}
                  <Text style={styles.viewDetailLink}>View full details →</Text>
                </Pressable>
              ))
            )}
          </View>
        ) : step === 'success' && submittedRecord ? (
          <View style={styles.successCard}>
            <FrostedBackdrop variant="elevated" intensity={30} />
            <View style={styles.successIconCircle}>
              <Ionicons name="checkmark-sharp" size={32} color={Burgundy.cream} />
            </View>
            <Text style={styles.successTitle}>Taste Feedback Submitted!</Text>
            <Text style={styles.successSub}>
              Thank you! Your feedback for {submittedRecord.productName} has been received by the manufacturer QA team and automatically organized into root-cause complaint categories.
            </Text>

            <View style={styles.summaryBox}>
              <Text style={styles.summaryRow}>Report ID: {submittedRecord.id}</Text>
              <Text style={styles.summaryRow}>Order ID: #{submittedRecord.orderId}</Text>
              <Text style={styles.summaryRow}>Investigation Status: {submittedRecord.investigationStatus}</Text>
              <Text style={styles.summaryRow}>
                Auto-Classified Categories: {submittedRecord.categories.map((c) => c.category).join(', ') || 'General Review'}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 8 }}>
              <Button
                title="View All My Feedback"
                variant="primary"
                fullWidth
                onPress={() => setActiveTab('history')}
              />
            </View>
            <Button
              title="Submit Another Product Feedback"
              variant="secondary"
              fullWidth
              onPress={() => {
                setStep('form');
                setSubmittedRecord(null);
              }}
            />
          </View>
        ) : step === 'review' ? (
          <View style={styles.card}>
            <FrostedBackdrop />
            <Text style={styles.cardTitle}>Review Your Taste Feedback</Text>
            <Text style={styles.cardSub}>
              Please verify your taste evaluation before transmitting to the manufacturer QA dashboard.
            </Text>

            <View style={styles.reviewBlock}>
              <Text style={styles.reviewLabel}>Product Evaluated:</Text>
              <Text style={styles.reviewVal}>{selectedProduct.name} ({selectedProduct.size})</Text>

              <Text style={styles.reviewLabel}>Linked Order:</Text>
              <Text style={styles.reviewVal}>#{selectedOrderId}</Text>

              <Text style={styles.reviewLabel}>Sensory Feedback:</Text>
              <Text style={styles.reviewVal}>• Spice Level: {spice}</Text>
              <Text style={styles.reviewVal}>• Sourness: {sourness}</Text>
              <Text style={styles.reviewVal}>• Saltiness: {saltiness}</Text>
              <Text style={styles.reviewVal}>• Oil Level: {oil}</Text>
              <Text style={styles.reviewVal}>• Sweetness: {sweetness}</Text>

              {additionalIssues.length > 0 && (
                <>
                  <Text style={styles.reviewLabel}>Additional Taste Issues:</Text>
                  <Text style={styles.reviewVal}>{additionalIssues.join(', ')}</Text>
                </>
              )}

              <Text style={styles.reviewLabel}>Overall Taste Rating:</Text>
              <Text style={styles.reviewVal}>{rating} / 5 Stars</Text>

              <Text style={styles.reviewLabel}>Would Buy Again:</Text>
              <Text style={styles.reviewVal}>{wouldBuyAgain}</Text>

              {comment ? (
                <>
                  <Text style={styles.reviewLabel}>Customer Comment:</Text>
                  <Text style={styles.reviewVal}>"{comment}"</Text>
                </>
              ) : null}
            </View>

            <View style={styles.btnRow}>
              <Button
                title="Back to Edit"
                variant="secondary"
                onPress={() => setStep('form')}
                style={{ flex: 1 }}
              />
              <Button
                title="Confirm & Submit"
                variant="primary"
                loading={submitting}
                disabled={submitting}
                onPress={handleSubmit}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {/* STEP 1: ORDER & PRODUCT SELECTION */}
            <View style={styles.card}>
              <FrostedBackdrop />
              <Text style={styles.stepNum}>STEP 1 OF 3</Text>
              <Text style={styles.cardTitle}>Select Purchased Pickle Product</Text>
              <Text style={styles.cardSub}>
                Feedback can only be submitted for your verified delivered orders.
              </Text>

              <Text style={styles.label}>Select Delivered Order *</Text>
              <FilterChips
                options={eligibleOrders.map((o) => `#${o.id}`)}
                selected={`#${selectedOrderId}`}
                onSelect={(val) => {
                  const id = val.replace('#', '');
                  setSelectedOrderId(id);
                }}
              />

              <Text style={styles.label}>Select Purchased Product *</Text>
              <FilterChips
                options={productOptions.map((p) => `${p.name} · ${p.size}`)}
                selected={`${selectedProduct.name} · ${selectedProduct.size}`}
                onSelect={(val) => {
                  const found = productOptions.find((p) => `${p.name} · ${p.size}` === val);
                  if (found) setSelectedProduct(found);
                }}
              />
            </View>

            {/* STEP 2: TASTE QUESTIONNAIRE */}
            <View style={styles.card}>
              <FrostedBackdrop />
              <Text style={styles.stepNum}>STEP 2 OF 3</Text>
              <Text style={styles.cardTitle}>Taste & Sensory Evaluation</Text>
              <Text style={styles.cardSub}>
                Answer these calibrated questions to help identify formulation or batch balance issues.
              </Text>

              <Text style={styles.label}>Spice Level</Text>
              <FilterChips
                options={SPICE_OPTIONS}
                selected={spice}
                onSelect={(v) => setSpice(v as SpiceFeedbackOption)}
              />

              <Text style={styles.label}>Sourness / Tanginess</Text>
              <FilterChips
                options={SOUR_OPTIONS}
                selected={sourness}
                onSelect={(v) => setSourness(v as SournessFeedbackOption)}
              />

              <Text style={styles.label}>Saltiness</Text>
              <FilterChips
                options={SALT_OPTIONS}
                selected={saltiness}
                onSelect={(v) => setSaltiness(v as SaltinessFeedbackOption)}
              />

              <Text style={styles.label}>Oil Level</Text>
              <FilterChips
                options={OIL_OPTIONS}
                selected={oil}
                onSelect={(v) => setOil(v as OilLevelFeedbackOption)}
              />

              <Text style={styles.label}>Sweetness</Text>
              <FilterChips
                options={SWEET_OPTIONS}
                selected={sweetness}
                onSelect={(v) => setSweetness(v as SweetnessFeedbackOption)}
              />

              <Text style={styles.label}>Additional Taste Issues (Multi-Select)</Text>
              <View style={styles.chipsWrap}>
                {ADDITIONAL_ISSUES_LIST.map((issue) => {
                  const active = additionalIssues.includes(issue);
                  return (
                    <Pressable
                      key={issue}
                      style={[styles.chipBox, active && styles.chipBoxActive]}
                      onPress={() => toggleAdditionalIssue(issue)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {issue}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Overall Taste Rating</Text>
              <View style={styles.ratingRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable key={star} onPress={() => setRating(star)} style={{ padding: 6 }}>
                    <Ionicons
                      name={star <= rating ? 'star' : 'star-outline'}
                      size={28}
                      color={star <= rating ? Burgundy.gold : Burgundy.creamMuted}
                    />
                  </Pressable>
                ))}
                <Text style={styles.ratingLabel}>{rating} / 5 Stars</Text>
              </View>

              <Text style={styles.label}>Would You Buy This Pickle Again?</Text>
              <FilterChips
                options={['Yes', 'Maybe', 'No']}
                selected={wouldBuyAgain}
                onSelect={(v) => setWouldBuyAgain(v as any)}
              />
            </View>

            {/* STEP 3: WRITTEN COMMENTS & PHOTO ATTACHMENT */}
            <View style={styles.card}>
              <FrostedBackdrop />
              <Text style={styles.stepNum}>STEP 3 OF 3</Text>
              <Text style={styles.cardTitle}>Written Comments & Photos</Text>
              <Text style={styles.cardSub}>
                Provide descriptive details and optional jar photo for the manufacturer investigation team.
              </Text>

              <Text style={styles.label}>Written Comments (Optional)</Text>
              <TextInput
                value={comment}
                onChangeText={setComment}
                placeholder="Describe what felt off regarding taste, pungency, piece texture, or aftertaste..."
                placeholderTextColor={Burgundy.creamMuted}
                multiline
                style={styles.textarea}
              />

              <Text style={styles.label}>Product Photograph</Text>
              <View style={styles.imgPreviewBox}>
                <Image source={{ uri: photoUrl }} style={styles.previewImg} resizeMode="cover" />
                <View style={styles.badgeOverlay}>
                  <FrostedBackdrop variant="pill" intensity={24} />
                  <Ionicons name="camera" size={14} color={Burgundy.cream} />
                  <Text style={styles.badgeOverlayText}>Attached</Text>
                </View>
              </View>

              <Button
                title="Change Photo"
                variant="secondary"
                compact
                onPress={() => fileInputRef.current?.click()}
                style={{ marginTop: 6 }}
              />

              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const url = URL.createObjectURL(file);
                    setPhotoUrl(url);
                    showToast('Jar photograph attached successfully');
                  }
                }}
              />

              <Button
                title="Review Taste Feedback"
                variant="turmeric"
                fullWidth
                onPress={handleReview}
                style={{ marginTop: 12 }}
              />
            </View>
          </View>
        )}

      </ScrollView>

      {/* INDIVIDUAL FEEDBACK DETAILS MODAL */}
      <Modal visible={selectedHistoryItem !== null} transparent animationType="slide">
        {selectedHistoryItem && (
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <FrostedBackdrop variant="elevated" intensity={38} />
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Feedback Details: {selectedHistoryItem.id}</Text>
                <Pressable onPress={() => setSelectedHistoryItem(null)}>
                  <Ionicons name="close" size={24} color={Burgundy.cream} />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
                <Text style={styles.detailProduct}>{selectedHistoryItem.productName}</Text>
                <Text style={styles.detailMeta}>Order ID: #{selectedHistoryItem.orderId} · Submitted: {selectedHistoryItem.createdAt}</Text>
                
                <View style={styles.statusRow}>
                  <Text style={styles.statusLabel}>Investigation Status:</Text>
                  <StatusBadge
                    label={selectedHistoryItem.investigationStatus}
                    tone={
                      selectedHistoryItem.investigationStatus === 'Investigation Completed'
                        ? 'green'
                        : selectedHistoryItem.investigationStatus === 'Under Review'
                        ? 'amber'
                        : 'blue'
                    }
                  />
                </View>

                <View style={styles.detailCard}>
                  <Text style={styles.detailSubhead}>Your Taste Evaluation</Text>
                  <Text style={styles.detailLine}>• Spice Level: <Text style={styles.boldText}>{selectedHistoryItem.spiceFeedback}</Text></Text>
                  <Text style={styles.detailLine}>• Sourness: <Text style={styles.boldText}>{selectedHistoryItem.sournessFeedback}</Text></Text>
                  <Text style={styles.detailLine}>• Saltiness: <Text style={styles.boldText}>{selectedHistoryItem.saltinessFeedback}</Text></Text>
                  <Text style={styles.detailLine}>• Oil Level: <Text style={styles.boldText}>{selectedHistoryItem.oilFeedback}</Text></Text>
                  <Text style={styles.detailLine}>• Sweetness: <Text style={styles.boldText}>{selectedHistoryItem.sweetnessFeedback}</Text></Text>
                  {selectedHistoryItem.additionalIssues.length > 0 && (
                    <Text style={styles.detailLine}>• Additional Issues: <Text style={styles.boldText}>{selectedHistoryItem.additionalIssues.join(', ')}</Text></Text>
                  )}
                  <Text style={styles.detailLine}>• Rating: <Text style={styles.boldText}>{selectedHistoryItem.overallRating} / 5 Stars</Text></Text>
                  <Text style={styles.detailLine}>• Buy Again: <Text style={styles.boldText}>{selectedHistoryItem.wouldBuyAgain}</Text></Text>
                  {selectedHistoryItem.writtenComment ? (
                    <Text style={styles.detailLine}>• Comment: <Text style={styles.boldText}>"{selectedHistoryItem.writtenComment}"</Text></Text>
                  ) : null}
                </View>

                {selectedHistoryItem.findings ? (
                  <View style={styles.findingCard}>
                    <Text style={styles.findingHeader}>Manufacturer Investigation Finding</Text>
                    <Text style={styles.findingBody}>{selectedHistoryItem.findings}</Text>
                    {selectedHistoryItem.correctiveActions && selectedHistoryItem.correctiveActions.length > 0 ? (
                      <Text style={[styles.findingBody, { marginTop: 4 }]}>
                        Corrective Action: {selectedHistoryItem.correctiveActions.join(', ')}
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.infoBanner}>
                    <Ionicons name="time-outline" size={16} color={Burgundy.goldLight} />
                    <Text style={styles.infoText}>The manufacturer quality team is actively analyzing this batch.</Text>
                  </View>
                )}

                <Button
                  title="Close Details"
                  variant="secondary"
                  fullWidth
                  onPress={() => setSelectedHistoryItem(null)}
                  style={{ marginTop: 8 }}
                />
              </ScrollView>
            </View>
          </View>
        )}
      </Modal>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 40 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderRadius: Radii.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.capsule(20),
  },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: Radii.pill },
  tabBtnActive: { backgroundColor: Burgundy.chilliRed },
  tabText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamSoft },
  tabTextActive: { color: Burgundy.cream },
  sectionHeaderPill: {
    alignSelf: 'flex-start',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  sectionHeader: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  card: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(22),
  },
  stepNum: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream, marginTop: 10, marginBottom: 4 },
  textarea: {
    height: 90,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.cream,
    textAlignVertical: 'top',
    ...WebGlassStyle.input(14),
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipBox: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  chipBoxActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.goldLight },
  chipText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamSoft },
  chipTextActive: { color: Burgundy.cream },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight, marginLeft: 10 },
  imgPreviewBox: {
    height: 150,
    borderRadius: Radii.md,
    overflow: 'hidden',
    backgroundColor: Burgundy.wineDeep,
    position: 'relative',
  },
  previewImg: { width: '100%', height: '100%' },
  badgeOverlay: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Burgundy.glassCapsule,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    ...WebGlassStyle.capsule(16),
  },
  badgeOverlayText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  reviewBlock: {
    backgroundColor: Burgundy.glassDark,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    gap: 4,
  },
  reviewLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, marginTop: 4 },
  reviewVal: { fontFamily: Fonts.sansMedium, fontSize: 13, color: Burgundy.cream },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  successCard: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorderStrong,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(24),
  },
  successIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 2,
    borderColor: Burgundy.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream, textAlign: 'center' },
  successSub: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamSoft, textAlign: 'center', lineHeight: 18 },
  summaryBox: {
    width: '100%',
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
  },
  summaryRow: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.cream },
  historyCard: {
    backgroundColor: CustomerThemePalette.cardSurface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(22),
  },
  historyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  historyId: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  historyTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  historyMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catPill: {
    backgroundColor: Burgundy.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  catPillText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  historyComment: { fontFamily: Fonts.sans, fontStyle: 'italic', fontSize: 12, color: Burgundy.cream },
  findingBox: {
    backgroundColor: Burgundy.glassDark,
    padding: 10,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    gap: 2,
  },
  findingTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  findingText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.cream },
  viewDetailLink: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, marginTop: 4 },
  emptyCard: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(22),
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, textAlign: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.56)', justifyContent: 'flex-end', alignItems: 'center' },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderTopWidth: 2,
    borderColor: '#2563EB',
    padding: 20,
    maxHeight: '85%',
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(28),
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
    paddingBottom: 8,
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  detailProduct: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  detailMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 },
  statusLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  detailCard: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    gap: 4,
  },
  detailSubhead: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight, marginBottom: 4 },
  detailLine: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  boldText: { fontFamily: Fonts.sansBold, color: Burgundy.goldLight },
  findingCard: {
    backgroundColor: Burgundy.mintBg,
    borderWidth: 1,
    borderColor: 'rgba(167, 227, 184, 0.35)',
    borderRadius: Radii.md,
    padding: 12,
    gap: 4,
  },
  findingHeader: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.mintText },
  findingBody: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.cream },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    borderRadius: Radii.sm,
  },
  infoText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
});
