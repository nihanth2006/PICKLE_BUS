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
import { useTranslation } from '@/lib/i18n';

export default function InvoiceOcrScreen() {
  const { t } = useTranslation();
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
        <TopBar title={t('manufacturer.screens.invoiceOcr')} showBack avatarText="SL" />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.notice}>
            <FrostedBackdrop />
            <Ionicons name="scan-outline" size={17} color={Burgundy.goldLight} />
            <Text style={styles.noticeText}>{t('manufacturer.tools.invoiceOcrSub')}</Text>
          </View>

          <View style={styles.dupAlert}>
            <FrostedBackdrop />
            <Ionicons name="warning-outline" size={17} color={Burgundy.redText} />
            <Text style={styles.dupText}>
              {t('manufacturer.tools.duplicateWarning')} · PO-2026-0084 · GreenHarvest FPO
            </Text>
          </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>{t('manufacturer.tools.invoiceOcrTitle')}</Text>
            <StatusBadge
              label={confirmed ? 'APPROVED' : 'REVIEW DUE'}
              tone={confirmed ? 'green' : 'amber'}
            />
          </View>

          <Text style={styles.label}>Invoice #</Text>
          <TextInput
            value={invoiceNo}
            onChangeText={setInvoiceNo}
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.input}
          />

          <Text style={styles.label}>{t('manufacturer.notebookOcr.customerName')}</Text>
          <TextInput
            value={supplier}
            onChangeText={setSupplier}
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.input}
          />

          <Text style={styles.label}>{t('manufacturer.profile.gstin')}</Text>
          <TextInput
            value={gstin}
            onChangeText={setGstin}
            placeholderTextColor={Burgundy.creamMuted}
            style={[styles.input, styles.lowConfInput]}
          />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('manufacturer.notebookOcr.quantity')} (kg)</Text>
              <TextInput
                value={qtyKg}
                onChangeText={setQtyKg}
                keyboardType="numeric"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('manufacturer.notebookOcr.totalAmount')}</Text>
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
          title={confirmed ? t('statuses.COMPLETED') : t('actions.confirm')}
          fullWidth
          disabled={confirmed}
          onPress={() => {
            setConfirmed(true);
            showToast(`${invoiceNo} · ${t('statuses.COMPLETED')}`);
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
