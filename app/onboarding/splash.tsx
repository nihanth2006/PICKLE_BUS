import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Colors, Fonts } from '@/constants/theme';
import { IMAGES } from '@/data/mock/pickleData';
import { BrandMark } from '@/components/common/BrandMark';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { TRANSLATIONS } from '@/constants/i18n';

export default function SplashScreenView() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useAppStore((s) => s.language);
  const hasCompletedOnboarding = useAppStore((s) => s.hasCompletedOnboarding);
  const progress = useSharedValue(0.25);

  useEffect(() => {
    progress.value = withRepeat(withTiming(1, { duration: 1800 }), -1, true);
  }, [progress]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.value * 100)}%`,
  }));

  const handleEnter = () => {
    if (hasCompletedOnboarding) {
      router.replace('/onboarding/role-select');
    } else {
      router.replace('/onboarding');
    }
  };

  return (
    <View
      style={[
        styles.container,
        { paddingTop: Math.max(insets.top, 20) + 24, paddingBottom: Math.max(insets.bottom, 24) },
      ]}
    >
      <View style={styles.orbitWrap}>
        <View style={styles.orbitInnerRing} />
        <Image source={{ uri: IMAGES.pickle }} style={styles.orbitImage} contentFit="cover" />
        <View style={[styles.emojiBadge, styles.emojiMango]}>
          <Text style={styles.emojiText}>🥭</Text>
        </View>
        <View style={[styles.emojiBadge, styles.emojiChilli]}>
          <Text style={styles.emojiText}>🌶️</Text>
        </View>
        <View style={[styles.emojiBadge, styles.emojiLeaf]}>
          <Text style={styles.emojiText}>🌿</Text>
        </View>
      </View>

      <BrandMark light />

      <Text style={styles.title}>
        మా ఇంటి పచ్చళ్ళు{'\n'}
        <Text style={styles.titleAccent}>MA INTI PACHALLU</Text>
      </Text>

      <Text style={styles.subtitle}>{TRANSLATIONS[language].tagline}</Text>

      <View style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, barStyle]} />
      </View>

      <Button
        title="Enter MA INTI PACHALLU"
        variant="turmeric"
        onPress={handleEnter}
        style={styles.cta}
      />

      <Text style={styles.footer}>
        Integrated customer, supplier and manufacturer ecosystem
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.darkGreen,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  orbitWrap: {
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 30,
    position: 'relative',
  },
  orbitInnerRing: {
    position: 'absolute',
    top: 20,
    left: 20,
    right: 20,
    bottom: 20,
    borderRadius: 100,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(240, 195, 93, 0.55)',
  },
  orbitImage: {
    width: 158,
    height: 158,
    borderRadius: 79,
    borderWidth: 6,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  emojiBadge: {
    position: 'absolute',
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiMango: {
    left: -6,
    top: 56,
  },
  emojiChilli: {
    right: 4,
    top: 18,
  },
  emojiLeaf: {
    right: 12,
    bottom: 12,
  },
  emojiText: {
    fontSize: 20,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 40,
    lineHeight: 42,
    color: Colors.white,
    textAlign: 'center',
    marginTop: 18,
    marginBottom: 10,
  },
  titleAccent: {
    color: Colors.goldLight,
    fontFamily: Fonts.serifItalic,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#CFDDD3',
    textAlign: 'center',
  },
  progressTrack: {
    width: 54,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    marginVertical: 22,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.turmericYellow,
    borderRadius: 2,
  },
  cta: {
    minWidth: 200,
  },
  footer: {
    marginTop: 14,
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#AEBFB3',
    textAlign: 'center',
  },
});
