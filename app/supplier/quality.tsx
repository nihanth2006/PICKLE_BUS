import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { translateStatus, useTranslation } from '@/lib/i18n';

export default function SupplierQualityScreen() {
  const { t } = useTranslation();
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
      showToast(t('supplier.quality.errMissingFields'));
      return;
    }
    addQualityRecord(ingName.trim(), lotId.trim(), notes.trim());
    setModalOpen(false);
  };

  return (
    <BurgundyCanvas>
      <View style={styles.root}>
        <TopBar title={t('supplier.screens.quality')} showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <View style={styles.sumCard}>
              <FrostedBackdrop />
              <Text style={[styles.sumVal, { color: Burgundy.mintText }]}>{accepted}</Text>
              <Text style={styles.sumLbl}>{t('supplier.quality.accepted')}</Text>
            </View>
            <View style={styles.sumCard}>
              <FrostedBackdrop />
              <Text style={[styles.sumVal, { color: Burgundy.goldLight }]}>{reviewDue}</Text>
              <Text style={styles.sumLbl}>{t('supplier.quality.reviewDue')}</Text>
            </View>
            <View style={styles.sumCard}>
              <FrostedBackdrop />
              <Text style={[styles.sumVal, { color: Burgundy.redText }]}>{issues}</Text>
              <Text style={styles.sumLbl}>{t('supplier.quality.openIssues')}</Text>
            </View>
          </View>

          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder={t('supplier.quality.searchPlaceholder')}
          />

          <Button
            title={t('supplier.quality.logQaBtn')}
            variant="secondary"
            fullWidth
            leftIcon={<Ionicons name="shield-checkmark-outline" size={17} color={Burgundy.cream} />}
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
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <Image source={{ uri: rec.image }} style={styles.img} contentFit="cover" />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.title}>{rec.ingredientName}</Text>
                    <StatusBadge label={translateStatus(rec.status)} tone={tone} />
                  </View>
                  <Text style={styles.cert}>{rec.certificateNo}</Text>
                  <Text style={styles.meta}>
                    {t('supplier.quality.lotMoistureLine', {
                      lot: rec.lotId,
                      pct: rec.moisturePct,
                    })}
                  </Text>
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
              <FrostedBackdrop variant="elevated" intensity={38} />
              <Text style={styles.modalTitle}>{t('supplier.quality.newQaModalTitle')}</Text>
              <TextInput
                value={ingName}
                onChangeText={setIngName}
                placeholder={t('supplier.quality.ingNamePlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
              <TextInput
                value={lotId}
                onChangeText={setLotId}
                placeholder={t('supplier.quality.lotIdPlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder={t('supplier.quality.findingsPlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                multiline
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
              />
              <Button title={t('supplier.quality.saveQaBtn')} fullWidth onPress={handleAdd} />
            </Pressable>
          </Pressable>
        </Modal>
      </View>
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
  summaryRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  sumCard: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
    ...WebGlassStyle.card(18),
  },
  sumVal: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  sumLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 8,
    ...WebGlassStyle.card(20),
  },
  pressed: { opacity: 0.9 },
  cardTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  img: { width: 52, height: 52, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream, flex: 1 },
  cert: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  grade: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Burgundy.creamSoft,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 8,
    borderRadius: Radii.sm,
    overflow: 'hidden',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(18,4,3,0.72)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderTopWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    ...WebGlassStyle.elevated(28),
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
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
