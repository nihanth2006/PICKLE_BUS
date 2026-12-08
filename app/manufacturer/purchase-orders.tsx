import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import { translateStatus, useTranslation } from '@/lib/i18n';

export default function ManufacturerPurchaseOrdersScreen() {
  const { t } = useTranslation();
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
      showToast(t('toasts.errPoQtyPositive'));
      return;
    }
    createManufacturerPO(supplierName.trim(), ingredientName.trim(), qty, price);
    setModalOpen(false);
  };

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.purchaseOrders')} showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headRow}>
          <View>
            <Text style={styles.title}>{t('manufacturer.procurement.poHeroTitle')}</Text>
            <Text style={styles.sub}>{t('manufacturer.more.purchaseOrdersSub')}</Text>
          </View>
          <Button
            title={t('manufacturer.procurement.issuePoBtn')}
            compact
            leftIcon={<Ionicons name="add" size={16} color={Burgundy.creamBtnText} />}
            onPress={() => setModalOpen(true)}
          />
        </View>

        {orders.map((po) => {
          const tone =
            po.status === 'COMPLETED' ? 'green' : po.status === 'NEW' ? 'amber' : 'blue';
          const unit = po.unit ?? 'kg';
          return (
            <View key={po.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.topRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.poId}>{po.id}</Text>
                  {po.splitGroupId ? <StatusBadge label="SPLIT PO" tone="blue" /> : null}
                </View>
                <StatusBadge label={translateStatus(po.status)} tone={tone} />
              </View>
              <Text style={styles.ingName}>
                {po.ingredientName} · {formatWeight(po.quantityKg, unit)}
              </Text>
              <Text style={styles.meta}>
                {po.fpoName || po.manufacturerName} · {t('manufacturer.procurement.deliveryWindow')}: {po.deliveryBy}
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
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>{t('manufacturer.procurement.fpoModals.issuePoTitle')}</Text>
            <TextInput
              value={supplierName}
              onChangeText={setSupplierName}
              placeholder={t('manufacturer.procurement.fpoModals.fpoProfileTitle')}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
            <TextInput
              value={ingredientName}
              onChangeText={setIngredientName}
              placeholder={t('supplier.ingredients.namePlaceholder')}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
            <TextInput
              value={qtyStr}
              onChangeText={setQtyStr}
              keyboardType="numeric"
              placeholder={t('manufacturer.procurement.fpoModals.qtyField', { unit: t('units.kg') })}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
            <TextInput
              value={priceStr}
              onChangeText={setPriceStr}
              keyboardType="numeric"
              placeholder={t('manufacturer.procurement.fpoModals.targetPriceField', { unit: t('units.kg') })}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
            <Button title={t('manufacturer.procurement.fpoModals.confirmPoBtn')} fullWidth onPress={handleCreate} />
          </Pressable>
        </Pressable>
      </Modal>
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
  headRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 14,
  },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, marginTop: 2 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 4,
    ...WebGlassStyle.card(20),
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  poId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  ingName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream, marginTop: 2 },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  bottomRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  val: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.goldLight },
  rate: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.creamMuted },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 3, 3, 0.72)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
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
