import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TopBar title="Edit Listing" showBack avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.headerCard}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.lot}>Lot {item.lotId} · {item.origin}</Text>
        </View>

        <View style={styles.toggleCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>Listing visible to manufacturers</Text>
            <Text style={styles.toggleSub}>
              Turn off to pause new RFQs and purchase orders for this lot.
            </Text>
          </View>
          <Switch
            value={isAvailable}
            onValueChange={setIsAvailable}
            trackColor={{ false: Colors.line, true: Colors.primaryGreen }}
          />
        </View>

        <View style={styles.formCard}>
          <Text style={styles.label}>Variety / Grade</Text>
          <TextInput value={grade} onChangeText={setGrade} style={styles.input} />

          <Text style={styles.label}>Rate per {item.unit} (₹)</Text>
          <TextInput
            value={priceStr}
            onChangeText={setPriceStr}
            keyboardType="numeric"
            style={styles.input}
          />

          <Text style={styles.label}>Minimum order ({item.unit})</Text>
          <TextInput
            value={minOrderStr}
            onChangeText={setMinOrderStr}
            keyboardType="numeric"
            style={styles.input}
          />

          <Text style={styles.label}>Dispatch lead time</Text>
          <TextInput value={leadTime} onChangeText={setLeadTime} style={styles.input} />

          <Text style={styles.label}>Grading & harvest notes</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            style={[styles.input, { minHeight: 74, textAlignVertical: 'top', paddingTop: 10 }]}
          />
        </View>

        <Button title="Save listing changes" fullWidth onPress={handleSave} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  headerCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 3,
  },
  name: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.white },
  lot: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  toggleCard: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  toggleSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, marginTop: 2 },
  formCard: {
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted, marginTop: 4 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Colors.ink,
  },
});
