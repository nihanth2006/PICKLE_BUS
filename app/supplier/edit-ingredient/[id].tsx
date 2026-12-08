import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';

export default function EditSupplierIngredientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const ingredients = useAppStore((s) => s.supplierIngredients);
  const updateSupplierIngredient = useAppStore((s) => s.updateSupplierIngredient);
  const showToast = useAppStore((s) => s.showToast);

  const item = ingredients.find((i) => i.id === id);

  const [grade, setGrade] = useState(item?.grade ?? '');
  const [priceStr, setPriceStr] = useState(item ? String(item.pricePerKg) : '');
  const [minOrderStr, setMinOrderStr] = useState(item ? String(item.minOrderKg) : '');
  const [leadTime, setLeadTime] = useState(item?.leadTime ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [isAvailable, setIsAvailable] = useState(item?.status !== 'Unavailable');

  if (!item) {
    return (
      <BurgundyCanvas>
        <View style={styles.root}>
          <TopBar title="Edit Listing" showBack avatarText="GS" />
          <EmptyState
            icon="cube-outline"
            title="Listing not found"
            description="Unable to locate this ingredient listing."
            actionLabel="Go back"
            onAction={() => router.back()}
          />
        </View>
      </BurgundyCanvas>
    );
  }

  const handleSave = () => {
    const price = Number(priceStr) || 0;
    const minOrder = Number(minOrderStr) || 1;
    if (!grade.trim() || price <= 0) {
      showToast('Enter a valid grade and price');
      return;
    }
    const nextStatus = !isAvailable
      ? 'Unavailable'
      : item.availableKg < 500
      ? 'Low stock'
      : 'Available';

    updateSupplierIngredient(item.id, {
      grade: grade.trim(),
      pricePerKg: price,
      minOrderKg: minOrder,
      leadTime: leadTime.trim(),
      description: description.trim(),
      status: nextStatus,
    });
    router.back();
  };

  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title="Edit Listing" showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.headerCard}>
            <FrostedBackdrop variant="elevated" intensity={26} />
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.lot}>Lot {item.lotId} · {item.origin}</Text>
          </View>

          <View style={styles.toggleCard}>
            <FrostedBackdrop intensity={22} />
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleTitle}>Listing visible to manufacturers</Text>
              <Text style={styles.toggleSub}>
                Turn off to pause new RFQs and purchase orders for this lot.
              </Text>
            </View>
            <Switch
              value={isAvailable}
              onValueChange={setIsAvailable}
              trackColor={{ false: Burgundy.creamSubtle, true: Burgundy.chilliRed }}
              thumbColor={Burgundy.cream}
            />
          </View>

          <View style={styles.formCard}>
            <FrostedBackdrop intensity={22} />
            <Text style={styles.label}>Variety / Grade</Text>
            <TextInput
              value={grade}
              onChangeText={setGrade}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Rate per {item.unit} (₹)</Text>
            <TextInput
              value={priceStr}
              onChangeText={setPriceStr}
              keyboardType="numeric"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Minimum order ({item.unit})</Text>
            <TextInput
              value={minOrderStr}
              onChangeText={setMinOrderStr}
              keyboardType="numeric"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Dispatch lead time</Text>
            <TextInput
              value={leadTime}
              onChangeText={setLeadTime}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Grading & harvest notes</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholderTextColor={Burgundy.creamMuted}
              multiline
              style={[styles.input, { minHeight: 74, textAlignVertical: 'top', paddingTop: 10 }]}
            />
          </View>

          <Button title="Save listing changes" fullWidth onPress={handleSave} />
        </ScrollView>
      </KeyboardAvoidingView>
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
  headerCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 3,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(24),
  },
  name: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  lot: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  toggleCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  toggleTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  toggleSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  formCard: {
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft, marginTop: 4 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
});
