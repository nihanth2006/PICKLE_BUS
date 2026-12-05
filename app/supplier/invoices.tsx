import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

export default function SupplierInvoicesScreen() {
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
      showToast('Enter buyer, PO reference, and valid amount');
      return;
    }
    createInvoice(buyerName.trim(), poId.trim(), amt);
    setModalOpen(false);
  };

  return (
    <View style={styles.root}>
      <TopBar title="Invoices" showBack avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <Text style={styles.kicker}>OUTSTANDING RECEIVABLES</Text>
          <Text style={styles.heroVal}>{formatINR(outstanding)}</Text>
          <Text style={styles.heroSub}>
            Settled this month: {formatINR(paidTotal)} · GST compliant billing
          </Text>
        </View>

        <Button
          title="Generate new GST invoice"
          fullWidth
          leftIcon={<Ionicons name="add-circle-outline" size={18} color={Colors.white} />}
          onPress={() => setModalOpen(true)}
          style={{ marginVertical: 14 }}
        />

        <TabBar
          activeKey={tab}
          onSelect={setTab}
          tabs={[
            { key: 'All', label: 'All', badge: invoices.length },
            { key: 'Pending', label: 'Pending', badge: invoices.filter((i) => i.status === 'Pending').length },
            { key: 'Overdue', label: 'Overdue', badge: invoices.filter((i) => i.status === 'Overdue').length },
            { key: 'Paid', label: 'Paid', badge: invoices.filter((i) => i.status === 'Paid').length },
          ]}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title="No invoices found"
            description="Invoices generated for purchase orders will appear here."
          />
        ) : (
          filtered.map((inv) => {
            const tone =
              inv.status === 'Paid' ? 'green' : inv.status === 'Overdue' ? 'red' : 'amber';
            return (
              <View key={inv.id} style={styles.card}>
                <View style={styles.topRow}>
                  <Text style={styles.invId}>{inv.id}</Text>
                  <StatusBadge label={inv.status} tone={tone} />
                </View>
                <Text style={styles.buyer}>{inv.buyerName}</Text>
                <Text style={styles.meta}>
                  PO: {inv.poId} · Issued {inv.issuedDate} · GSTIN {inv.gstin}
                </Text>
                <View style={styles.bottomRow}>
                  <View>
                    <Text style={styles.amount}>{formatINR(inv.amount)}</Text>
                    <Text style={[styles.due, inv.status === 'Overdue' && { color: Colors.chiliRed }]}>
                      {inv.dueLabel}
                    </Text>
                  </View>
                  {inv.status !== 'Paid' && (
                    <Button
                      title="Mark paid"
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
            <Text style={styles.modalTitle}>Create GST invoice</Text>
            <TextInput
              value={buyerName}
              onChangeText={setBuyerName}
              placeholder="Manufacturer / Buyer name"
              style={styles.input}
            />
            <TextInput
              value={poId}
              onChangeText={setPoId}
              placeholder="Purchase Order ID"
              style={styles.input}
            />
            <TextInput
              value={amountStr}
              onChangeText={setAmountStr}
              keyboardType="numeric"
              placeholder="Invoice amount (₹)"
              style={styles.input}
            />
            <Button title="Issue invoice" fullWidth onPress={handleCreate} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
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
  kicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  heroVal: { fontFamily: Fonts.serif, fontSize: 32, color: Colors.white },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 5,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  invId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  buyer: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  bottomRow: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.line,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  amount: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.darkGreen },
  due: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.muted },
  backdrop: { flex: 1, backgroundColor: 'rgba(23,62,41,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Colors.ink },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
});
