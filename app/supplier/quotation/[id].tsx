import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function SupplierQuotationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const quotations = useAppStore((s) => s.quotations);
  const submitQuotationOffer = useAppStore((s) => s.submitQuotationOffer);
  const declineQuotation = useAppStore((s) => s.declineQuotation);
  const setActiveConversation = useAppStore((s) => s.setActiveConversation);
  const showToast = useAppStore((s) => s.showToast);

  const quote = quotations.find((q) => q.id === id);

  const [priceStr, setPriceStr] = useState(
    quote?.offeredPricePerKg ? String(quote.offeredPricePerKg) : '42'
  );
  const [freightStr, setFreightStr] = useState(
    quote?.deliveryCharge !== undefined ? String(quote.deliveryCharge) : '3500'
  );
  const [terms, setTerms] = useState(
    quote?.paymentTerms ?? '50% advance · Balance within 15 days'
  );
  const [declineModal, setDeclineModal] = useState(false);

  useEffect(() => {
    if (quote) {
      if (quote.offeredPricePerKg) setPriceStr(String(quote.offeredPricePerKg));
      if (quote.deliveryCharge !== undefined) setFreightStr(String(quote.deliveryCharge));
      if (quote.paymentTerms) setTerms(quote.paymentTerms);
    }
  }, [quote?.id]);

  if (!quote) {
    return (
      <BurgundyCanvas>
        <View style={styles.root}>
          <TopBar title="Quotation Request" showBack avatarText="GS" />
          <EmptyState
            icon="document-text-outline"
            title="Quotation not found"
            description="Unable to locate this quotation request."
            actionLabel="Back to quotations"
            onAction={() => router.back()}
          />
        </View>
      </BurgundyCanvas>
    );
  }

  const unitPrice = Math.max(0, Number(priceStr) || 0);
  const freight = Math.max(0, Number(freightStr) || 0);
  const totalOffer = quote.quantityKg * unitPrice + freight;

  const tone =
    quote.status === 'ACCEPTED'
      ? 'green'
      : quote.status === 'NEW'
      ? 'amber'
      : quote.status === 'DECLINED'
      ? 'red'
      : 'blue';

  const handleSubmit = (isDraft: boolean) => {
    if (unitPrice <= 0) {
      showToast('Enter a valid unit price per kg');
      return;
    }
    submitQuotationOffer(quote.id, unitPrice, freight, terms, isDraft);
    router.back();
  };

  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title={quote.id} showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <FrostedBackdrop variant="elevated" intensity={28} />
            <View style={styles.heroTop}>
              <Text style={styles.quoteId}>{quote.id}</Text>
              <StatusBadge label={quote.status} tone={tone} />
            </View>
            <Text style={styles.buyer}>{quote.manufacturerName}</Text>
            <Text style={styles.loc}>{quote.location}</Text>
            <View style={styles.deadlinePill}>
              <Ionicons name="time-outline" size={13} color={Burgundy.creamBtnText} />
              <Text style={styles.deadlineText}>
                Respond by {quote.deadline} ({quote.timeRemaining})
              </Text>
            </View>
          </View>

        <View style={styles.card}>
          <FrostedBackdrop intensity={22} />
          <Text style={styles.cardTitle}>Requirement specifications</Text>
          {[
            ['Ingredient', quote.ingredientName],
            ['Variety / Grade', quote.grade],
            ['Quantity requested', formatWeight(quote.quantityKg)],
            ['Target delivery date', quote.deliveryBy],
            ['Packaging', quote.packaging],
          ].map(([k, v], idx, arr) => (
            <View key={k} style={[styles.specRow, idx === arr.length - 1 && styles.specRowLast]}>
              <Text style={styles.specKey}>{k}</Text>
              <Text style={styles.specVal}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <FrostedBackdrop intensity={22} />
          <Text style={styles.cardTitle}>Quality requirements</Text>
          {quote.qualityRequirements.map((req) => (
            <View key={req} style={styles.reqRow}>
              <Ionicons name="checkmark-circle" size={16} color={Burgundy.mintText} />
              <Text style={styles.reqText}>{req}</Text>
            </View>
          ))}
          <Text style={styles.noteBox}>Buyer note: {quote.manufacturerNote}</Text>
        </View>

        {quote.status !== 'DECLINED' && (
          <View style={styles.card}>
            <FrostedBackdrop intensity={22} />
            <Text style={styles.cardTitle}>Your quotation offer</Text>
            <View style={styles.formRow}>
              <View style={styles.formCol}>
                <Text style={styles.inputLabel}>Unit price (₹/kg)</Text>
                <TextInput
                  value={priceStr}
                  onChangeText={setPriceStr}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
              <View style={styles.formCol}>
                <Text style={styles.inputLabel}>Freight / crates (₹)</Text>
                <TextInput
                  value={freightStr}
                  onChangeText={setFreightStr}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.inputLabel}>Payment terms</Text>
            <TextInput
              value={terms}
              onChangeText={setTerms}
              placeholder="Payment terms"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <View style={styles.totalBanner}>
              <FrostedBackdrop variant="elevated" intensity={24} />
              <Text style={styles.totalLbl}>Estimated total quotation value</Text>
              <Text style={styles.totalVal}>{formatINR(totalOffer)}</Text>
            </View>

            <View style={styles.btnStack}>
              <Button
                title="Submit quotation offer"
                fullWidth
                onPress={() => handleSubmit(false)}
              />
              <View style={styles.btnRow}>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Save draft"
                    variant="secondary"
                    compact
                    onPress={() => handleSubmit(true)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Ask in chat"
                    variant="secondary"
                    compact
                    onPress={() => {
                      setActiveConversation('conv-1');
                      router.push('/shared/chat');
                    }}
                  />
                </View>
              </View>
              <Button
                title="Decline request"
                variant="ghost"
                compact
                onPress={() => setDeclineModal(true)}
              />
            </View>
          </View>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={declineModal}
        title="Decline quotation request?"
        message={`Let ${quote.manufacturerName} know you cannot fulfill ${quote.id} at this time.`}
        confirmLabel="Decline"
        danger
        onConfirm={() => {
          declineQuotation(quote.id);
          setDeclineModal(false);
          router.back();
        }}
        onCancel={() => setDeclineModal(false)}
      />
      </KeyboardAvoidingView>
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
    paddingBottom: 32,
  },
  heroCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(24),
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quoteId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  buyer: { fontFamily: Fonts.serif, fontSize: 23, color: Burgundy.cream, marginTop: 4 },
  loc: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  deadlinePill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: Burgundy.gold,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  deadlineText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamBtnText },
  card: {
    marginTop: 14,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 10,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  specRowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  specKey: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  specVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reqText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, flex: 1 },
  noteBox: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    borderRadius: Radii.sm,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamSoft,
    lineHeight: 18,
    overflow: 'hidden',
  },
  formRow: { flexDirection: 'row', gap: 10 },
  formCol: { flex: 1, gap: 5 },
  inputLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  totalBanner: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(20),
  },
  totalLbl: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  totalVal: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  btnStack: { gap: 10, marginTop: 4 },
  btnRow: { flexDirection: 'row', gap: 10 },
});
