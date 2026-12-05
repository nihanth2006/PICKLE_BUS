import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function SupplierQualityScreen() {
  const router = useRouter();
  const records = useAppStore((s) => s.qualityRecords);
  const addQualityRecord = useAppStore((s) => s.addQualityRecord);
  const showToast = useAppStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [ingName, setIngName] = useState('Raw Mango');
  const [lotId, setLotId] = useState('LOT-MNG-2026-035');
  const [notes, setNotes] = useState('Moisture checked and grade A firmness confirmed.');

  const accepted = records.filter((r) => r.status === 'ACCEPTED').length;
  const reviewDue = records.filter((r) => r.status === 'REVIEW DUE').length;
  const issues = records.filter((r) => r.status === 'ISSUE').length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.ingredientName.toLowerCase().includes(q) ||
        r.lotId.toLowerCase().includes(q) ||
        r.certificateNo.toLowerCase().includes(q)
    );
  }, [records, query]);

  const handleAdd = () => {
    if (!ingName.trim() || !lotId.trim()) {
      showToast('Enter ingredient name and lot ID');
      return;
    }
    addQualityRecord(ingName.trim(), lotId.trim(), notes.trim());
    setModalOpen(false);
  };

  return (
    <View style={styles.root}>
      <TopBar title="Quality & Certificates" showBack avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryRow}>
          <View style={styles.sumCard}>
            <Text style={styles.sumVal}>{accepted}</Text>
            <Text style={styles.sumLbl}>Accepted</Text>
          </View>
          <View style={styles.sumCard}>
            <Text style={[styles.sumVal, { color: Colors.turmericText }]}>{reviewDue}</Text>
            <Text style={styles.sumLbl}>Review due</Text>
          </View>
          <View style={styles.sumCard}>
            <Text style={[styles.sumVal, { color: Colors.chiliRed }]}>{issues}</Text>
            <Text style={styles.sumLbl}>Open issues</Text>
          </View>
        </View>

        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search lot ID, ingredient or certificate..."
        />

        <Button
          title="Log new QA inspection"
          variant="secondary"
          fullWidth
          leftIcon={<Ionicons name="shield-checkmark-outline" size={17} color={Colors.primaryGreen} />}
          onPress={() => setModalOpen(true)}
          style={{ marginBottom: 14 }}
        />

        {filtered.map((rec) => {
          const tone =
            rec.status === 'ACCEPTED'
              ? 'green'
              : rec.status === 'REVIEW DUE'
              ? 'amber'
              : 'red';
          return (
            <Pressable
              key={rec.id}
              onPress={() => router.push(`/supplier/quality-certificates/${rec.id}` as any)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.cardTop}>
                <Image source={{ uri: rec.image }} style={styles.img} contentFit="cover" />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title}>{rec.ingredientName}</Text>
                    <StatusBadge label={rec.status} tone={tone} />
                  </View>
                  <Text style={styles.cert}>{rec.certificateNo}</Text>
                  <Text style={styles.meta}>Lot {rec.lotId} · Moisture {rec.moisturePct}</Text>
                </View>
              </View>
              <Text style={styles.grade}>{rec.gradeResult}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setModalOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>New lot QA inspection</Text>
            <TextInput
              value={ingName}
              onChangeText={setIngName}
              placeholder="Ingredient name"
              style={styles.input}
            />
            <TextInput
              value={lotId}
              onChangeText={setLotId}
              placeholder="Lot ID"
              style={styles.input}
            />
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Inspection findings"
              multiline
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
            />
            <Button title="Save QA record" fullWidth onPress={handleAdd} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  summaryRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  sumCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  sumVal: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.darkGreen },
  sumLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 8,
  },
  pressed: { opacity: 0.9 },
  cardTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  img: { width: 52, height: 52, borderRadius: Radii.md, backgroundColor: Colors.creamDark },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink, flex: 1 },
  cert: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  grade: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Colors.ink,
    backgroundColor: Colors.creamWarm,
    padding: 8,
    borderRadius: Radii.sm,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(23,62,41,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Colors.ink },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
});
