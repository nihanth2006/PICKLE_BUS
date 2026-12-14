import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { FilterChips } from '@/components/common/FilterChips';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';
import { SupportTicketValues, supportTicketSchema } from '@/services';

const CATEGORIES = ['Taste concern', 'Leakage', 'Damaged package', 'Incorrect product'];

export default function CustomerComplaintsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ orderId?: string }>();
  const orders = useAppStore((s) => s.customerOrders);
  const complaints = useAppStore((s) => s.customerComplaints);
  const submitCustomerComplaint = useAppStore((s) => s.submitCustomerComplaint);

  const initialOrderId =
    params.orderId && orders.some((o) => o.id === params.orderId)
      ? params.orderId
      : orders[0]?.id ?? 'PP-C-271184';

  const [selectedOrder, setSelectedOrder] = useState(initialOrderId);
  const [category, setCategory] = useState(CATEGORIES[0]);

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

  const {
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SupportTicketValues>({
    resolver: zodResolver(supportTicketSchema),
    defaultValues: {
      orderId: initialOrderId,
      productName: productOptions[0],
      category: CATEGORIES[0],
      batchRef: '',
      description: '',
    },
  });

  useEffect(() => {
    if (params.orderId && orders.some((o) => o.id === params.orderId)) {
      setSelectedOrder(params.orderId);
      setValue('orderId', params.orderId);
    }
  }, [params.orderId, orders, setValue]);

  useEffect(() => {
    setValue('orderId', selectedOrder);
  }, [selectedOrder, setValue]);

  useEffect(() => {
    setSelectedProduct(productOptions[0]);
    setValue('productName', productOptions[0]);
  }, [productOptions, setValue]);

  useEffect(() => {
    setValue('category', category);
  }, [category, setValue]);

  const onSubmit = (data: SupportTicketValues) => {
    submitCustomerComplaint({
      orderId: selectedOrder,
      productName: selectedProduct,
      category,
      batchRef: data.batchRef,
      description: data.description,
    });
    reset({
      orderId: selectedOrder,
      productName: selectedProduct,
      category,
      batchRef: '',
      description: '',
    });
  };

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <TopBar title="Product complaints" showBack />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.formCard}>
            <Text style={styles.title}>Report a product concern</Text>
            <Text style={styles.subtitle}>
              Share accurate details and batch/lot reference if visible on the jar label.
            </Text>

            <View style={styles.tasteCallout}>
            <FrostedBackdrop variant="elevated" intensity={24} />
            <Text style={styles.tasteCalloutTitle}>
              Looking for specific Taste & Sensory Feedback?
            </Text>
            <Text style={styles.tasteCalloutBody}>
              Use the Taste Complaint Detective to provide calibrated ratings for spice, sourness, salt, oil, and aroma.
            </Text>
            <Button
              title="Open Taste Complaint Detective"
              variant="turmeric"
              compact
              onPress={() => router.push({ pathname: '/customer/taste-feedback', params: { orderId: selectedOrder } })}
              style={{ marginTop: 4 }}
            />
          </View>

          <Text style={styles.label}>Select order *</Text>
          <FilterChips
            options={orders.map((o) => `#${o.id}`)}
            selected={`#${selectedOrder}`}
            onSelect={(val) => setSelectedOrder(val.replace('#', ''))}
          />

          <Text style={styles.label}>Select product *</Text>
          <FilterChips
            options={productOptions}
            selected={selectedProduct}
            onSelect={(val) => {
              setSelectedProduct(val);
              setValue('productName', val);
            }}
          />

          <Text style={styles.label}>Issue category *</Text>
          <FilterChips options={CATEGORIES} selected={category} onSelect={setCategory} />

          <Text style={styles.label}>Batch or lot reference (optional)</Text>
          <Controller
            control={control}
            name="batchRef"
            render={({ field: { onChange, value } }) => (
              <TextInput
                value={value}
                onChangeText={onChange}
                placeholder="e.g. BAT-GON-260617-02"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            )}
          />

          <Text style={styles.label}>Description *</Text>
          <Controller
            control={control}
            name="description"
            render={({ field: { onChange, value } }) => (
              <TextInput
                value={value}
                onChangeText={onChange}
                placeholder="Tell us what happened"
                placeholderTextColor={Burgundy.creamMuted}
                multiline
                style={styles.textarea}
              />
            )}
          />
          {errors.description && (
            <Text style={styles.err}>{errors.description.message}</Text>
          )}

          <View style={styles.btnWrap}>
            <Button
              title="Submit complaint for review"
              fullWidth
              onPress={handleSubmit(onSubmit)}
            />
          </View>
          </View>

          <View style={styles.sectionHeaderPill}>
            <Text style={styles.sectionTitle}>Recorded complaints</Text>
          </View>
          {complaints.map((c) => (
            <View key={c.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <Text style={styles.ref}>{c.id}</Text>
                <StatusBadge
                  label={c.status}
                  tone={c.status === 'RESOLVED' ? 'green' : 'amber'}
                />
              </View>
              <Text style={styles.cardTitle}>{c.productName}</Text>
              <Text style={styles.cardMeta}>
                Order #{c.orderId} · {c.category}
              </Text>
              <Text style={styles.cardDesc}>{c.description}</Text>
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
  tasteCallout: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.goldSoft,
    borderRadius: Radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 10,
    gap: 6,
    ...WebGlassStyle.elevated(Radii.md),
  },
  tasteCalloutTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  tasteCalloutBody: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.cream, lineHeight: 15 },
  label: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, marginTop: 14, marginBottom: 6 },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(Radii.md),
  },
  textarea: {
    height: 86,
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
  err: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.redText, marginTop: 4 },
  btnWrap: { marginTop: 16 },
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
    gap: 4,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ref: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  cardMeta: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  cardDesc: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
});
