import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerLeftoverStockScreen() {
  const customerProducts = useAppStore((s) => s.customerProducts || []);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedProduct, setSelectedProduct] = useState(customerProducts[0]?.name || 'Avakaya Mango Pickle');
  const [qtyKg, setQtyKg] = useState('15');
  const [batchId, setBatchId] = useState('BATCH-2026-042');
  const [mfgDate, setMfgDate] = useState('2026-05-10');
  const [expiryDate, setExpiryDate] = useState('2027-05-10');
  const [reportingPeriod, setReportingPeriod] = useState('2 months');
  const [notes, notesSet] = useState('Quality approved QA-104 matured vat batch.');

  const handleSave = () => {
    showToast(`Leftover stock of ${qtyKg} kg recorded for ${selectedProduct}`);
  };

  return (
    <BurgundyCanvas>
      <TopBar title="Leftover Pickle Stock" showBack avatarText="LS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.heading}>Register Matured Finished Stock</Text>

          <Text style={styles.label}>Select Pickle Variety *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {customerProducts.slice(0, 10).map((p) => {
              const active = p.name === selectedProduct;
              return (
                <View key={p.id} style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]} onPress={() => setSelectedProduct(p.name)}>
                    {p.name}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          <Text style={styles.label}>Available Quantity (kg) *</Text>
          <TextInput value={qtyKg} onChangeText={setQtyKg} keyboardType="numeric" style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Production Batch ID *</Text>
          <TextInput value={batchId} onChangeText={setBatchId} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Manufacturing Date (YYYY-MM-DD) *</Text>
          <TextInput value={mfgDate} onChangeText={setMfgDate} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Expiry / Best Before Date (YYYY-MM-DD) *</Text>
          <TextInput value={expiryDate} onChangeText={setExpiryDate} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Reporting Period *</Text>
          <TextInput value={reportingPeriod} onChangeText={setReportingPeriod} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>QA & Maturation Notes</Text>
          <TextInput value={notes} onChangeText={notesSet} multiline style={[styles.input, { minHeight: 60, paddingTop: 8 }]} placeholderTextColor={Burgundy.creamMuted} />

          <Button
            title="Save Finished Stock Entry"
            fullWidth
            onPress={handleSave}
            style={{ marginTop: 10 }}
            leftIcon={<Ionicons name="checkmark-circle-outline" size={17} color={Burgundy.creamBtnText} />}
          />
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 100 },
  card: {
    marginTop: 14,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(20),
  },
  heading: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginBottom: 2 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: Burgundy.creamSoft, marginTop: 4 },
  chipScroll: { flexDirection: 'row', marginVertical: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginRight: 6,
  },
  chipActive: { backgroundColor: Burgundy.gold, borderColor: Burgundy.goldLight },
  chipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  chipTextActive: { fontFamily: Fonts.sansBold, color: Burgundy.creamBtnText },
  input: {
    minHeight: 44,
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
