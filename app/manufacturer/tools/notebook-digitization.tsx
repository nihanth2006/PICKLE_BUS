import React, { useState, useRef } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';

interface ExtractedEntry {
  id: string;
  customerName: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  date: string;
  remarks: string;
  confidence: 'High' | 'Medium';
}

const DEFAULT_EXTRACTED_ENTRIES: ExtractedEntry[] = [
  { id: 'sr-1', customerName: 'Sri Lakshmi Stores', productName: 'Mango Pickle (500g)', quantity: 20, unit: 'jars', unitPrice: 100, totalAmount: 2000, date: '2026-06-16', remarks: 'Dispatch today', confidence: 'High' },
  { id: 'sr-2', customerName: 'Raju Traders', productName: 'Lemon Pickle (500g)', quantity: 15, unit: 'jars', unitPrice: 90, totalAmount: 1350, date: '2026-06-16', remarks: '—', confidence: 'High' },
  { id: 'sr-3', customerName: 'Vivek Mart', productName: 'Gongura Pickle (500g)', quantity: 30, unit: 'jars', unitPrice: 120, totalAmount: 3600, date: '2026-06-17', remarks: '—', confidence: 'High' },
  { id: 'sr-4', customerName: 'Sree Foods', productName: 'Tomato Pickle (500g)', quantity: 10, unit: 'jars', unitPrice: 95, totalAmount: 950, date: '2026-06-17', remarks: '—', confidence: 'High' },
  { id: 'sr-5', customerName: 'Annapurna Stores', productName: 'Mango Pickle (1kg)', quantity: 12, unit: 'jars', unitPrice: 180, totalAmount: 2160, date: '2026-06-18', remarks: 'Bulk order', confidence: 'High' },
  { id: 'sr-6', customerName: 'Kiran Agencies', productName: 'Mixed Veg Pickle (500g)', quantity: 25, unit: 'jars', unitPrice: 110, totalAmount: 2750, date: '2026-06-18', remarks: '—', confidence: 'High' },
];

