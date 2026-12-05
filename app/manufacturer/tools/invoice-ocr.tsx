import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TopBar title="Supplier Invoice OCR" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.notice}>
          <Ionicons name="scan-outline" size={17} color={Colors.turmericText} />
          <Text style={styles.noticeText}>
            Simulated OCR extraction demo. Low-confidence fields are highlighted for manual accounting confirmation.
          </Text>
        </View>

        <View style={styles.dupAlert}>
          <Ionicons name="warning-outline" size={17} color={Colors.chiliRedDark} />
          <Text style={styles.dupText}>
            Possible match check: PO-2026-0084 already linked to GreenHarvest FPO. Verify invoice number before posting.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Extracted invoice fields</Text>
            <StatusBadge
              label={confirmed ? 'POSTED TO LEDGER' : 'REVIEW REQUIRED'}
              tone={confirmed ? 'green' : 'amber'}
            />
          </View>

          <Text style={styles.label}>Invoice number (98% confidence)</Text>
          <TextInput value={invoiceNo} onChangeText={setInvoiceNo} style={styles.input} />

          <Text style={styles.label}>Supplier name (96% confidence)</Text>
          <TextInput value={supplier} onChangeText={setSupplier} style={styles.input} />

          <Text style={styles.label}>Supplier GSTIN (74% low confidence — verify)</Text>
          <TextInput
            value={gstin}
            onChangeText={setGstin}
            style={[styles.input, styles.lowConfInput]}
          />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Raw Mango qty (kg)</Text>
              <TextInput
                value={qtyKg}
                onChangeText={setQtyKg}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Total amount (₹)</Text>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="numeric"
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
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  notice: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Colors.turmericBanner,
    borderWidth: 1,
    borderColor: '#EAD5A1',
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
  },
  noticeText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.turmericText, flex: 1, lineHeight: 16 },
  dupAlert: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Colors.chiliRedSoft,
    borderWidth: 1,
    borderColor: '#F2C1BA',
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
  },
  dupText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.chiliRedDark, flex: 1, lineHeight: 16 },
  card: {
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted, marginTop: 4 },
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
  lowConfInput: {
    borderColor: Colors.turmericYellow,
    backgroundColor: Colors.turmericBanner,
  },
  row: { flexDirection: 'row', gap: 10 },
});
