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
import { Burgundy, Fonts, WebGlassStyle } from '@/constants/theme';
import { IMAGES } from '@/data/mock/pickleData';
import { BrandMark } from '@/components/common/BrandMark';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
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
      router.replace('/auth/login');
    } else {
      router.replace('/onboarding');
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <View
        style={[
          styles.container,
          { paddingTop: Math.max(insets.top, 20) + 24, paddingBottom: Math.max(insets.bottom, 24) },
        ]}
      >
        <View style={styles.orbitWrap}>
          <FrostedBackdrop variant="elevated" intensity={22} />
          <View style={styles.orbitInnerRing} />
          <Image source={{ uri: IMAGES.pickle }} style={styles.orbitImage} contentFit="cover" />
          <View style={[styles.emojiBadge, styles.emojiMango]}>
            <FrostedBackdrop variant="pill" intensity={20} />
            <Text style={styles.emojiText}>🥭</Text>
          </View>
          <View style={[styles.emojiBadge, styles.emojiChilli]}>
            <FrostedBackdrop variant="pill" intensity={20} />
            <Text style={styles.emojiText}>🌶️</Text>
          </View>
          <View style={[styles.emojiBadge, styles.emojiLeaf]}>
            <FrostedBackdrop variant="pill" intensity={20} />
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
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  orbitWrap: {
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    backgroundColor: 'rgba(104, 22, 18, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 30,
    position: 'relative',
    ...WebGlassStyle.card(18),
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
    borderColor: Burgundy.glassBorderStrong,
  },
  orbitImage: {
    width: 158,
    height: 158,
    borderRadius: 79,
    borderWidth: 6,
    borderColor: Burgundy.goldSoft,
  },
  emojiBadge: {
    position: 'absolute',
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(16),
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
    fontSize: 38,
    lineHeight: 42,
    color: Burgundy.cream,
    textAlign: 'center',
    marginTop: 18,
    marginBottom: 10,
  },
  titleAccent: {
    color: Burgundy.goldLight,
    fontFamily: Fonts.serifItalic,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamSoft,
    textAlign: 'center',
  },
  progressTrack: {
    width: 54,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 243, 223, 0.2)',
    overflow: 'hidden',
    marginVertical: 22,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Burgundy.gold,
    borderRadius: 2,
  },
  cta: {
    minWidth: 200,
  },
  footer: {
    marginTop: 14,
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: Burgundy.creamMuted,
    textAlign: 'center',
  },
});
