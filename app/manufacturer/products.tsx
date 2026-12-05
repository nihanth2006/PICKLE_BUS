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
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { PICKLE_TYPE_OPTIONS, manufacturerProductSchema } from '@/services';
import { useAppStore } from '@/store/useAppStore';
import { ManufacturerProduct } from '@/types';

export default function ManufacturerProductsScreen() {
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
    <View style={styles.root}>
      <TopBar title="Manufacturer Products" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.innerColumn}>
          {!isApproved ? (
            <View style={styles.lockCard}>
              <Ionicons name="lock-closed-outline" size={26} color={Colors.chiliRedDark} />
              <Text style={styles.lockTitle}>Verification Required</Text>
              <Text style={styles.lockBody}>
                Only Approved manufacturers can add or edit PicklePro product listings. Your current status is{' '}
                <Text style={{ fontFamily: Fonts.sansBold }}>
                  {manufacturerProfile?.status ?? 'Draft'}
                </Text>
                .
              </Text>
              <Button
                title="View verification status"
                onPress={() => router.replace('/manufacturer/onboarding-status')}
              />
            </View>
          ) : (
            <>
              <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Pickle Product Catalog</Text>
                  <Text style={styles.sub}>
                    {manufacturerProducts.length} manufacturer SKU(s) · Saved in Supabase
                  </Text>
                </View>
                <Button title="Add product" compact onPress={openNewModal} />
              </View>
              <Button
                title="Submit taste characteristics for approval"
                variant="secondary"
                fullWidth
                onPress={() => router.push('/manufacturer/taste-submissions')}
              />

              {manufacturerProducts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="cube-outline" size={28} color={Colors.primaryGreen} />
                  <Text style={styles.emptyTitle}>No manufacturer SKUs yet</Text>
                  <Text style={styles.emptySub}>
                    Add your verified pickle varieties, packaging jar sizes, shelf life, and ex-factory pricing.
                  </Text>
                  <Button title="Add first pickle SKU" onPress={openNewModal} />
                </View>
              ) : (
                manufacturerProducts.map((item) => (
                  <View key={item.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.itemName}>{item.name}</Text>
                        <Text style={styles.itemMeta}>
                          {item.category} · Shelf life: {item.shelfLife}
                        </Text>
                      </View>
                      <StatusBadge
                        label={item.isActive ? 'ACTIVE' : 'PAUSED'}
                        tone={item.isActive ? 'green' : 'grey'}
                      />
                    </View>

                    <View style={styles.detailRow}>
                      <Text style={styles.priceText}>₹{item.sellingPrice}</Text>
                      <Text style={styles.sizesText}>
                        Packs: {item.packagingSizes.join(' · ')}
                      </Text>
                    </View>

                    <View style={styles.actionRow}>
                      <Button
                        title="Edit"
                        variant="secondary"
                        compact
                        onPress={() => openEditModal(item)}
                      />
                      <Button
                        title="Delete"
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
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>
                {editingId ? 'Edit Manufacturer Product' : 'New Manufacturer Product'}
              </Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={Colors.ink} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {errorMsg && <Text style={styles.err}>{errorMsg}</Text>}

              <View style={styles.field}>
                <Text style={styles.label}>Pickle name *</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Guntur Gongura Avakaya"
                  placeholderTextColor={Colors.muted}
                  style={styles.input}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Category *</Text>
                <View style={styles.chipRow}>
                  {PICKLE_TYPE_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt}
                      onPress={() => setCategory(opt)}
                      style={[styles.chip, category === opt && styles.chipOn]}
                    >
                      <Text style={[styles.chipTxt, category === opt && styles.chipTxtOn]}>
                        {opt}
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
                  placeholderTextColor={Colors.muted}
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
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>Selling price (₹) *</Text>
                  <TextInput
                    value={sellingPrice}
                    onChangeText={(t) => setSellingPrice(t.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    placeholder="249"
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.label}>Product active for orders</Text>
                <Switch
                  value={isActive}
                  onValueChange={setIsActive}
                  trackColor={{ false: Colors.line, true: Colors.primaryGreen }}
                />
              </View>

              <View style={{ marginTop: 14, flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button title="Cancel" variant="secondary" fullWidth onPress={() => setModalOpen(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    title={editingId ? 'Save changes' : 'Create SKU'}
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32, paddingTop: 14 },
  innerColumn: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.darkGreen },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  lockCard: {
    backgroundColor: Colors.chiliRedSoft,
    borderWidth: 1,
    borderColor: '#F2C1BA',
    borderRadius: Radii.xl,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  lockTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.chiliRedDark },
  lockBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Colors.ink, textAlign: 'center' },
  emptyCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.xl,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Colors.muted, textAlign: 'center' },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
  itemMeta: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceText: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.primaryGreen },
  sizesText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.muted },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 62, 41, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    alignSelf: 'center',
    backgroundColor: Colors.cream,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 12,
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.darkGreen },
  field: { marginBottom: 12 },
  twoCol: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink, marginBottom: 5 },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.white,
  },
  chipOn: { backgroundColor: Colors.primaryGreen, borderColor: Colors.primaryGreen },
  chipTxt: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.muted },
  chipTxtOn: { color: Colors.white, fontFamily: Fonts.sansBold },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  err: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 12,
    color: Colors.chiliRedDark,
    marginBottom: 8,
  },
});
