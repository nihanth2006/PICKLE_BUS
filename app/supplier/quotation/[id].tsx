import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TopBar title={quote.id} showBack avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <Text style={styles.quoteId}>{quote.id}</Text>
            <StatusBadge label={quote.status} tone={tone} />
          </View>
          <Text style={styles.buyer}>{quote.manufacturerName}</Text>
          <Text style={styles.loc}>{quote.location}</Text>
          <View style={styles.deadlinePill}>
            <Ionicons name="time-outline" size={13} color={Colors.darkGreen} />
            <Text style={styles.deadlineText}>
              Respond by {quote.deadline} ({quote.timeRemaining})
            </Text>
          </View>
        </View>

        <View style={styles.card}>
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
          <Text style={styles.cardTitle}>Quality requirements</Text>
          {quote.qualityRequirements.map((req) => (
            <View key={req} style={styles.reqRow}>
              <Ionicons name="checkmark-circle" size={16} color={Colors.primaryGreen} />
              <Text style={styles.reqText}>{req}</Text>
            </View>
          ))}
          <Text style={styles.noteBox}>Buyer note: {quote.manufacturerNote}</Text>
        </View>

        {quote.status !== 'DECLINED' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Your quotation offer</Text>
            <View style={styles.formRow}>
              <View style={styles.formCol}>
                <Text style={styles.inputLabel}>Unit price (₹/kg)</Text>
                <TextInput
                  value={priceStr}
                  onChangeText={setPriceStr}
                  keyboardType="numeric"
                  style={styles.input}
                />
              </View>
              <View style={styles.formCol}>
                <Text style={styles.inputLabel}>Freight / crates (₹)</Text>
                <TextInput
                  value={freightStr}
                  onChangeText={setFreightStr}
                  keyboardType="numeric"
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.inputLabel}>Payment terms</Text>
            <TextInput value={terms} onChangeText={setTerms} style={styles.input} />

            <View style={styles.totalBanner}>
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
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  heroCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quoteId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.goldLight },
  buyer: { fontFamily: Fonts.serif, fontSize: 23, color: Colors.white, marginTop: 4 },
  loc: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  deadlinePill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: Colors.turmericYellow,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  deadlineText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.darkGreen },
  card: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 10,
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  specRowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  specKey: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  specVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.ink },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reqText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.ink, flex: 1 },
  noteBox: {
    backgroundColor: Colors.creamWarm,
    padding: 10,
    borderRadius: Radii.sm,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
    lineHeight: 18,
  },
  formRow: { flexDirection: 'row', gap: 10 },
  formCol: { flex: 1, gap: 5 },
  inputLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 13,
    color: Colors.ink,
  },
  totalBanner: {
    backgroundColor: Colors.paleGreen,
    borderRadius: Radii.md,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLbl: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  totalVal: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.darkGreen },
  btnStack: { gap: 10, marginTop: 4 },
  btnRow: { flexDirection: 'row', gap: 10 },
});
