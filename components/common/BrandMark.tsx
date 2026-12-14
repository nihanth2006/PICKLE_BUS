import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { BrandPalette, Fonts } from '@/constants/theme';
import { IMAGES } from '@/data/mock/images';

interface BrandMarkProps {
  light?: boolean;
  size?: 'sm' | 'md';
  centered?: boolean;
}

export function BrandMark({ light = false, size = 'md', centered = false }: BrandMarkProps) {
  const isSmall = size === 'sm';
  return (
    <View style={[styles.row, centered && styles.centeredRow]}>
      <View
        style={[
          styles.jarFrame,
          isSmall && styles.jarFrameSm,
          light && styles.jarFrameLight,
        ]}
      >
        <Image
          source={{ uri: IMAGES.brandJar }}
          style={styles.jarImg}
          contentFit="cover"
        />
      </View>
      <View style={styles.textCol}>
        <Text
          style={[
            styles.teluguTitle,
            isSmall && styles.teluguTitleSm,
            light && styles.teluguTitleLight,
          ]}
          numberOfLines={1}
        >
          మా ఇంటి పచ్చళ్ళు
        </Text>
        <Text
          style={[
            styles.englishTitle,
            isSmall && styles.englishTitleSm,
            light && styles.englishTitleLight,
          ]}
          numberOfLines={1}
        >
          MA INTI PACHALLU
        </Text>
        <View style={styles.flourishRow}>
          <View style={[styles.flourishLine, light && styles.flourishLineLight]} />
          <View style={[styles.flourishDiamond, light && styles.flourishDiamondLight]} />
          <View style={[styles.flourishLine, light && styles.flourishLineLight]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  centeredRow: {
    justifyContent: 'center',
  },
  jarFrame: {
    width: 36,
    height: 36,
    borderRadius: 11,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: BrandPalette.emerald,
    backgroundColor: BrandPalette.warmCream,
  },
  jarFrameLight: {
    borderColor: 'rgba(255, 255, 255, 0.85)',
    backgroundColor: BrandPalette.white,
  },
  jarFrameSm: {
    width: 30,
    height: 30,
    borderRadius: 9,
  },
  jarImg: {
    width: '100%',
    height: '100%',
  },
  textCol: {
    alignItems: 'flex-start',
  },
  teluguTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: BrandPalette.emeraldDeep,
    letterSpacing: 0.2,
  },
  teluguTitleLight: {
    color: '#FFF2D9',
  },
  teluguTitleSm: {
    fontSize: 9,
  },
  englishTitle: {
    fontFamily: Fonts.serif,
    fontSize: 14,
    letterSpacing: 0.9,
    color: BrandPalette.darkText,
    lineHeight: 16,
  },
  englishTitleLight: {
    color: BrandPalette.white,
  },
  englishTitleSm: {
    fontSize: 12,
    lineHeight: 14,
  },
  flourishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    width: '100%',
  },
  flourishLine: {
    flex: 1,
    height: 1,
    backgroundColor: BrandPalette.emeraldBorder,
  },
  flourishLineLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  flourishDiamond: {
    width: 4,
    height: 4,
    backgroundColor: BrandPalette.emerald,
    transform: [{ rotate: '45deg' }],
  },
  flourishDiamondLight: {
    backgroundColor: BrandPalette.warmCream,
  },
});
