import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterChips } from '@/components/common/FilterChips';
import { getProductImageSource } from '@/data/mock/images';
import { pickLocalFile, uploadCustomerMedia } from '@/lib/supabaseStorage';
import { useAppStore } from '@/store/useAppStore';

const REASONS = ['Damaged jar', 'Oil leakage', 'Wrong item delivered', 'Seal broken'];

function formatOrderDate(dateStr?: string): string {
  if (!dateStr) return 'Recent';
  const trimmed = dateStr.trim();
  if (/^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[parsed.getMonth()];
    const year = parsed.getFullYear();
    return `${day} ${month} ${year}`;
  }
  return trimmed;
}

export default function CustomerReturnsScreen() {
  const params = useLocalSearchParams<{ orderId?: string }>();
  const orders = useAppStore((s) => s.customerOrders);
  const returns = useAppStore((s) => s.returns);
  const submitReturnRequest = useAppStore((s) => s.submitReturnRequest);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedOrder, setSelectedOrder] = useState(
    params.orderId && orders.some((o) => o.id === params.orderId)
      ? params.orderId
      : orders[0]?.id ?? 'PP-C-271184'
  );
  const [reason, setReason] = useState(REASONS[0]);
  const [notes, setNotes] = useState('');
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [uploadedPhotoName, setUploadedPhotoName] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    if (params.orderId && orders.some((o) => o.id === params.orderId)) {
      setSelectedOrder(params.orderId);
    }
  }, [params.orderId, orders]);

  const currentOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrder) ?? orders[0],
    [orders, selectedOrder]
  );

  const productOptions = useMemo(() => {
    const items = currentOrder?.items ?? [];
    if (items.length === 0) return ['Gongura Pickle · 250 g'];
    return items.map((item) => `${item.name} · ${item.sizeLabel}`);
  }, [currentOrder]);

  const [selectedProduct, setSelectedProduct] = useState(productOptions[0]);

  useEffect(() => {
    setSelectedProduct(productOptions[0]);
  }, [productOptions]);

  const selectedItemObj = useMemo(() => {
    return currentOrder?.items.find(
      (item) => `${item.name} · ${item.sizeLabel}` === selectedProduct
    );
  }, [currentOrder, selectedProduct]);

  const handleAttachPhoto = async () => {
    const picked = await pickLocalFile('image/*');
    if (!picked) {
      showToast('Supporting photo selection cancelled');
      return;
    }
    setUploadingPhoto(true);
    const uploaded = await uploadCustomerMedia({
      folder: 'returns',
      file: picked.blob,
      fileName: picked.name,
      mimeType: picked.mimeType,
    });
    setUploadingPhoto(false);
    if (uploaded.data) {
      setUploadedPhotoUrl(uploaded.data.url);
      setUploadedPhotoName(uploaded.data.fileName);
      showToast('Photo uploaded to secure storage');
    } else {
      setUploadedPhotoUrl(picked.previewUri);
      setUploadedPhotoName(picked.name);
      showToast(uploaded.error ? `Attached locally (${uploaded.error})` : 'Photo attached');
    }
  };

  const handleSubmit = () => {
    if (!notes.trim()) {
      showToast('Please add brief details about the return');
      return;
    }
    submitReturnRequest({
      orderId: selectedOrder,
      productName: selectedProduct,
      reason,
      notes: notes.trim(),
      image: uploadedPhotoUrl ?? selectedItemObj?.image,
    });
    setNotes('');
    setUploadedPhotoUrl(null);
    setUploadedPhotoName(null);
    showToast('Return request submitted successfully');
  };

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <TopBar title="Returns & refunds" showBack />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.formCard}>
            <Text style={styles.title}>Request a return or replacement</Text>
            <Text style={styles.subtitle}>
              Select the order and item bought from your account to log an issue with photo evidence.
            </Text>

            <Text style={styles.label}>Select order</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.orderChipsContainer}
          >
            {orders.map((o) => {
              const isSelected = o.id === selectedOrder;
              return (
                <Pressable
                  key={o.id}
                  onPress={() => setSelectedOrder(o.id)}
                  style={[
                    styles.orderChipCard,
                    isSelected && styles.orderChipCardSelected,
                    isSelected &&
                      Platform.OS === 'web' &&
                      ({
                        boxShadow: '0 8px 24px rgba(16, 185, 129, 0.40), 0 0 0 1px #10B981',
                      } as any),
                  ]}
                >
                  <Text style={[styles.orderChipId, isSelected && styles.orderChipIdSelected]}>
                    #{o.id}
                  </Text>
                  <Text style={[styles.orderChipDateLabel, isSelected && styles.orderChipDateLabelSelected]}>
                    Order date
                  </Text>
                  <Text style={[styles.orderChipDate, isSelected && styles.orderChipDateSelected]}>
                    {formatOrderDate(o.date)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={styles.label}>Select item from order</Text>
          <View style={styles.itemList}>
            {(currentOrder?.items ?? []).map((item) => {
              const key = `${item.name} · ${item.sizeLabel}`;
              const active = selectedProduct === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setSelectedProduct(key)}
                  style={[styles.itemCard, active && styles.itemCardActive]}
                >
                  <FrostedBackdrop />
                  <Image source={getProductImageSource(item.image)} style={styles.itemThumb} contentFit="cover" />
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemSub}>{item.sizeLabel} · Qty: {item.quantity}</Text>
                  </View>
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={active ? Burgundy.goldLight : Burgundy.creamMuted}
                  />
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Return reason</Text>
          <FilterChips options={REASONS} selected={reason} onSelect={setReason} />

          <Text style={styles.label}>Additional details *</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Describe jar condition or package issue"
            placeholderTextColor={Burgundy.creamMuted}
            multiline
            style={styles.textarea}
          />

          <Pressable
            onPress={handleAttachPhoto}
            style={styles.uploadBox}
          >
            <FrostedBackdrop />
            <Ionicons name="camera-outline" size={20} color={Burgundy.goldLight} />
            <View>
              <Text style={styles.uploadTitle}>
                {uploadingPhoto
                  ? 'Uploading supporting photo...'
                  : uploadedPhotoName
                  ? `Attached: ${uploadedPhotoName}`
                  : 'Add supporting photos'}
              </Text>
              <Text style={styles.uploadSub}>
                {uploadedPhotoName ? 'Tap to replace · JPG or PNG' : 'Optional · JPG or PNG'}
              </Text>
            </View>
          </Pressable>

          <Button title="Submit return request" fullWidth onPress={handleSubmit} />
          </View>

          <View style={styles.sectionHeaderPill}>
            <Text style={styles.sectionTitle}>Your return requests</Text>
          </View>
          {returns.map((r) => (
            <View key={r.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <Text style={styles.ref}>{r.id}</Text>
                <StatusBadge label={r.status} tone="amber" />
              </View>
              <View style={styles.cardBodyRow}>
                {r.image && (
                  <Image source={getProductImageSource(r.image)} style={styles.cardThumb} contentFit="cover" />
                )}
                <View style={styles.cardCopy}>
                  <Text style={styles.cardProduct}>{r.productName}</Text>
                  <Text style={styles.cardMeta}>
                    Order #{r.orderId} · {r.reason}
                  </Text>
                  <Text style={styles.cardNotes}>{r.notes}</Text>
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 34 },
  formCard: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 16,
  },
  sectionHeaderPill: {
    alignSelf: 'flex-start',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 20,
    marginBottom: 10,
  },
  title: { fontFamily: Fonts.serif, fontSize: 23, color: Burgundy.cream },
  subtitle: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 4, marginBottom: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, marginTop: 12, marginBottom: 6 },
  itemList: { gap: 8, marginBottom: 4 },
  itemCard: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.md,
    padding: 10,
    gap: 12,
    ...WebGlassStyle.card(Radii.md),
  },
  itemCardActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  itemThumb: { width: 44, height: 44, borderRadius: 8, backgroundColor: Burgundy.wineDeep },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  itemSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  textarea: {
    height: 82,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    padding: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    textAlignVertical: 'top',
    ...WebGlassStyle.input(Radii.md),
  },
  uploadBox: {
    position: 'relative',
    overflow: 'hidden',
    minHeight: 68,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.goldSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginVertical: 14,
    ...WebGlassStyle.card(Radii.md),
  },
  uploadTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  uploadSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 13,
    marginBottom: 10,
    gap: 6,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ref: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  cardBodyRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  cardThumb: { width: 50, height: 50, borderRadius: 8, backgroundColor: Burgundy.wineDeep },
  cardCopy: { flex: 1, gap: 2 },
  cardProduct: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  cardMeta: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  cardNotes: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  orderChipsContainer: {
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginBottom: 10,
  },
  orderChipCard: {
    minWidth: 142,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(214, 184, 146, 0.65)',
    borderRadius: Radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 14,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
          transition: 'all 0.2s ease-in-out',
        } as any)
      : {}),
  },
  orderChipCardSelected: {
    borderColor: '#10B981',
    borderWidth: 2,
    backgroundColor: '#F0FDF4',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  orderChipId: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#1F2937',
    marginBottom: 4,
  },
  orderChipIdSelected: {
    color: '#065F46',
  },
  orderChipDateLabel: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: '#6B7280',
  },
  orderChipDateLabelSelected: {
    color: '#047857',
  },
  orderChipDate: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#111827',
    marginTop: 2,
  },
  orderChipDateSelected: {
    color: '#064E3B',
  },
});
