import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { PICKLE_TYPE_OPTIONS, manufacturerProductSchema } from '@/services';
import { useAppStore } from '@/store/useAppStore';
import { ManufacturerProduct } from '@/types';
import { translateCategory, translateStatus, useTranslation } from '@/lib/i18n';

export default function ManufacturerProductsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const manufacturerProducts = useAppStore((s) => s.manufacturerProducts);
  const hydrateManufacturerFromSupabase = useAppStore((s) => s.hydrateManufacturerFromSupabase);
  const upsertManufacturerProduct = useAppStore((s) => s.upsertManufacturerProduct);
  const deleteManufacturerProduct = useAppStore((s) => s.deleteManufacturerProduct);
  const showToast = useAppStore((s) => s.showToast);

  const isApproved =
    Boolean(customerUser?.isAdmin) || manufacturerProfile?.status === 'Approved';

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Mango Pickles');
  const [packagingSizesText, setPackagingSizesText] = useState('250 g, 500 g, 1 kg');
  const [shelfLife, setShelfLife] = useState('12 months sealed');
  const [sellingPrice, setSellingPrice] = useState('249');
  const [isActive, setIsActive] = useState(true);
  const [imageUrl, setImageUrl] = useState('');

  useEffect(() => {
    hydrateManufacturerFromSupabase().catch(() => {});
  }, []);

  const openNewModal = () => {
    setEditingId(undefined);
    setName('');
    setCategory('Mango Pickles');
    setPackagingSizesText('250 g, 500 g, 1 kg');
    setShelfLife('12 months sealed');
    setSellingPrice('249');
    setIsActive(true);
    setImageUrl('');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (item: ManufacturerProduct) => {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category);
    setPackagingSizesText(item.packagingSizes.join(', '));
    setShelfLife(item.shelfLife);
    setSellingPrice(String(item.sellingPrice));
    setIsActive(item.isActive);
    setImageUrl(item.imageUrl);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    const parsed = manufacturerProductSchema.safeParse({
      name,
      category,
      packagingSizesText,
      shelfLife,
      sellingPrice,
      imageUrl,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check product details');
      return;
    }

    const sizes = parsed.data.packagingSizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    const res = await upsertManufacturerProduct({
      id: editingId,
      name: parsed.data.name,
      category: parsed.data.category,
      packagingSizes: sizes.length > 0 ? sizes : ['500 g'],
      shelfLife: parsed.data.shelfLife,
      sellingPrice: parsed.data.sellingPrice,
      isActive,
      imageUrl: parsed.data.imageUrl,
    });
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Unable to save product');
      return;
    }
    setModalOpen(false);
  };

  const handleDelete = async (id: string) => {
    const res = await deleteManufacturerProduct(id);
    if (!res.ok) {
      showToast(res.error ?? 'Unable to remove product');
    }
  };

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.products')} showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.innerColumn}>
          {!isApproved ? (
            <View style={styles.lockCard}>
              <FrostedBackdrop variant="elevated" />
              <Ionicons name="lock-closed-outline" size={26} color={Burgundy.redText} />
              <Text style={styles.lockTitle}>{t('onboardingStatus.title')}</Text>
              <Text style={styles.lockBody}>
                {t('onboardingStatus.statuses.Approved.description')}{' '}
                <Text style={{ fontFamily: Fonts.sansBold }}>
                  {translateStatus(manufacturerProfile?.status ?? 'Draft')}
                </Text>
                .
              </Text>
              <Button
                title={t('manufacturer.profile.verificationStatusBtn')}
                onPress={() => router.replace('/manufacturer/onboarding-status')}
              />
            </View>
          ) : (
            <>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{t('manufacturer.catalog.productsHeroTitle')}</Text>
                  <Text style={styles.sub}>
                    {manufacturerProducts.length} SKU(s)
                  </Text>
                </View>
                <Button title={t('manufacturer.catalog.addProductBtn')} compact onPress={openNewModal} />
              </View>
              <Button
                title={t('manufacturer.more.tasteApprovals')}
                variant="secondary"
                fullWidth
                onPress={() => router.push('/manufacturer/taste-submissions')}
              />

              {manufacturerProducts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <FrostedBackdrop />
                  <Ionicons name="cube-outline" size={28} color={Burgundy.goldLight} />
                  <Text style={styles.emptyTitle}>{t('manufacturer.catalog.productsHeroKicker')}</Text>
                  <Text style={styles.emptySub}>
                    {t('manufacturer.more.productsCatalogSub')}
                  </Text>
                  <Button title={t('manufacturer.catalog.addProductBtn')} onPress={openNewModal} />
                </View>
              ) : (
                manufacturerProducts.map((item) => (
                  <View key={item.id} style={styles.card}>
                    <FrostedBackdrop />
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.itemName}>{item.name}</Text>
                        <Text style={styles.itemMeta}>
                          {item.category} · Shelf life: {item.shelfLife}
                        </Text>
                      </View>
                      <StatusBadge
                        label={item.isActive ? translateStatus('ACTIVE') : translateStatus('ON HOLD')}
                        tone={item.isActive ? 'green' : 'grey'}
                      />
                    </View>

                    <View style={styles.detailRow}>
                      <Text style={styles.priceText}>₹{item.sellingPrice}</Text>
                      <Text style={styles.sizesText}>
                        {item.packagingSizes.join(' · ')}
                      </Text>
                    </View>

                    <View style={styles.actionRow}>
                      <Button
                        title={t('actions.edit')}
                        variant="secondary"
                        compact
                        onPress={() => openEditModal(item)}
                      />
                      <Button
                        title={t('actions.delete')}
                        variant="danger"
                        compact
                        onPress={() => handleDelete(item.id)}
                      />
                    </View>
                  </View>
                ))
              )}
            </>
          )}
        </View>
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>
                {editingId ? t('manufacturer.catalog.editProductTitle') : t('manufacturer.catalog.addProductTitle')}
              </Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Burgundy.cream} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {errorMsg && <Text style={styles.err}>{errorMsg}</Text>}

              <View style={styles.field}>
                <Text style={styles.label}>{t('manufacturer.catalog.productNameField')}</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Guntur Gongura Avakaya"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{t('manufacturer.catalog.categoryField')}</Text>
                <View style={styles.chipRow}>
                  {PICKLE_TYPE_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt}
                      onPress={() => setCategory(opt)}
                      style={[styles.chip, category === opt && styles.chipOn]}
                    >
                      <Text style={[styles.chipTxt, category === opt && styles.chipTxtOn]}>
                        {translateCategory(opt)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Packaging sizes (comma-separated) *</Text>
                <TextInput
                  value={packagingSizesText}
                  onChangeText={setPackagingSizesText}
                  placeholder="250 g, 500 g, 1 kg"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>Shelf life *</Text>
                  <TextInput
                    value={shelfLife}
                    onChangeText={setShelfLife}
                    placeholder="12 months"
                    placeholderTextColor={Burgundy.creamMuted}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>{t('manufacturer.catalog.priceField')}</Text>
                  <TextInput
                    value={sellingPrice}
                    onChangeText={(v) => setSellingPrice(v.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    placeholder="249"
                    placeholderTextColor={Burgundy.creamMuted}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.label}>{translateStatus('ACTIVE')}</Text>
                <Switch
                  value={isActive}
                  onValueChange={setIsActive}
                  trackColor={{ false: Burgundy.creamSubtle, true: Burgundy.chilliRed }}
                />
              </View>

              <View style={{ marginTop: 14, flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button title={t('actions.cancel')} variant="secondary" fullWidth onPress={() => setModalOpen(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    title={t('manufacturer.catalog.saveProductBtn')}
                    fullWidth
                    loading={saving}
                    onPress={handleSave}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 18, paddingBottom: 32, paddingTop: 14 },
  innerColumn: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  lockCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    borderRadius: Radii.xl,
    padding: 20,
    alignItems: 'center',
    gap: 10,
    ...WebGlassStyle.elevated(22),
  },
  lockTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.redText },
  lockBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Burgundy.creamSoft, textAlign: 'center' },
  emptyCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    ...WebGlassStyle.card(20),
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Burgundy.creamMuted, textAlign: 'center' },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.card(20),
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  itemMeta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceText: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.goldLight },
  sizesText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamMuted },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 3, 3, 0.72)',
    justifyContent: 'center',
    padding: 18,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    alignSelf: 'center',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 12,
    ...WebGlassStyle.elevated(28),
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  field: { marginBottom: 12 },
  twoCol: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, marginBottom: 5 },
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassInput,
    ...WebGlassStyle.input(12),
  },
  chipOn: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  chipTxt: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamMuted },
  chipTxtOn: { color: Burgundy.cream, fontFamily: Fonts.sansBold },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  err: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 12,
    color: Burgundy.redText,
    marginBottom: 8,
  },
});
