import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function ManufacturerPurchaseOrdersScreen() {
  const orders = useAppStore((s) => s.supplierOrders);
  const createManufacturerPO = useAppStore((s) => s.createManufacturerPO);
  const showToast = useAppStore((s) => s.showToast);

  const [modalOpen, setModalOpen] = useState(false);
  const [supplierName, setSupplierName] = useState('GreenHarvest FPO');
  const [ingredientName, setIngredientName] = useState('Raw Mango');
  const [qtyStr, setQtyStr] = useState('1000');
  const [priceStr, setPriceStr] = useState('42');

  const handleCreate = () => {
    const qty = Number(qtyStr) || 0;
    const price = Number(priceStr) || 0;
    if (!supplierName.trim() || !ingredientName.trim() || qty <= 0 || price <= 0) {
      showToast('Enter valid supplier, ingredient, quantity, and price');
      return;
    }
    createManufacturerPO(supplierName.trim(), ingredientName.trim(), qty, price);
    setModalOpen(false);
  };

  return (
    <View style={styles.root}>
      <TopBar title="Purchase Orders" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headRow}>
          <View>
            <Text style={styles.title}>Outgoing POs</Text>
            <Text style={styles.sub}>Raw material orders to verified FPOs</Text>
          </View>
          <Button
            title="New PO"
            compact
            leftIcon={<Ionicons name="add" size={16} color={Colors.white} />}
            onPress={() => setModalOpen(true)}
          />
        </View>

        {orders.map((po) => {
          const tone =
            po.status === 'COMPLETED' ? 'green' : po.status === 'NEW' ? 'amber' : 'blue';
          const unit = po.unit ?? 'kg';
          return (
            <View key={po.id} style={styles.card}>
              <View style={styles.topRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.poId}>{po.id}</Text>
                  {po.splitGroupId ? <StatusBadge label="SPLIT PO" tone="blue" /> : null}
                </View>
                <StatusBadge label={po.status} tone={tone} />
              </View>
              <Text style={styles.ingName}>
                {po.ingredientName} · {formatWeight(po.quantityKg, unit)}
              </Text>
              <Text style={styles.meta}>
                FPO: {po.fpoName || po.manufacturerName} · Deliver by {po.deliveryBy}
              </Text>
              <View style={styles.bottomRow}>
                <Text style={styles.val}>{formatINR(po.totalValue)}</Text>
                <Text style={styles.rate}>{formatINR(po.pricePerKg)}/{unit}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setModalOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Create purchase order</Text>
            <TextInput
              value={supplierName}
              onChangeText={setSupplierName}
              placeholder="FPO / Supplier name"
              style={styles.input}
            />
            <TextInput
              value={ingredientName}
              onChangeText={setIngredientName}
              placeholder="Ingredient name"
              style={styles.input}
            />
            <TextInput
              value={qtyStr}
              onChangeText={setQtyStr}
              keyboardType="numeric"
              placeholder="Quantity (kg)"
              style={styles.input}
            />
            <TextInput
              value={priceStr}
              onChangeText={setPriceStr}
              keyboardType="numeric"
              placeholder="Agreed rate (₹/kg)"
              style={styles.input}
            />
            <Button title="Send purchase order" fullWidth onPress={handleCreate} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  headRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 14,
  },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.ink },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, marginTop: 2 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 4,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  poId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  ingName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink, marginTop: 2 },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  bottomRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.line,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  val: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.darkGreen },
  rate: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.muted },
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
