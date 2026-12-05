import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Image } from 'expo-image';
import { Colors, Radii } from '@/constants/theme';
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
    <View style={styles.root}>
      <TopBar title="Andhra Avakaya Story" showBack />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={AVAKAYA_STORY_IMAGES.process}
          style={styles.processImage}
          contentFit="contain"
          accessibilityLabel="Illustrated Andhra Avakaya making process from mango trees to home delivery"
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
  processImage: {
    width: '100%',
    aspectRatio: 768 / 1146,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
  },
});
