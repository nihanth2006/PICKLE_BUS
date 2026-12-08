import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function InvoiceOcrScreen() {
  const showToast = useAppStore((s) => s.showToast);

  const [invoiceNo, setInvoiceNo] = useState('INV-GH-2026-0092');
  const [supplier, setSupplier] = useState('GreenHarvest FPO');
  const [gstin, setGstin] = useState('37AABCG2190M1Z4');
  const [qtyKg, setQtyKg] = useState('1200');
  const [amount, setAmount] = useState('54400');
  const [confirmed, setConfirmed] = useState(false);

  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title="Supplier Invoice OCR" showBack avatarText="SL" />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.notice}>
            <FrostedBackdrop />
            <Ionicons name="scan-outline" size={17} color={Burgundy.goldLight} />
            <Text style={styles.noticeText}>
              Simulated OCR extraction demo. Low-confidence fields are highlighted for manual accounting confirmation.
            </Text>
          </View>

          <View style={styles.dupAlert}>
            <FrostedBackdrop />
            <Ionicons name="warning-outline" size={17} color={Burgundy.redText} />
            <Text style={styles.dupText}>
              Possible match check: PO-2026-0084 already linked to GreenHarvest FPO. Verify invoice number before posting.
            </Text>
          </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Extracted invoice fields</Text>
            <StatusBadge
              label={confirmed ? 'POSTED TO LEDGER' : 'REVIEW REQUIRED'}
              tone={confirmed ? 'green' : 'amber'}
            />
          </View>

          <Text style={styles.label}>Invoice number (98% confidence)</Text>
          <TextInput
            value={invoiceNo}
            onChangeText={setInvoiceNo}
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.input}
          />

          <Text style={styles.label}>Supplier name (96% confidence)</Text>
          <TextInput
            value={supplier}
            onChangeText={setSupplier}
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.input}
          />

          <Text style={styles.label}>Supplier GSTIN (74% low confidence — verify)</Text>
          <TextInput
            value={gstin}
            onChangeText={setGstin}
            placeholderTextColor={Burgundy.creamMuted}
            style={[styles.input, styles.lowConfInput]}
          />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Raw Mango qty (kg)</Text>
              <TextInput
                value={qtyKg}
                onChangeText={setQtyKg}
                keyboardType="numeric"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Total amount (₹)</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>
          </View>
        </View>

        <Button
          title={confirmed ? 'Confirmed & recorded' : 'Verify & post to payable ledger'}
          fullWidth
          disabled={confirmed}
          onPress={() => {
            setConfirmed(true);
            showToast(`Invoice ${invoiceNo} verified and saved (demo)`);
          }}
        />
      </ScrollView>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  notice: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
    ...WebGlassStyle.card(Radii.md),
  },
  noticeText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight, flex: 1, lineHeight: 16 },
  dupAlert: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 10,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
    ...WebGlassStyle.card(Radii.md),
  },
  dupText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.redText, flex: 1, lineHeight: 16 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.card(Radii.lg),
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft, marginTop: 4 },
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
    ...WebGlassStyle.input(Radii.md),
  },
  lowConfInput: {
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.goldSoft,
  },
  row: { flexDirection: 'row', gap: 10 },
});
