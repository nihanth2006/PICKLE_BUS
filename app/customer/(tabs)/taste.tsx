import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { TasteIngredient, TasteProfile } from '@/types';

const QUESTIONS: {
  key: keyof TasteProfile;
  emoji: string;
  title: string;
  subtitle: string;
  options: { label: string; desc: string }[];
}[] = [
  {
    key: 'heatLevel',
    emoji: '🌶️',
    title: 'How much heat makes you happy?',
    subtitle: 'Choose the level you usually enjoy. You can update this later.',
    options: [
      { label: 'Mild', desc: 'A gentle warmth' },
      { label: 'Medium', desc: 'A noticeable kick' },
      { label: 'Spicy', desc: 'Bold and fiery' },
      { label: 'Extra spicy', desc: 'Bring the heat' },
    ],
  },
  {
    key: 'tanginess',
    emoji: '🍋',
    title: 'What level of tanginess do you prefer?',
    subtitle: 'From mellow sun-cured fruit to crisp sour punch.',
    options: [
      { label: 'Mildly tangy', desc: 'Soft & mellow finish' },
      { label: 'Balanced', desc: 'Equal spice and tang' },
      { label: 'Sharp & sour', desc: 'Authentic lip-smacking zing' },
    ],
  },
  {
    key: 'oilBase',
    emoji: '🫙',
    title: 'Preferred traditional oil base?',
    subtitle: 'Regional recipes use distinct cold-pressed oils.',
    options: [
      { label: 'Sesame oil', desc: 'Classic Andhra Avakaya richness' },
      { label: 'Groundnut oil', desc: 'Light, nutty everyday aroma' },
      { label: 'Mustard oil', desc: 'Pungent North Indian style' },
    ],
  },
  {
    key: 'favouriteBase',
    emoji: '🥭',
    title: 'Which hero ingredients sound best?',
    subtitle: 'Choose one or more bases you enjoy in daily meals.',
    options: [
      { label: 'Mango', desc: 'Raw Totapuri pieces' },
      { label: 'Gongura', desc: 'Red-stem sorrel leaves' },
      { label: 'Lemon', desc: 'Sun-matured Kagzi nimbu' },
      { label: 'Amla', desc: 'Whole Indian gooseberry' },
      { label: 'Chilli', desc: 'A bold, fiery classic' },
      { label: 'Tomato', desc: 'Sun-dried country tomato' },
    ],
  },
  {
    key: 'garlicPreference',
    emoji: '🧄',
    title: 'How about crushed garlic?',
    subtitle: 'Choose whether you enjoy garlic tempering.',
    options: [
      { label: 'With garlic', desc: 'Rich, aromatic tadka' },
      { label: 'No garlic / Jain', desc: 'Pure spice & hing finish' },
    ],
  },
  {
    key: 'jarSize',
    emoji: '📦',
    title: 'Usual household jar size?',
    subtitle: 'Helps us highlight your best value pack.',
    options: [
      { label: '250 g', desc: 'Trial & single-person jar' },
      { label: '500 g', desc: 'Family favourite' },
      { label: '1 kg', desc: 'Pantry stock-up pack' },
    ],
  },
];

