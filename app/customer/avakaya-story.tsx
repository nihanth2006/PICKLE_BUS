import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Image } from 'expo-image';
import { Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { AVAKAYA_STORY_IMAGES } from '@/data/mock/images';
import { TopBar } from '@/components/common/TopBar';

export default function AvakayaStoryScreen() {
  const scrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    const resetTimer = setTimeout(() => {
      scrollRef.current?.scrollTo({ x: 0, y: 0, animated: false });
    }, 100);

    return () => clearTimeout(resetTimer);
  }, []);

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <TopBar title="Andhra Avakaya Story" showBack />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.imageFrame}>
          <FrostedBackdrop />
          <Image
            source={AVAKAYA_STORY_IMAGES.process}
            style={styles.processImage}
            contentFit="contain"
            accessibilityLabel="Illustrated Andhra Avakaya making process from mango trees to home delivery"
          />
        </View>
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
  imageFrame: {
    position: 'relative',
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    padding: 8,
    overflow: 'hidden',
    ...WebGlassStyle.card(Radii.xl),
  },
  processImage: {
    width: '100%',
    aspectRatio: 768 / 1146,
    borderRadius: Radii.md,
  },
});
