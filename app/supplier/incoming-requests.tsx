import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { SectionTitle } from '@/components/common/SectionTitle';
import { useAppStore } from '@/store/useAppStore';
import { FpoMarketplaceQuote, FpoRequestRecipient } from '@/types';
import { formatINR, formatWeight } from '@/utils/format';
import { translateStatus, useTranslation } from '@/lib/i18n';

type TabFilter = 'all' | 'new' | 'quoted' | 'accepted' | 'declined';

export default function IncomingManufacturerRequestsScreen() {
  const { t } = useTranslation();
  const supplierProfile = useAppStore((s) => s.supplierProfile);
  const customerUser = useAppStore((s) => s.customerUser);
  const incomingRequests = useAppStore((s) => s.incomingRequests);
  const fpoQuotes = useAppStore((s) => s.fpoQuotes);
  const marketplaceLoading = useAppStore((s) => s.marketplaceLoading);
  const marketplaceDataError = useAppStore((s) => s.marketplaceDataError);
  const marketplaceMigrationPending = useAppStore((s) => s.marketplaceMigrationPending);
  const loadMarketplaceData = useAppStore((s) => s.loadMarketplaceData);
  const respondToIncomingRequestAction = useAppStore((s) => s.respondToIncomingRequestAction);
  const respondToListingQuoteAction = useAppStore((s) => s.respondToListingQuoteAction);

  const [tab, setTab] = useState<TabFilter>('all');
  const [selectedRecipient, setSelectedRecipient] = useState<FpoRequestRecipient | null>(null);
  const [selectedInquiry, setSelectedInquiry] = useState<FpoMarketplaceQuote | null>(null);
  const [quotedPriceStr, setQuotedPriceStr] = useState('');
  const [freightStr, setFreightStr] = useState('1500');
  const [paymentTerms, setPaymentTerms] = useState('50% advance · Balance within 15 days');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    loadMarketplaceData();
  }, [loadMarketplaceData, customerUser?.id]);

  const avatarInitials = useMemo(() => {
    const name = supplierProfile?.orgName || customerUser?.fullName || 'FPO';
    return (
      name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('') || 'FP'
    );
  }, [supplierProfile?.orgName, customerUser?.fullName]);

  const myUserId = customerUser?.id;
  const supplyInquiries = useMemo(
    () =>
      fpoQuotes.filter(
        (q) =>
          q.initiatedBy === 'manufacturer' &&
          !q.recipientId &&
          (!myUserId || q.fpoId === myUserId)
      ),
    [fpoQuotes, myUserId]
  );

  const filteredRecipients = useMemo(() => {
    if (tab === 'all') return incomingRequests;
    if (tab === 'new') return incomingRequests.filter((r) => r.status === 'NEW' || r.status === 'VIEWED');
    if (tab === 'quoted') return incomingRequests.filter((r) => r.status === 'QUOTED');
    if (tab === 'accepted') return incomingRequests.filter((r) => r.status === 'ACCEPTED' || r.status === 'ORDERED');
    return incomingRequests.filter((r) => r.status === 'DECLINED');
  }, [incomingRequests, tab]);

  const filteredInquiries = useMemo(() => {
    if (tab === 'all') return supplyInquiries;
    if (tab === 'new') return supplyInquiries.filter((q) => q.status === 'REQUESTED' || q.status === 'NEGOTIATING');
    if (tab === 'quoted') return supplyInquiries.filter((q) => q.status === 'QUOTED');
    if (tab === 'accepted') return supplyInquiries.filter((q) => q.status === 'ACCEPTED' || q.status === 'CONVERTED_TO_PO');
    return supplyInquiries.filter((q) => q.status === 'DECLINED');
  }, [supplyInquiries, tab]);

  const openRecipientModal = (rec: FpoRequestRecipient) => {
    setSelectedInquiry(null);
    setSelectedRecipient(rec);
    setQuotedPriceStr(String(rec.maxPricePerUnit));
    setFreightStr('1500');
    setPaymentTerms('50% advance · Balance within 15 days');
    setNote(
      `Ready to supply ${rec.requiredQuantity} ${rec.unit} ${rec.rawMaterial} (${rec.qualityGrade}) to ${rec.deliveryCityState || rec.deliveryAddress}.`
    );
    setModalError(null);
  };

  const openInquiryModal = (qt: FpoMarketplaceQuote) => {
    setSelectedRecipient(null);
    setSelectedInquiry(qt);
    setQuotedPriceStr(String(qt.quotedPricePerUnit || qt.targetPricePerUnit || 40));
    setFreightStr(String(qt.deliveryCharge || 1500));
    setPaymentTerms(qt.paymentTerms || '50% advance · Balance within 15 days');
    setNote(qt.notes || '');
    setModalError(null);
  };

  const closeModals = () => {
    setSelectedRecipient(null);
    setSelectedInquiry(null);
    setModalError(null);
  };

  const handleSubmitRecipientAction = async (action: 'QUOTE' | 'ACCEPT' | 'DECLINE' | 'DRAFT') => {
    if (!selectedRecipient) return;
    setModalError(null);
    const price = Math.round(Number(quotedPriceStr) || 0);
    if (action !== 'DECLINE' && price <= 0) {
      setModalError(t('supplier.incoming.errInvalidRate'));
      return;
    }

    setSubmitting(true);
    const res = await respondToIncomingRequestAction({
      recipientId: selectedRecipient.id,
      action,
      quotedPrice: price > 0 ? price : selectedRecipient.maxPricePerUnit,
      deliveryCharge: Math.max(0, Math.round(Number(freightStr) || 0)),
      paymentTerms,
      note,
    });
    setSubmitting(false);

    if (!res.ok) {
      setModalError(res.error ?? 'Failed to respond to request');
      return;
    }
    closeModals();
  };

  const handleSubmitInquiryAction = async (action: 'QUOTE' | 'ACCEPT' | 'DECLINE') => {
    if (!selectedInquiry) return;
    setModalError(null);
    const price = Math.round(Number(quotedPriceStr) || 0);
    if (action !== 'DECLINE' && price <= 0) {
      setModalError(t('supplier.incoming.errInvalidRate'));
      return;
    }

    setSubmitting(true);
    const res = await respondToListingQuoteAction({
      quoteId: selectedInquiry.id,
      action,
      quotedPrice: price > 0 ? price : selectedInquiry.targetPricePerUnit,
      deliveryCharge: Math.max(0, Math.round(Number(freightStr) || 0)),
      paymentTerms,
      note,
    });
    setSubmitting(false);

    if (!res.ok) {
      setModalError(res.error ?? 'Failed to respond to supply inquiry');
      return;
    }
    closeModals();
  };

  return (
    <BurgundyCanvas>
      <View style={styles.root}>
        <TopBar
          title={t('supplier.screens.incomingRequests')}
          showBack
          avatarText={avatarInitials}
        />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <FrostedBackdrop variant="elevated" intensity={30} />
            <View style={styles.heroTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroKicker}>{t('supplier.incoming.heroKicker')}</Text>
                <Text style={styles.heroTitle}>{t('supplier.incoming.heroTitle')}</Text>
              </View>
              <Button
                title={marketplaceLoading ? t('supplier.incoming.syncingBtn') : t('actions.refresh')}
                compact
                variant="secondary"
                onPress={() => loadMarketplaceData()}
              />
            </View>
            <Text style={styles.heroSub}>{t('supplier.incoming.heroSub')}</Text>
          </View>

          {marketplaceMigrationPending && (
            <View style={styles.warnBanner}>
              <Ionicons name="server-outline" size={18} color={Burgundy.goldLight} />
              <Text style={styles.warnBannerText}>
                Run <Text style={{ fontFamily: Fonts.sansBold }}>supabase/two_way_marketplace_migration.sql</Text> to receive real-time matched requests from manufacturers.
              </Text>
            </View>
          )}

          {marketplaceDataError && !marketplaceMigrationPending && (
            <View style={[styles.errBox, { marginTop: 12, justifyContent: 'space-between' }]}>
              <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
              <Text style={styles.errText}>
                Unable to load incoming requests: {marketplaceDataError}
              </Text>
              <Button
                title={t('actions.retry')}
                compact
                variant="secondary"
                onPress={() => loadMarketplaceData()}
              />
            </View>
          )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {(
            [
              [
                'all',
                t('supplier.incoming.tabAll', {
                  count: incomingRequests.length + supplyInquiries.length,
                }),
              ],
              ['new', t('supplier.incoming.tabNew')],
              ['quoted', t('supplier.incoming.tabQuoted')],
              ['accepted', t('supplier.incoming.tabAccepted')],
              ['declined', t('supplier.incoming.tabDeclined')],
            ] as const
          ).map(([key, lbl]) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                onPress={() => setTab(key)}
                style={[styles.tabPill, active && styles.tabPillActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{lbl}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!marketplaceDataError && filteredRecipients.length === 0 && filteredInquiries.length === 0 ? (
          <EmptyState
            icon="git-compare-outline"
            title={t('supplier.incoming.emptyTitle')}
            description={t('supplier.incoming.emptyDesc')}
          />
        ) : filteredRecipients.length === 0 && filteredInquiries.length === 0 ? null : (
          <>
            {filteredRecipients.length > 0 && (
              <>
                <SectionTitle
                  title={t('supplier.incoming.matchedHeading', {
                    count: filteredRecipients.length,
                  })}
                />
                {filteredRecipients.map((rec) => {
                  const tone =
                    rec.status === 'ACCEPTED' || rec.status === 'ORDERED'
                      ? 'green'
                      : rec.status === 'DECLINED'
                      ? 'red'
                      : rec.status === 'QUOTED'
                      ? 'blue'
                      : 'amber';
                  return (
                    <View key={rec.id} style={styles.card}>
                      <FrostedBackdrop />
                      <View style={styles.cardTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.buyerName}>{rec.manufacturerName}</Text>
                          <Text style={styles.reqTitle}>
                            {rec.rawMaterial} · {rec.qualityGrade}
                          </Text>
                        </View>
                        <View style={styles.badgesCol}>
                          <StatusBadge label={translateStatus(rec.status)} tone={tone} />
                          <Text style={styles.matchScore}>
                            {t('supplier.incoming.matchLabel', { score: rec.matchScore })}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.metricsRow}>
                        <View style={styles.metricCell}>
                          <Text style={styles.mLbl}>{t('supplier.incoming.qtyNeededKicker')}</Text>
                          <Text style={styles.mVal}>
                            {formatWeight(rec.requiredQuantity, rec.unit)}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text style={styles.mLbl}>{t('supplier.incoming.maxBudgetKicker')}</Text>
                          <Text style={styles.mVal}>
                            {formatINR(rec.maxPricePerUnit)}/{rec.unit}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text style={styles.mLbl}>{t('supplier.incoming.deliverByKicker')}</Text>
                          <Text style={styles.mVal}>{rec.requiredDeliveryDate}</Text>
                        </View>
                      </View>

                      <Text style={styles.addrText} numberOfLines={2}>
                        {t('supplier.incoming.deliverTo', { addr: rec.deliveryAddress })}
                      </Text>
                      {rec.eligibilitySummary ? (
                        <Text style={styles.summaryText}>{rec.eligibilitySummary}</Text>
                      ) : null}

                      <View style={styles.actionsRow}>
                        <View style={{ flex: 1 }}>
                          <Button
                            title={
                              rec.status === 'QUOTED'
                                ? t('supplier.incoming.updateQuoteBtn')
                                : t('supplier.incoming.submitQuoteBtn')
                            }
                            compact
                            disabled={rec.status === 'ORDERED'}
                            onPress={() => openRecipientModal(rec)}
                          />
                        </View>
                        {rec.status !== 'DECLINED' && rec.status !== 'ORDERED' && (
                          <Button
                            title={t('supplier.incoming.acceptAtBudgetBtn')}
                            compact
                            variant="secondary"
                            onPress={() =>
                              respondToIncomingRequestAction({
                                recipientId: rec.id,
                                action: 'ACCEPT',
                                quotedPrice: rec.maxPricePerUnit,
                                deliveryCharge: 0,
                                paymentTerms: '50% advance · Balance within 15 days',
                                note: `Accepted at manufacturer budget ₹${rec.maxPricePerUnit}/${rec.unit}.`,
                              })
                            }
                          />
                        )}
                      </View>
                    </View>
                  );
                })}
              </>
            )}

            {filteredInquiries.length > 0 && (
              <>
                <SectionTitle
                  title={t('supplier.incoming.directHeading', {
                    count: filteredInquiries.length,
                  })}
                />
                {filteredInquiries.map((qt) => {
                  const tone =
                    qt.status === 'ACCEPTED' || qt.status === 'CONVERTED_TO_PO'
                      ? 'green'
                      : qt.status === 'DECLINED'
                      ? 'red'
                      : qt.status === 'QUOTED' || qt.status === 'NEGOTIATING'
                      ? 'blue'
                      : 'amber';
                  return (
                    <View key={qt.id} style={styles.card}>
                      <FrostedBackdrop />
                      <View style={styles.cardTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.buyerName}>{qt.manufacturerName}</Text>
                          <Text style={styles.reqTitle}>
                            {qt.rawMaterial} · {qt.qualityGrade}
                          </Text>
                        </View>
                        <StatusBadge label={translateStatus(qt.status)} tone={tone} />
                      </View>
                      <View style={styles.metricsRow}>
                        <View style={styles.metricCell}>
                          <Text style={styles.mLbl}>{t('supplier.incoming.requestedKicker')}</Text>
                          <Text style={styles.mVal}>{formatWeight(qt.quantity, qt.unit)}</Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text style={styles.mLbl}>
                            {t('supplier.incoming.buyerTargetKicker')}
                          </Text>
                          <Text style={styles.mVal}>
                            {qt.targetPricePerUnit
                              ? `${formatINR(qt.targetPricePerUnit)}/${qt.unit}`
                              : t('supplier.incoming.negotiable')}
                          </Text>
                        </View>
                        <View style={styles.metricCell}>
                          <Text style={styles.mLbl}>{t('supplier.incoming.deliverByKicker')}</Text>
                          <Text style={styles.mVal}>{qt.deliveryBy}</Text>
                        </View>
                      </View>
                      {qt.notes ? <Text style={styles.summaryText}>{qt.notes}</Text> : null}
                      <View style={styles.actionsRow}>
                        <View style={{ flex: 1 }}>
                          <Button
                            title={t('supplier.incoming.respondQuoteBtn')}
                            compact
                            disabled={qt.status === 'CONVERTED_TO_PO'}
                            onPress={() => openInquiryModal(qt)}
                          />
                        </View>
                        {qt.status !== 'DECLINED' && qt.status !== 'CONVERTED_TO_PO' && (
                          <Button
                            title={t('supplier.incoming.declineBtn')}
                            compact
                            variant="secondary"
                            onPress={() =>
                              respondToListingQuoteAction({
                                quoteId: qt.id,
                                action: 'DECLINE',
                                note: 'Declined by supplier FPO.',
                              })
                            }
                          />
                        )}
                      </View>
                    </View>
                  );
                })}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Quote / Accept / Decline Modal */}
      <Modal
        visible={Boolean(selectedRecipient || selectedInquiry)}
        transparent
        animationType="slide"
        onRequestClose={closeModals}
      >
        <Pressable style={styles.backdrop} onPress={closeModals}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalKicker}>{t('supplier.incoming.modalKicker')}</Text>
                <Text style={styles.modalTitle}>
                  {selectedRecipient?.manufacturerName || selectedInquiry?.manufacturerName}
                </Text>
                <Text style={styles.modalSub}>
                  {selectedRecipient
                    ? `${selectedRecipient.rawMaterial} · ${selectedRecipient.requiredQuantity} ${selectedRecipient.unit} · ₹${selectedRecipient.maxPricePerUnit}/${selectedRecipient.unit}`
                    : selectedInquiry
                    ? `${selectedInquiry.rawMaterial} · ${selectedInquiry.quantity} ${selectedInquiry.unit}`
                    : ''}
                </Text>
              </View>
              <Pressable onPress={closeModals} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={Burgundy.cream} />
              </Pressable>
            </View>

            {modalError ? (
              <View style={styles.errBox}>
                <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
                <Text style={styles.errText}>{modalError}</Text>
              </View>
            ) : null}

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>
                  {t('supplier.incoming.quoteRateLabel', {
                    unit: selectedRecipient?.unit || selectedInquiry?.unit || 'kg',
                  })}
                </Text>
                <TextInput
                  value={quotedPriceStr}
                  onChangeText={(v) => setQuotedPriceStr(v.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>{t('supplier.incoming.freightLabel')}</Text>
                <TextInput
                  value={freightStr}
                  onChangeText={(v) => setFreightStr(v.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
            </View>

            <View style={{ gap: 4 }}>
              <Text style={styles.fieldLabel}>{t('supplier.incoming.paymentTermsLabel')}</Text>
              <TextInput
                value={paymentTerms}
                onChangeText={setPaymentTerms}
                placeholder={t('supplier.incoming.paymentTermsLabel')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>

            <View style={{ gap: 4 }}>
              <Text style={styles.fieldLabel}>{t('supplier.incoming.noteLabel')}</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={t('supplier.incoming.notePlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                multiline
                style={[styles.input, { height: 74, textAlignVertical: 'top', paddingTop: 10 }]}
              />
            </View>

            <View style={styles.modalActionsRow}>
              <View style={{ flex: 1 }}>
                <Button
                  title={t('supplier.incoming.declineBtn')}
                  compact
                  variant="secondary"
                  disabled={submitting}
                  onPress={() =>
                    selectedRecipient
                      ? handleSubmitRecipientAction('DECLINE')
                      : handleSubmitInquiryAction('DECLINE')
                  }
                />
              </View>
              {selectedRecipient && (
                <View style={{ flex: 1 }}>
                  <Button
                    title={t('supplier.incoming.saveDraftBtn')}
                    compact
                    variant="secondary"
                    disabled={submitting}
                    onPress={() => handleSubmitRecipientAction('DRAFT')}
                  />
                </View>
              )}
              <View style={{ flex: 1.4 }}>
                <Button
                  title={
                    submitting
                      ? t('supplier.incoming.sendingBtn')
                      : t('supplier.incoming.submitBtn')
                  }
                  compact
                  loading={submitting}
                  disabled={submitting}
                  onPress={() =>
                    selectedRecipient
                      ? handleSubmitRecipientAction('QUOTE')
                      : handleSubmitInquiryAction('QUOTE')
                  }
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
        </Modal>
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
    paddingBottom: 36,
  },
  heroCard: {
    marginTop: 14,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    ...WebGlassStyle.elevated(24),
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  warnBanner: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
  },
  warnBannerText: { flex: 1, fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight, lineHeight: 16 },
  tabsRow: { gap: 8, paddingVertical: 12 },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.input(12),
  },
  tabPillActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  tabText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.creamSoft },
  tabTextActive: { color: Burgundy.cream },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 10,
    ...WebGlassStyle.card(20),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  buyerName: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  reqTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 1 },
  badgesCol: { alignItems: 'flex-end', gap: 4 },
  matchScore: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, fontVariant: ['tabular-nums'] },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
  },
  metricCell: { flex: 1, gap: 2 },
  mLbl: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted, letterSpacing: 0.5 },
  mVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  addrText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamSoft },
  summaryText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, lineHeight: 16 },
  actionsRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(18,4,3,0.72)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderTopWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    maxHeight: '88%',
    ...WebGlassStyle.elevated(28),
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  modalKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.8, color: Burgundy.goldLight },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream, marginTop: 2 },
  modalSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255,180,172,0.30)',
    borderRadius: Radii.md,
    padding: 10,
  },
  errText: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.redText },
  row2: { flexDirection: 'row', gap: 10 },
  fieldLabel: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamSoft, marginBottom: 4 },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 11,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  modalActionsRow: { flexDirection: 'row', gap: 8, paddingTop: 4 },
});
