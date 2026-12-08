import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Burgundy, Fonts } from '@/constants/theme';
import { IMAGES } from '@/data/mock/images';

interface BrandMarkProps {
  light?: boolean;
  size?: 'sm' | 'md';
  centered?: boolean;
}

export function BrandMark({ size = 'md', centered = false }: BrandMarkProps) {
  const isSmall = size === 'sm';
  return (
    <View style={[styles.row, centered && styles.centeredRow]}>
      <View style={[styles.jarFrame, isSmall && styles.jarFrameSm]}>
        <Image
          source={{ uri: IMAGES.brandJar }}
          style={styles.jarImg}
          contentFit="cover"
        />
      </View>
      <View style={styles.textCol}>
        <Text style={[styles.teluguTitle, isSmall && styles.teluguTitleSm]} numberOfLines={1}>
          మా ఇంటి పచ్చళ్ళు
        </Text>
        <Text style={[styles.englishTitle, isSmall && styles.englishTitleSm]} numberOfLines={1}>
          MA INTI PACHALLU
        </Text>
        <View style={styles.flourishRow}>
          <View style={styles.flourishLine} />
          <View style={styles.flourishDiamond} />
          <View style={styles.flourishLine} />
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
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.wineDeep,
    shadowColor: '#F2B53A',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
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
    color: Burgundy.cream,
    letterSpacing: 0.2,
  },
  teluguTitleSm: {
    fontSize: 9,
  },
  englishTitle: {
    fontFamily: Fonts.serif,
    fontSize: 14,
    letterSpacing: 0.9,
    color: Burgundy.goldLight,
    lineHeight: 16,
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
    backgroundColor: 'rgba(242, 181, 58, 0.48)',
  },
  flourishDiamond: {
    width: 4,
    height: 4,
    backgroundColor: Burgundy.gold,
    transform: [{ rotate: '45deg' }],
  },
});
