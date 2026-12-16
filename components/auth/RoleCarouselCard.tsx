import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import type { RoleSlideDefinition } from '@/services/roleCarouselEngine';

interface RoleCarouselCardProps {
  slide: RoleSlideDefinition;
  width: number;
  height: number;
  isActive: boolean;
  onActivate: () => void;
  onContinue: () => void;
}

export function RoleCarouselCard({
  slide,
  width,
  height,
  isActive,
  onActivate,
  onContinue,
}: RoleCarouselCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const isCompact = height < 350;
  const photoHeight = Math.round(height * (isCompact ? 0.32 : 0.345));
  const isLongTitle = slide.title.length > 18;

  const cardSurface = (
    <View
      style={[
        styles.outerFrame,
        {
          width,
          height,
        },
        isActive ? styles.activeOuterFrame : styles.sideOuterFrame,
        isActive && Platform.OS === 'web'
          ? ({
              boxShadow:
                '0 0 22px rgba(74, 222, 128, 0.56), 0 0 8px rgba(187, 247, 208, 0.55), 0 18px 32px rgba(0, 0, 0, 0.52)',
            } as any)
          : undefined,
        !isActive && Platform.OS === 'web'
          ? ({
              boxShadow: '0 12px 24px rgba(0, 0, 0, 0.44)',
            } as any)
          : undefined,
      ]}
    >
      <LinearGradient
        colors={['#FFF9EE', '#FBECCF', '#F4DCBA']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.cardClip}
      >
        {/* Top Photographic Hero */}
        <View style={[styles.photoWrap, { height: photoHeight }]}>
          {!imgFailed ? (
            <Image
              source={{ uri: slide.imageUri }}
              style={styles.photo}
              contentFit="cover"
              transition={180}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <LinearGradient
              colors={[slide.fallbackGradient[0], slide.fallbackGradient[1]]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.photoFallback}
            >
              <Ionicons name={slide.iconName} size={46} color="rgba(255, 243, 223, 0.72)" />
            </LinearGradient>
          )}

          {/* Subtle golden top sheen */}
          <LinearGradient
            colors={['rgba(38, 13, 9, 0.16)', 'rgba(38, 13, 9, 0)']}
            style={styles.photoTopShade}
            pointerEvents="none"
          />

          {/* Soft cream blend transition into parchment body */}
          <LinearGradient
            colors={['rgba(255, 249, 238, 0)', 'rgba(255, 249, 238, 0.88)', '#FFF9EE']}
            locations={[0, 0.72, 1]}
            style={styles.photoBottomBlend}
            pointerEvents="none"
          />
        </View>

        {/* Cream Body */}
        <View style={[styles.body, isCompact && styles.bodyCompact]}>
          {/* Overlapping Floating Role Icon + Role Name + Badge */}
          <View style={[styles.headerRow, isCompact && styles.headerRowCompact]}>
            <View
              style={[
                styles.floatingIconBox,
                isCompact && styles.floatingIconBoxCompact,
                { backgroundColor: slide.iconBg },
              ]}
            >
              <Ionicons name={slide.iconName} size={isCompact ? 19 : 22} color={slide.iconColor} />
            </View>

            <View style={[styles.titleBlock, isCompact && styles.titleBlockCompact]}>
              <Text
                style={[
                  styles.roleTitle,
                  (isLongTitle || isCompact) && styles.roleTitleCompact,
                ]}
                numberOfLines={2}
              >
                {slide.title}
              </Text>
              <View
                style={[
                  styles.badgePill,
                  {
                    backgroundColor: slide.badgeBg,
                    borderColor: slide.badgeBorderColor,
                  },
                ]}
              >
                <Ionicons
                  name={slide.badgeIcon}
                  size={10}
                  color={slide.badgeTextColor}
                />
                <Text
                  style={[styles.badgeText, { color: slide.badgeTextColor }]}
                  numberOfLines={1}
                >
                  {slide.badge}
                </Text>
              </View>
            </View>
          </View>

          {/* Short Description */}
          <Text
            style={[styles.description, isCompact && styles.descriptionCompact]}
            numberOfLines={2}
          >
            {slide.description}
          </Text>

          {/* 3 Key Benefits */}
          <View style={[styles.featureList, isCompact && styles.featureListCompact]}>
            {slide.features.map((feat, idx) => (
              <View key={`${slide.id}-feat-${idx}`} style={styles.featureRow}>
                <View
                  style={[
                    styles.checkCircle,
                    { backgroundColor: slide.checkBg },
                  ]}
                >
                  <Ionicons name="checkmark" size={10} color={slide.checkColor} />
                </View>
                <Text
                  style={[styles.featureText, isCompact && styles.featureTextCompact]}
                  numberOfLines={2}
                >
                  {feat}
                </Text>
              </View>
            ))}
          </View>

          {/* Prominent Continue CTA */}
          <View style={styles.ctaWrap}>
            {isActive ? (
              <Pressable
                onPress={onContinue}
                accessibilityRole="button"
                accessibilityLabel={slide.ctaLabel}
                testID={`role-cta-${slide.id}`}
                style={({ pressed }) => [
                  styles.ctaBtn,
                  isCompact && styles.ctaBtnCompact,
                  {
                    backgroundColor: slide.ctaBg,
                    borderColor: slide.ctaBorderColor,
                  },
                  pressed && styles.ctaPressed,
                ]}
              >
                <Text
                  style={[styles.ctaText, isCompact && styles.ctaTextCompact, { color: slide.ctaTextColor }]}
                  numberOfLines={1}
                >
                  {slide.ctaLabel}
                </Text>
                <Ionicons
                  name="arrow-forward"
                  size={isCompact ? 13 : 15}
                  color={slide.ctaTextColor}
                />
              </Pressable>
            ) : (
              <View
                style={[
                  styles.ctaBtn,
                  isCompact && styles.ctaBtnCompact,
                  {
                    backgroundColor: slide.ctaBg,
                    borderColor: slide.ctaBorderColor,
                  },
                ]}
              >
                <Text
                  style={[styles.ctaText, isCompact && styles.ctaTextCompact, { color: slide.ctaTextColor }]}
                  numberOfLines={1}
                >
                  {slide.ctaLabel}
                </Text>
                <Ionicons
                  name="arrow-forward"
                  size={isCompact ? 13 : 15}
                  color={slide.ctaTextColor}
                />
              </View>
            )}
          </View>
        </View>
      </LinearGradient>
    </View>
  );

  // Side cards are tappable anywhere to smoothly glide into center focus
  if (!isActive) {
    return (
      <Pressable
        onPress={onActivate}
        accessibilityRole="button"
        accessibilityLabel={`Select ${slide.title}`}
        testID={`role-card-${slide.id}`}
        style={styles.sidePressable}
      >
        {cardSurface}
      </Pressable>
    );
  }

  return (
    <View testID={`role-card-${slide.id}`} accessible accessibilityLabel={`${slide.title} active card`}>
      {cardSurface}
    </View>
  );
}

