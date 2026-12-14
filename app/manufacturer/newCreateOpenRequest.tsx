import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { newOpenRequestService } from '@/services/newOpenRequestService';
import { useAppStore } from '@/store/useAppStore';

export default function NewCreateOpenRequestScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const [ingredientName, setIngredientName] = useState('');
  const [ingredientCategory, setIngredientCategory] = useState('Vegetables');
  const [requiredQuantity, setRequiredQuantity] = useState('');
  const [unit, setUnit] = useState('kg');
  const [qualityGrade, setQualityGrade] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [preferredSupplierType, setPreferredSupplierType] = useState('Any Supplier');
  const [deliveryLocation, setDeliveryLocation] = useState('Jeedimetla Plant, Hyderabad');
  const [requiredDeliveryDate, setRequiredDeliveryDate] = useState('2026-06-30');
  const [maxPrice, setMaxPrice] = useState('');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const categories = ['Vegetables', 'Fruits', 'Oils', 'Spices', 'Grains', 'Packaging Materials', 'Other'];
  const units = ['kg', 'g', 'L', 'ml', 'Pieces', 'Bags', 'Boxes', 'Tons'];
  const supplierTypes = ['FPO', 'Agricultural Cooperative', 'Individual Farmer', 'Any Supplier'];

  const handleSubmit = async (publish: boolean) => {
    if (!ingredientName.trim()) {
      showToast('Enter the ingredient name.');
      return;
    }
    const qty = parseFloat(requiredQuantity);
    if (isNaN(qty) || qty <= 0) {
      showToast('Enter a valid required quantity greater than zero.');
      return;
    }
    if (!deliveryLocation.trim()) {
      showToast('Enter a delivery location.');
      return;
    }

    setSubmitting(true);
    const userId = customerUser?.id || 'mfg-demo-user';
    const res = await newOpenRequestService.createRequest(
      userId,
      {
        ingredientName,
        ingredientCategory,
        requiredQuantity: qty,
        unit,
        qualityGrade,
        specifications,
        preferredSupplierType,
        deliveryLocation,
        requiredDeliveryDate,
        maximumExpectedPrice: maxPrice ? parseFloat(maxPrice) : undefined,
        additionalInstructions: instructions,
      },
      publish,
      manufacturerProfile?.companyName
    );

    setSubmitting(false);
    if (!res.ok) {
      showToast(res.error || 'Failed to save request.');
      return;
    }

    showToast(publish ? 'Open Request published successfully!' : 'Request saved as draft.');
    router.replace('/manufacturer/newOpenRequests');
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Create Open Request" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.cardTitle}>Publish Raw Material Requirement</Text>
          <Text style={styles.cardSub}>
            Broadcast your ingredient needs so eligible FPOs and suppliers can review and contact you via Business Chat.
          </Text>

          <View style={styles.field}>
            <Text style={styles.label}>Ingredient Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Raw Green Mangoes (Avakaya grade)"
              placeholderTextColor={BrandPalette.textMuted}
              value={ingredientName}
              onChangeText={setIngredientName}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Ingredient Category *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {categories.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setIngredientCategory(c)}
                  style={[styles.chip, ingredientCategory === c && styles.chipActive]}
                >
                  <Text style={[styles.chipText, ingredientCategory === c && styles.chipTextActive]}>{c}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          <View style={styles.row}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Required Quantity *</Text>
              <TextInput
                style={styles.input}
                placeholder="500"
                placeholderTextColor={BrandPalette.textMuted}
                keyboardType="numeric"
                value={requiredQuantity}
                onChangeText={setRequiredQuantity}
              />
            </View>
            <View style={[styles.field, { width: 110 }]}>
              <Text style={styles.label}>Unit *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {units.map((u) => (
                  <Pressable
                    key={u}
                    onPress={() => setUnit(u)}
                    style={[styles.chip, unit === u && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, unit === u && styles.chipTextActive]}>{u}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Quality / Grade</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Grade A Farm Fresh"
              placeholderTextColor={BrandPalette.textMuted}
              value={qualityGrade}
              onChangeText={setQualityGrade}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Specifications & Notes</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              placeholder="Detailed ingredient requirements..."
              placeholderTextColor={BrandPalette.textMuted}
              multiline
              numberOfLines={3}
              value={specifications}
              onChangeText={setSpecifications}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Preferred Supplier Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {supplierTypes.map((st) => (
                <Pressable
                  key={st}
                  onPress={() => setPreferredSupplierType(st)}
                  style={[styles.chip, preferredSupplierType === st && styles.chipActive]}
                >
                  <Text style={[styles.chipText, preferredSupplierType === st && styles.chipTextActive]}>{st}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Delivery Location *</Text>
            <TextInput
              style={styles.input}
              placeholder="Plant address or warehouse location"
              placeholderTextColor={BrandPalette.textMuted}
              value={deliveryLocation}
              onChangeText={setDeliveryLocation}
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Required Delivery Date *</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={BrandPalette.textMuted}
                value={requiredDeliveryDate}
                onChangeText={setRequiredDeliveryDate}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>Max Expected Price (₹)</Text>
              <TextInput
                style={styles.input}
                placeholder="Optional"
                placeholderTextColor={BrandPalette.textMuted}
                keyboardType="numeric"
                value={maxPrice}
                onChangeText={setMaxPrice}
              />
            </View>
          </View>

          <View style={styles.btnRow}>
            <View style={{ flex: 1 }}>
              <Button
                title="Save Draft"
                variant="secondary"
                loading={submitting}
                onPress={() => handleSubmit(false)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Publish Request"
                loading={submitting}
                onPress={() => handleSubmit(true)}
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116 },
  card: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 20, color: BrandPalette.textDark },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, lineHeight: 17 },
  field: { gap: 4, marginTop: 4 },
  row: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.blue, letterSpacing: 0.6 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.textDark,
  },
  multiline: { height: 72, textAlignVertical: 'top' },
  chipRow: { gap: 6, marginVertical: 2 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  chipActive: { backgroundColor: BrandPalette.blue, borderColor: BrandPalette.blue },
  chipText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: BrandPalette.textDark },
  chipTextActive: { fontFamily: Fonts.sansBold, color: BrandPalette.white },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
});