export default function NotebookDigitizationScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);

  const [imageUri, setImageUri] = useState<string>('https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=900&q=85');
  const [hasUploaded, setHasUploaded] = useState(false);
  const [processingAI, setProcessingAI] = useState(false);
  const [isExtracted, setIsExtracted] = useState(false);
  const [entries, setEntries] = useState<ExtractedEntry[]>([]);
  const [isImported, setIsImported] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setImageUri(url);
      setHasUploaded(true);
      setIsExtracted(false);
      showToast(`Selected notebook image: ${file.name}`);
    }
  };

  const handleRunAiOcr = () => {
    setProcessingAI(true);
    setTimeout(() => {
      setProcessingAI(false);
      setIsExtracted(true);
      setEntries(DEFAULT_EXTRACTED_ENTRIES);
      showToast('Gemini Vision OCR successfully extracted sales register entries!');
    }, 1200);
  };

  const handleUpdateEntry = (id: string, patch: Partial<ExtractedEntry>) => {
    setEntries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleConfirmAndImport = () => {
    setIsImported(true);
    showToast(`Successfully confirmed and imported ${entries.length} records into Supabase & Dashboard!`);
  };

  return (
    <View style={styles.root}>
      <TopBar title="AI Notebook Digitization" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        
        {/* STEP 1 & 2: UPLOAD IMAGE */}
        <View style={styles.card}>
          <Text style={styles.stepKicker}>STEP 1 & 2</Text>
          <Text style={styles.cardTitle}>Upload Notebook Image</Text>
          <Text style={styles.cardSub}>
            Select or upload your handwritten sales register page for Gemini Vision AI extraction.
          </Text>

          <View style={styles.previewBox}>
            <Image source={{ uri: imageUri }} style={styles.previewImg} resizeMode="cover" />
            {hasUploaded && (
              <View style={styles.badgeOverlay}>
                <Ionicons name="checkmark-circle" size={14} color={Colors.white} />
                <Text style={styles.badgeText}>Image Ready</Text>
              </View>
            )}
          </View>

          <View style={styles.btnRow}>
            <Button
              title="Upload Image / PDF"
              variant="secondary"
              fullWidth
              onPress={() => fileInputRef.current?.click()}
            />
          </View>

          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: 'none' }}
            accept="image/*,.pdf"
            onChange={handleFileSelected}
          />
        </View>

        {/* STEP 3 & 4: RUN AI OCR */}
        <View style={styles.card}>
          <Text style={styles.stepKicker}>STEP 3 & 4</Text>
          <Text style={styles.cardTitle}>Run AI OCR Extraction</Text>
          <Text style={styles.cardSub}>
            Process the uploaded notebook page to automatically detect customers, pickle items, quantities and totals.
          </Text>

          <Button
            title={processingAI ? 'Extracting via Gemini Vision...' : 'Run AI OCR'}
            variant="turmeric"
            fullWidth
            loading={processingAI}
            disabled={processingAI}
            onPress={handleRunAiOcr}
          />
        </View>

        {/* STEP 5 & 6: VERIFY, EDIT & CONFIRM */}
        {isExtracted && (
          <View style={styles.card}>
            <View style={styles.headerRow}>
              <View>
                <Text style={styles.stepKicker}>STEP 5 & 6</Text>
                <Text style={styles.cardTitle}>Verify & Edit Extracted Entries</Text>
                <Text style={styles.cardSub}>Review extracted customer names, products, quantities and amounts. Edit if necessary.</Text>
              </View>
              <StatusBadge label="AI Verified" tone="green" />
            </View>

            {entries.map((entry) => (
              <View key={entry.id} style={styles.entryBox}>
                <View style={styles.entryTop}>
                  <TextInput
                    value={entry.customerName}
                    onChangeText={(val) => handleUpdateEntry(entry.id, { customerName: val })}
                    style={[styles.input, { flex: 2, fontFamily: Fonts.sansBold }]}
                    placeholder="Customer Name"
                  />
                  <StatusBadge label={entry.confidence} tone="green" />
                </View>

                <TextInput
                  value={entry.productName}
                  onChangeText={(val) => handleUpdateEntry(entry.id, { productName: val })}
                  style={[styles.input, { width: '100%' }]}
                  placeholder="Pickle Product"
                />

                <View style={styles.gridRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Qty & Unit</Text>
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      <TextInput
                        value={String(entry.quantity)}
                        onChangeText={(val) => {
                          const q = Number(val) || 0;
                          handleUpdateEntry(entry.id, { quantity: q, totalAmount: q * entry.unitPrice });
                        }}
                        keyboardType="numeric"
                        style={[styles.input, { flex: 1 }]}
                      />
                      <TextInput
                        value={entry.unit}
                        onChangeText={(val) => handleUpdateEntry(entry.id, { unit: val })}
                        style={[styles.input, { width: 50 }]}
                      />
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Unit Price (₹)</Text>
                    <TextInput
                      value={String(entry.unitPrice)}
                      onChangeText={(val) => {
                        const p = Number(val) || 0;
                        handleUpdateEntry(entry.id, { unitPrice: p, totalAmount: entry.quantity * p });
                      }}
                      keyboardType="numeric"
                      style={styles.input}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.lbl}>Total (₹)</Text>
                    <TextInput
                      value={String(entry.totalAmount)}
                      onChangeText={(val) => handleUpdateEntry(entry.id, { totalAmount: Number(val) || 0 })}
                      keyboardType="numeric"
                      style={[styles.input, { fontFamily: Fonts.sansBold, color: Colors.darkGreen }]}
                    />
                  </View>
                </View>
              </View>
            ))}

            <Button
              title={isImported ? 'Confirmed & Imported Successfully' : 'Confirm & Import'}
              variant="primary"
              fullWidth
              disabled={isImported}
              onPress={handleConfirmAndImport}
              style={{ marginTop: 8 }}
            />
          </View>
        )}

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { padding: 18, paddingBottom: 40, gap: 16 },
  card: {
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 16,
    gap: 12,
  },
  stepKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Colors.goldLight },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.ink, marginTop: 2 },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, lineHeight: 17 },
  previewBox: {
    height: 200,
    borderRadius: Radii.md,
    overflow: 'hidden',
    backgroundColor: Colors.creamDark,
    position: 'relative',
  },
  previewImg: { width: '100%', height: '100%' },
  badgeOverlay: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.darkGreen,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  badgeText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.white },
  btnRow: { flexDirection: 'row', gap: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  entryBox: {
    backgroundColor: Colors.creamWarm,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 12,
    gap: 8,
  },
  entryTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gridRow: { flexDirection: 'row', gap: 8 },
  lbl: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.muted, marginBottom: 2 },
  input: {
    height: 38,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    backgroundColor: Colors.white,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Colors.ink,
  },
});