const styles = StyleSheet.create({
  sidePressable: {
    borderRadius: 24,
  },
  outerFrame: {
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
  },
  activeOuterFrame: {
    borderWidth: 2,
    borderColor: '#4ADE80',
    shadowColor: '#4ADE80',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
  },
  sideOuterFrame: {
    borderWidth: 1.2,
    borderColor: 'rgba(134, 239, 172, 0.5)',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 4,
  },
  cardClip: {
    flex: 1,
    borderRadius: 22,
    overflow: 'hidden',
  },
  photoWrap: {
    width: '100%',
    position: 'relative',
    backgroundColor: '#FFFDF7',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  photoFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoTopShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 28,
  },
  photoBottomBlend: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 28,
  },
  body: {
    flex: 1,
    paddingHorizontal: 14,
    paddingBottom: 13,
    paddingTop: 2,
    justifyContent: 'space-between',
  },
  bodyCompact: {
    paddingHorizontal: 11,
    paddingBottom: 9,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: -18,
    marginBottom: 5,
  },
  headerRowCompact: {
    gap: 8,
    marginTop: -15,
    marginBottom: 3,
  },
  floatingIconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 5,
    flexShrink: 0,
  },
  floatingIconBoxCompact: {
    width: 38,
    height: 38,
    borderRadius: 11,
  },
  titleBlock: {
    flex: 1,
    paddingTop: 14,
    gap: 4,
  },
  titleBlockCompact: {
    paddingTop: 11,
    gap: 2,
  },
  roleTitle: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    lineHeight: 21,
    color: '#1F2937',
    letterSpacing: -0.2,
  },
  roleTitleCompact: {
    fontSize: 15.5,
    lineHeight: 18,
  },
  badgePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8.8,
    letterSpacing: 0.6,
  },
  description: {
    fontFamily: Fonts.sans,
    fontSize: 11.2,
    lineHeight: 15,
    color: '#4B5563',
    marginBottom: 6,
  },
  descriptionCompact: {
    fontSize: 10.3,
    lineHeight: 13.5,
    marginBottom: 4,
  },
  featureList: {
    gap: 5.5,
    marginBottom: 8,
  },
  featureListCompact: {
    gap: 3.5,
    marginBottom: 5,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  checkCircle: {
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  featureText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11.2,
    lineHeight: 14.8,
    color: '#1F2937',
  },
  featureTextCompact: {
    fontSize: 10.2,
    lineHeight: 13.4,
  },
  ctaWrap: {
    paddingTop: 2,
  },
  ctaBtn: {
    minHeight: 42,
    borderRadius: 999,
    borderWidth: 1.2,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 4,
  },
  ctaBtnCompact: {
    minHeight: 35,
    paddingHorizontal: 8,
    gap: 4,
  },
  ctaPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.985 }],
  },
  ctaText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.2,
    letterSpacing: 0.2,
  },
  ctaTextCompact: {
    fontSize: 10.4,
    letterSpacing: 0,
  },
});
