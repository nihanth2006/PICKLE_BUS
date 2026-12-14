import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation } from '@/lib/i18n';
import { TasteIngredient, TasteProfile } from '@/types';

export default function CustomerTasteMatcherScreen() {
  const router = useRouter();
  const language = useAppStore((s) => s.language);
  const tasteProfile = useAppStore((s) => s.tasteProfile);
  const saveTasteProfile = useAppStore((s) => s.saveTasteProfile);
  const showToast = useAppStore((s) => s.showToast);
  const { t } = useTranslation();

  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<TasteProfile>(tasteProfile);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const QUESTIONS = [
    {
      key: 'heatLevel' as const,
      emoji: '🌶️',
      bannerImage: '/assets/aistudio/Spicy_Chili_Surprise_Banner_8155abb2.png',
      title: t('customer.taste.questions.heatLevel.title', 'How much heat makes you happy?'),
      subtitle: t('customer.taste.questions.heatLevel.subtitle', 'Choose the level you usually enjoy. You can update this later.'),
      options: [
        { label: t('customer.taste.questions.heatLevel.options.Mild.label', 'Mild'), desc: t('customer.taste.questions.heatLevel.options.Mild.desc', 'A gentle warmth') },
        { label: t('customer.taste.questions.heatLevel.options.Medium.label', 'Medium'), desc: t('customer.taste.questions.heatLevel.options.Medium.desc', 'A noticeable kick') },
        { label: t('customer.taste.questions.heatLevel.options.Spicy.label', 'Spicy'), desc: t('customer.taste.questions.heatLevel.options.Spicy.desc', 'Bold and fiery') },
        { label: t('customer.taste.questions.heatLevel.options.Extra spicy.label', 'Extra spicy'), desc: t('customer.taste.questions.heatLevel.options.Extra spicy.desc', 'Bring the heat') },
      ],
    },
    {
      key: 'tanginess' as const,
      emoji: '🍋',
      bannerImage: '/assets/aistudio/Tangy_Lemon_Delight_b5fb0438.png',
      title: t('customer.taste.questions.tanginess.title', 'What level of tanginess do you prefer?'),
      subtitle: t('customer.taste.questions.tanginess.subtitle', 'From mellow sun-cured fruit to crisp sour punch.'),
      options: [
        { label: t('customer.taste.questions.tanginess.options.Mildly tangy.label', 'Mildly tangy'), desc: t('customer.taste.questions.tanginess.options.Mildly tangy.desc', 'Soft & mellow finish') },
        { label: t('customer.taste.questions.tanginess.options.Balanced.label', 'Balanced'), desc: t('customer.taste.questions.tanginess.options.Balanced.desc', 'Equal spice and tang') },
        { label: t('customer.taste.questions.tanginess.options.Sharp & sour.label', 'Sharp & sour'), desc: t('customer.taste.questions.tanginess.options.Sharp & sour.desc', 'Authentic lip-smacking zing') },
      ],
    },
    {
      key: 'oilBase' as const,
      emoji: '🫙',
      bannerImage: '/assets/aistudio/Traditional_Oils_Tastefully_Presented_f06c3628.png',
      title: t('customer.taste.questions.oilBase.title', 'Preferred traditional oil base?'),
      subtitle: t('customer.taste.questions.oilBase.subtitle', 'Regional recipes use distinct cold-pressed oils.'),
      options: [
        { label: t('customer.taste.questions.oilBase.options.Sesame oil.label', 'Sesame oil'), desc: t('customer.taste.questions.oilBase.options.Sesame oil.desc', 'Classic Andhra Avakaya richness') },
        { label: t('customer.taste.questions.oilBase.options.Groundnut oil.label', 'Groundnut oil'), desc: t('customer.taste.questions.oilBase.options.Groundnut oil.desc', 'Light, nutty everyday aroma') },
        { label: t('customer.taste.questions.oilBase.options.Mustard oil.label', 'Mustard oil'), desc: t('customer.taste.questions.oilBase.options.Mustard oil.desc', 'Pungent North Indian style') },
      ],
    },
    {
      key: 'favouriteBase' as const,
      emoji: '🥭',
      bannerImage: '/assets/aistudio/Which_Pickle_Should_I_Choose__bb8799ea.png',
      title: t('customer.taste.questions.favouriteBase.title', 'Which hero ingredients sound best?'),
      subtitle: t('customer.taste.questions.favouriteBase.subtitle', 'Choose one or more bases you enjoy in daily meals.'),
      options: [
        { label: t('customer.taste.questions.favouriteBase.options.Mango.label', 'Mango'), desc: t('customer.taste.questions.favouriteBase.options.Mango.desc', 'Raw Totapuri pieces') },
        { label: t('customer.taste.questions.favouriteBase.options.Gongura.label', 'Gongura'), desc: t('customer.taste.questions.favouriteBase.options.Gongura.desc', 'Red-stem sorrel leaves') },
        { label: t('customer.taste.questions.favouriteBase.options.Lemon.label', 'Lemon'), desc: t('customer.taste.questions.favouriteBase.options.Lemon.desc', 'Sun-matured Kagzi nimbu') },
        { label: t('customer.taste.questions.favouriteBase.options.Amla.label', 'Amla'), desc: t('customer.taste.questions.favouriteBase.options.Amla.desc', 'Whole Indian gooseberry') },
        { label: t('customer.taste.questions.favouriteBase.options.Chilli.label', 'Chilli'), desc: t('customer.taste.questions.favouriteBase.options.Chilli.desc', 'A bold, fiery classic') },
        { label: t('customer.taste.questions.favouriteBase.options.Tomato.label', 'Tomato'), desc: t('customer.taste.questions.favouriteBase.options.Tomato.desc', 'Sun-dried country tomato') },
      ],
    },
    {
      key: 'garlicPreference' as const,
      emoji: '🧄',
      bannerImage: '/assets/aistudio/Choose_Garlic_or_Not__c5a458f7.png',
      bannerFit: 'contain' as const,
      title: t('customer.taste.questions.garlicPreference.title', 'How about crushed garlic?'),
      subtitle: t('customer.taste.questions.garlicPreference.subtitle', 'Choose whether you enjoy garlic tempering.'),
      options: [
        { label: t('customer.taste.questions.garlicPreference.options.With garlic.label', 'With garlic'), desc: t('customer.taste.questions.garlicPreference.options.With garlic.desc', 'Rich, aromatic tadka') },
        { label: t('customer.taste.questions.garlicPreference.options.No garlic / Jain.label', 'No garlic / Jain'), desc: t('customer.taste.questions.garlicPreference.options.No garlic / Jain.desc', 'Pure spice & hing finish') },
      ],
    },
    {
      key: 'jarSize' as const,
      emoji: '📦',
      bannerImage: '/assets/aistudio/Which_Jar_Size_Should_You_Choose__fe4cf985.png',
      title: t('customer.taste.questions.jarSize.title', 'Usual household jar size?'),
      subtitle: t('customer.taste.questions.jarSize.subtitle', 'Helps us highlight your best value pack.'),
      options: [
        { label: t('customer.taste.questions.jarSize.options.250 g.label', '250 g'), desc: t('customer.taste.questions.jarSize.options.250 g.desc', 'Trial & single-person jar') },
        { label: t('customer.taste.questions.jarSize.options.500 g.label', '500 g'), desc: t('customer.taste.questions.jarSize.options.500 g.desc', 'Family favourite') },
        { label: t('customer.taste.questions.jarSize.options.1 kg.label', '1 kg'), desc: t('customer.taste.questions.jarSize.options.1 kg.desc', 'Pantry stock-up pack') },
      ],
    },
  ];

  const q = QUESTIONS[step] || QUESTIONS[0];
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
      showToast(t('customer.taste.chooseHero', 'Choose at least one hero ingredient.'));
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
        const message = result.error ?? t('customer.taste.saveError', 'Unable to save your taste preferences.');
        setSaveError(message);
        showToast(message);
        return;
      }
      router.push('/customer/taste-results');
    }
  };

  return (
    <NewCustomerThemeCanvas variant="taste">
      <TopBar title={t('customer.taste.title', 'Taste matcher')} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.progressCard}>
          <View style={styles.progressRow}>
            <Text style={styles.progressKicker}>{t('customer.taste.kicker', 'YOUR TASTE PROFILE')}</Text>
            <Text style={styles.progressCount}>
              {t('customer.taste.progressCount', '{{current}} of {{total}}', { current: step + 1, total: QUESTIONS.length })}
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
        </View>

        <View
          style={[
            styles.visualBox,
            'bannerImage' in q && q.bannerImage ? styles.visualBoxBanner : styles.visualBoxEmoji,
            WebGlassStyle.elevated(24),
          ]}
          testID="taste-question-visual"
        >
          {'bannerImage' in q && q.bannerImage ? (
            <Image
              source={{ uri: q.bannerImage }}
              style={styles.visualBannerImage}
              contentFit="contain"
              accessibilityLabel={q.title}
            />
          ) : (
            <>
              <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.26} />
              <Text style={styles.visualEmoji}>{q.emoji}</Text>
              <Text style={styles.visualStar}>✦</Text>
            </>
          )}
        </View>

        <View style={styles.questionHeaderCard}>
          <Text style={styles.title}>{q.title}</Text>
          <Text style={styles.subtitle}>{q.subtitle}</Text>
        </View>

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
                title={t('customer.taste.previous', 'Previous')}
                variant="secondary"
                onPress={() => setStep(step - 1)}
              />
            </View>
          )}
          <View style={styles.nextBtn}>
            <Button
              title={
                saving
                  ? t('customer.taste.saving', 'Saving preferences...')
                  : step === QUESTIONS.length - 1
                    ? t('customer.taste.showMatches', 'Show my matches')
                    : t('customer.taste.nextQuestion', 'Next question')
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
          {t('customer.taste.disclaimer', 'Suggestions are preference-based and do not guarantee an identical taste experience.')}
        </Text>
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 18, paddingBottom: 118 },
  progressCard: {
    marginTop: 12,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  progressKicker: { fontFamily: Fonts.sansBold, fontSize: 10, color: CustomerThemePalette.leafGreen, letterSpacing: 0.8 },
  progressCount: { fontFamily: Fonts.sansBold, fontSize: 11, color: CustomerThemePalette.ink },
  track: {
    height: 6,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: '#10B981' },
  visualBox: {
    borderRadius: Radii.xxl,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
    position: 'relative',
    overflow: 'hidden',
  },
  visualBoxEmoji: {
    height: 132,
  },
  visualBoxBanner: {
    width: '100%',
    aspectRatio: 3,
  },
  visualBannerImage: {
    width: '100%',
    height: '100%',
  },
  visualEmoji: { fontSize: 54 },
  visualStar: { position: 'absolute', right: 64, top: 22, fontSize: 20, color: Burgundy.gold },
  questionHeaderCard: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    lineHeight: 28,
    color: CustomerThemePalette.ink,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: CustomerThemePalette.inkMuted,
    textAlign: 'center',
    marginTop: 5,
  },
  optionsList: { gap: 9, marginBottom: 18 },
  optionCard: {
    minHeight: 62,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.lg,
    backgroundColor: CustomerThemePalette.cardSurface,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  optionSelected: {
    borderWidth: 1.5,
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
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
    fontSize: 10.5,
    color: CustomerThemePalette.inkMuted,
    backgroundColor: CustomerThemePalette.sectionSurface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    overflow: 'hidden',
  },
  error: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.redText,
  },
});
