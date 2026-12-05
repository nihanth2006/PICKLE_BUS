import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <View style={styles.root}>
      <TopBar title="Taste matcher" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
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

        <View style={styles.visualBox}>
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
                style={[styles.optionCard, selected && styles.optionSelected]}
              >
                <View style={styles.optCopy}>
                  <Text style={styles.optLabel}>{opt.label}</Text>
                  <Text style={styles.optDesc}>{opt.desc}</Text>
                </View>
                {selected && (
                  <View style={styles.checkCircle}>
                    <Ionicons name="checkmark" size={14} color={Colors.white} />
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

        {saving && <ActivityIndicator color={Colors.primaryGreen} style={{ marginTop: 10 }} />}
        {saveError && <Text style={styles.error}>{saveError}</Text>}
        <Text style={styles.note}>
          Suggestions are preference-based and do not guarantee an identical taste experience.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 20, paddingBottom: 34 },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 8,
  },
  progressKicker: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.muted, letterSpacing: 0.8 },
  progressCount: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.ink },
  track: { height: 4, backgroundColor: Colors.line, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.turmericYellow },
  visualBox: {
    height: 130,
    borderRadius: Radii.xxl,
    backgroundColor: '#F1E4C5',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 20,
    position: 'relative',
  },
  visualEmoji: { fontSize: 58 },
  visualStar: { position: 'absolute', right: 72, top: 24, fontSize: 20, color: Colors.chiliRed },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 28,
    lineHeight: 32,
    color: Colors.ink,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 18,
  },
  optionsList: { gap: 9, marginBottom: 20 },
  optionCard: {
    minHeight: 62,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionSelected: {
    borderWidth: 2,
    borderColor: Colors.primaryGreen,
    backgroundColor: Colors.paleGreen,
  },
  optCopy: { flex: 1, gap: 2 },
  optLabel: { fontFamily: Fonts.serif, fontSize: 17, color: Colors.ink },
  optDesc: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.primaryGreen,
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
    color: Colors.muted,
  },
  error: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.chiliRedDark,
  },
});
