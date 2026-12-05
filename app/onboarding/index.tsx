import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { IMAGES } from '@/data/mock/pickleData';
import { BrandMark } from '@/components/common/BrandMark';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

const SLIDES = [
  {
    kicker: 'CUSTOMER EXPERIENCE',
    title: 'Authentic regional pickles, curated for your palate.',
    body: 'Discover small-batch Andhra Avakaya, Gongura, and Lemon pickles with transparent maker traceability.',
    image: IMAGES.pickle,
    tag: 'Verified Farm-to-Jar Origin',
  },
  {
    kicker: 'SUPPLIER & FPO NETWORK',
    title: 'Direct raw ingredient trade with clear lot records.',
    body: 'Manage Totapuri mango, Guntur chilli, and oil lots, respond to quotations, and track dispatches.',
    image: IMAGES.farmer,
    tag: 'Chittoor & Guntur Produce',
  },
  {
    kicker: 'MANUFACTURER INTELLIGENCE',
    title: 'Batch control, quality checks & cost clarity.',
    body: 'Validate recipe tolerances, compare FPO quotations, simulate jar margins, and review customer signals.',
    image: IMAGES.mango,
    tag: 'Production & Margin Tools',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const [index, setIndex] = useState(0);

  const slide = SLIDES[index];

  const handleNext = () => {
    if (index < SLIDES.length - 1) {
      setIndex(index + 1);
    } else {
      completeOnboarding();
      router.push('/onboarding/language');
    }
  };

  const handleSkip = () => {
    completeOnboarding();
    router.push('/onboarding/language');
  };

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={styles.heroWrap}>
        <Image source={{ uri: slide.image }} style={styles.heroImage} contentFit="cover" />
        <View style={styles.heroOverlay} />
        <View style={[styles.heroTop, { paddingTop: Math.max(insets.top, 14) + 8 }]}>
          <BrandMark light />
          <Pressable onPress={handleSkip} style={styles.skipBtn}>
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        </View>
        <View style={styles.tagPill}>
          <Ionicons name="leaf" size={12} color={Colors.primaryGreen} />
          <Text style={styles.tagText}>{slide.tag}</Text>
        </View>
      </View>

      <View style={styles.content}>
        <Text style={styles.kicker}>{slide.kicker}</Text>
        <Text style={styles.title}>{slide.title}</Text>
        <Text style={styles.body}>{slide.body}</Text>

        <View style={styles.dotsRow}>
          {SLIDES.map((_, i) => (
            <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>

        <View style={styles.actions}>
          <Button
            title={index === SLIDES.length - 1 ? 'Choose language' : 'Continue'}
            fullWidth
            onPress={handleNext}
          />
          <Button
            title="Select role directly"
            variant="ghost"
            fullWidth
            onPress={() => {
              completeOnboarding();
              router.push('/onboarding/role-select');
            }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.cream,
  },
  heroWrap: {
    height: '50%',
    minHeight: 330,
    position: 'relative',
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: 'hidden',
    backgroundColor: Colors.darkGreen,
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(16, 39, 27, 0.42)',
  },
  heroTop: {
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  skipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  skipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.white,
  },
  tagPill: {
    position: 'absolute',
    left: 22,
    bottom: 22,
    backgroundColor: '#FFFDEB',
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Colors.primaryGreen,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 26,
    alignItems: 'center',
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: Colors.primaryGreen,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 28,
    lineHeight: 32,
    color: Colors.darkGreen,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 10,
  },
  body: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 20,
    color: Colors.muted,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 20,
    marginBottom: 22,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.line,
  },
  dotActive: {
    width: 22,
    backgroundColor: Colors.primaryGreen,
  },
  actions: {
    width: '100%',
    gap: 8,
    marginTop: 'auto',
  },
});
