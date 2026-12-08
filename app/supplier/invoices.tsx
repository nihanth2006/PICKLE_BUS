import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { translateStatus, useTranslation } from '@/lib/i18n';

export default function SupplierInvoicesScreen() {
  const { t } = useTranslation();
  const invoices = useAppStore((s) => s.invoices);
  const createInvoice = useAppStore((s) => s.createInvoice);
  const markInvoicePaid = useAppStore((s) => s.markInvoicePaid);
  const showToast = useAppStore((s) => s.showToast);

  const [tab, setTab] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [buyerName, setBuyerName] = useState('Sri Lakshmi Foods');
  const [poId, setPoId] = useState('PO-2026-0084');
  const [amountStr, setAmountStr] = useState('54400');

  const outstanding = invoices
    .filter((i) => i.status !== 'Paid')
    .reduce((sum, i) => sum + i.amount, 0);
  const paidTotal = invoices
    .filter((i) => i.status === 'Paid')
    .reduce((sum, i) => sum + i.amount, 0);

  const filtered = useMemo(() => {
    if (tab === 'All') return invoices;
    return invoices.filter((i) => i.status === tab);
  }, [invoices, tab]);

  const handleCreate = () => {
    const amt = Number(amountStr) || 0;
    if (!buyerName.trim() || !poId.trim() || amt <= 0) {
      showToast(t('supplier.invoices.errInvalid'));
      return;
    }
    createInvoice(buyerName.trim(), poId.trim(), amt);
    setModalOpen(false);
  };

  return (
    <BurgundyCanvas>
      <View style={styles.root}>
        <TopBar title={t('supplier.screens.invoices')} showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <FrostedBackdrop variant="elevated" intensity={30} />
            <Text style={styles.kicker}>{t('supplier.invoices.heroKicker')}</Text>
            <Text style={styles.heroVal}>{formatINR(outstanding)}</Text>
            <Text style={styles.heroSub}>
              {t('supplier.invoices.settledMonth', { amount: formatINR(paidTotal) })}
            </Text>
          </View>

          <Button
            title={t('supplier.invoices.generateBtn')}
            fullWidth
            leftIcon={<Ionicons name="add-circle-outline" size={18} color={Burgundy.creamBtnText} />}
            onPress={() => setModalOpen(true)}
            style={{ marginVertical: 14 }}
          />

        <TabBar
          activeKey={tab}
          onSelect={setTab}
          tabs={[
            { key: 'All', label: t('supplier.invoices.tabAll'), badge: invoices.length },
            {
              key: 'Pending',
              label: t('supplier.invoices.tabPending'),
              badge: invoices.filter((i) => i.status === 'Pending').length,
            },
            {
              key: 'Overdue',
              label: t('supplier.invoices.tabOverdue'),
              badge: invoices.filter((i) => i.status === 'Overdue').length,
            },
            {
              key: 'Paid',
              label: t('supplier.invoices.tabPaid'),
              badge: invoices.filter((i) => i.status === 'Paid').length,
            },
          ]}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title={t('supplier.invoices.emptyTitle')}
            description={t('supplier.invoices.emptyDesc')}
          />
        ) : (
          filtered.map((inv) => {
            const tone =
              inv.status === 'Paid' ? 'green' : inv.status === 'Overdue' ? 'red' : 'amber';
            return (
              <View key={inv.id} style={styles.card}>
                <FrostedBackdrop />
                <View style={styles.topRow}>
                  <Text style={styles.invId}>{inv.id}</Text>
                  <StatusBadge label={translateStatus(inv.status)} tone={tone} />
                </View>
                <Text style={styles.buyer}>{inv.buyerName}</Text>
                <Text style={styles.meta}>
                  {t('supplier.invoices.poMetaLine', {
                    po: inv.poId,
                    date: inv.issuedDate,
                    gstin: inv.gstin,
                  })}
                </Text>
                <View style={styles.bottomRow}>
                  <View>
                    <Text style={styles.amount}>{formatINR(inv.amount)}</Text>
                    <Text style={[styles.due, inv.status === 'Overdue' && { color: Burgundy.redText }]}>
                      {inv.dueLabel}
                    </Text>
                  </View>
                  {inv.status !== 'Paid' && (
                    <Button
                      title={t('supplier.invoices.markPaidBtn')}
                      compact
                      variant="secondary"
                      onPress={() => markInvoicePaid(inv.id)}
                    />
                  )}
                </View>
              </View>
            );
          })
        )}
        </ScrollView>

        <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
          <Pressable style={styles.backdrop} onPress={() => setModalOpen(false)}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <FrostedBackdrop variant="elevated" intensity={38} />
              <Text style={styles.modalTitle}>{t('supplier.invoices.modalTitle')}</Text>
              <TextInput
                value={buyerName}
                onChangeText={setBuyerName}
                placeholder={t('supplier.invoices.buyerPlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
              <TextInput
                value={poId}
                onChangeText={setPoId}
                placeholder={t('supplier.invoices.poPlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
              <TextInput
                value={amountStr}
                onChangeText={setAmountStr}
                keyboardType="numeric"
                placeholder={t('supplier.invoices.amountPlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
              <Button title={t('supplier.invoices.issueBtn')} fullWidth onPress={handleCreate} />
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
    paddingBottom: 32,
  },
  heroCard: {
    marginTop: 14,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
    ...WebGlassStyle.elevated(24),
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroVal: { fontFamily: Fonts.serif, fontSize: 32, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 5,
    ...WebGlassStyle.card(20),
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  invId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  buyer: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  bottomRow: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  amount: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.goldLight },
  due: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamMuted },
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
    ...WebGlassStyle.elevated(28),
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
});
