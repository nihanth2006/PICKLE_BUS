import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Fonts } from '@/constants/theme';

interface BrandMarkProps {
  light?: boolean;
  size?: 'sm' | 'md';
}

export function BrandMark({ light = false, size = 'md' }: BrandMarkProps) {
  const isSmall = size === 'sm';
  return (
    <View style={styles.row}>
      <View style={styles.badgeWrap}>
        <View
          style={[
            styles.lidHandle,
            isSmall && styles.lidHandleSm,
          ]}
        />
        <View
          style={[
            styles.badge,
            isSmall && styles.badgeSm,
            light && styles.badgeLight,
          ]}
        >
          <Text
            style={[
              styles.badgeLetter,
              isSmall && styles.badgeLetterSm,
              light && styles.badgeLetterLight,
            ]}
          >
            M
          </Text>
        </View>
      </View>
      <View>
        <Text style={[styles.brandName, isSmall && styles.brandNameSm, light && styles.lightText]}>
          మా ఇంటి పచ్చళ్ళు
        </Text>
        <Text style={[styles.brandSub, light && styles.lightSub]}>
          MA INTI PACHALLU
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  badgeWrap: {
    alignItems: 'center',
    position: 'relative',
  },
  lidHandle: {
    width: 14,
    height: 5,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: Colors.turmericYellow,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    marginBottom: -1,
  },
  lidHandleSm: {
    width: 11,
    height: 4,
  },
  badge: {
    width: 34,
    height: 34,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 13,
    borderBottomRightRadius: 13,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeSm: {
    width: 28,
    height: 28,
  },
  badgeLight: {
    backgroundColor: Colors.white,
  },
  badgeLetter: {
    color: Colors.white,
    fontFamily: Fonts.serif,
    fontSize: 20,
    lineHeight: 22,
  },
  badgeLetterSm: {
    fontSize: 16,
    lineHeight: 18,
  },
  badgeLetterLight: {
    color: Colors.primaryGreen,
  },
  brandName: {
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    letterSpacing: -0.3,
    color: Colors.darkGreen,
  },
  brandNameSm: {
    fontSize: 13,
  },
  brandSub: {
    fontFamily: Fonts.sansBold,
    fontSize: 7,
    letterSpacing: 1.5,
    color: Colors.darkGreen,
    marginTop: 1,
  },
  lightText: {
    color: Colors.white,
  },
  lightSub: {
    color: Colors.goldLight,
  },
});