export default function CustomerTasteMatcherScreen() {
  const router = useRouter();
  const tasteProfile = useAppStore((s) => s.tasteProfile);
  const saveTasteProfile = useAppStore((s) => s.saveTasteProfile);
  const showToast = useAppStore((s) => s.showToast);

  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<TasteProfile>(tasteProfile);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const q = QUESTIONS[step];
  const currentVal = draft[q.key];

  const handleSelect = (val: string) => {
    if (q.key === 'favouriteBase') {
      const ingredient = val as TasteIngredient;
      setDraft((prev) => ({
        ...prev,
        favouriteBase: prev.favouriteBase.includes(ingredient)
          ? prev.favouriteBase.filter((base) => base !== ingredient)
          : [...prev.favouriteBase, ingredient],
      }));
      return;
    }
    setDraft((prev) => ({ ...prev, [q.key]: val }));
  };

  const handleNext = async () => {
    if (q.key === 'favouriteBase' && draft.favouriteBase.length === 0) {
      showToast('Choose at least one hero ingredient.');
      return;
    }
    if (step < QUESTIONS.length - 1) {
      setStep(step + 1);
    } else {
      setSaving(true);
      setSaveError(null);
      const result = await saveTasteProfile(draft);
      setSaving(false);
      if (!result.ok) {
        const message = result.error ?? 'Unable to save your taste preferences.';
        setSaveError(message);
        showToast(message);
        return;
      }
      router.push('/customer/taste-results');
    }
  };

  return (
    <BurgundyCanvas themeKey="taste">
      <TopBar title="Taste matcher" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.progressRow}>
          <Text style={styles.progressKicker}>YOUR TASTE PROFILE</Text>
          <Text style={styles.progressCount}>
            {step + 1} of {QUESTIONS.length}
          </Text>
        </View>
        <View style={styles.track}>
          <View
            style={[
              styles.fill,
              { width: `${Math.round(((step + 1) / QUESTIONS.length) * 100)}%` },
            ]}
          />
        </View>

        <View style={[styles.visualBox, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.26} />
          <Text style={styles.visualEmoji}>{q.emoji}</Text>
          <Text style={styles.visualStar}>✦</Text>
        </View>

        <Text style={styles.title}>{q.title}</Text>
        <Text style={styles.subtitle}>{q.subtitle}</Text>

        <View style={styles.optionsList}>
          {q.options.map((opt) => {
            const selected =
              q.key === 'favouriteBase'
                ? draft.favouriteBase.some((base) => base === opt.label)
                : currentVal === opt.label;
            return (
              <Pressable
                key={opt.label}
                onPress={() => handleSelect(opt.label)}
                style={[
                  styles.optionCard,
                  WebGlassStyle.card(20),
                  selected && styles.optionSelected,
                ]}
              >
                <FrostedBackdrop
                  intensity={selected ? 28 : 22}
                  variant={selected ? 'elevated' : 'default'}
                  highlightOpacity={selected ? 0.26 : 0.18}
                />
                <View style={styles.optCopy}>
                  <Text style={styles.optLabel}>{opt.label}</Text>
                  <Text style={styles.optDesc}>{opt.desc}</Text>
                </View>
                {selected && (
                  <View style={styles.checkCircle}>
                    <Ionicons name="checkmark" size={14} color={Burgundy.creamBtnText} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.btnRow}>
          {step > 0 && (
            <View style={styles.backBtn}>
              <Button
                title="Previous"
                variant="secondary"
                onPress={() => setStep(step - 1)}
              />
            </View>
          )}
          <View style={styles.nextBtn}>
            <Button
              title={
                saving
                  ? 'Saving preferences...'
                  : step === QUESTIONS.length - 1
                    ? 'Show my matches'
                    : 'Next question'
              }
              fullWidth
              disabled={saving}
              loading={saving}
              onPress={() => void handleNext()}
            />
          </View>
        </View>

        {saving && <ActivityIndicator color={Burgundy.goldLight} style={{ marginTop: 10 }} />}
        {saveError && <Text style={styles.error}>{saveError}</Text>}
        <Text style={styles.note}>
          Suggestions are preference-based and do not guarantee an identical taste experience.
        </Text>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 18, paddingBottom: 118 },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 8,
  },
  progressKicker: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight, letterSpacing: 0.8 },
  progressCount: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  track: {
    height: 5,
    backgroundColor: 'rgba(255, 243, 223, 0.14)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: Burgundy.gold },
  visualBox: {
    height: 122,
    borderRadius: Radii.xxl,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 18,
    position: 'relative',
    overflow: 'hidden',
  },
  visualEmoji: { fontSize: 54 },
  visualStar: { position: 'absolute', right: 64, top: 22, fontSize: 20, color: Burgundy.gold },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 26,
    lineHeight: 30,
    color: Burgundy.cream,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamSoft,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 18,
  },
  optionsList: { gap: 9, marginBottom: 20 },
  optionCard: {
    minHeight: 62,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    backgroundColor: Burgundy.glass,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  optionSelected: {
    borderWidth: 1.5,
    borderColor: Burgundy.goldLight,
    backgroundColor: 'rgba(182, 28, 30, 0.44)',
  },
  optCopy: { flex: 1, gap: 2 },
  optLabel: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  optDesc: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Burgundy.creamBtnBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRow: { flexDirection: 'row', gap: 10 },
  backBtn: { flex: 0.7 },
  nextBtn: { flex: 1.3 },
  note: {
    marginTop: 14,
    textAlign: 'center',
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: Burgundy.creamMuted,
  },
  error: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.redText,
  },
});
