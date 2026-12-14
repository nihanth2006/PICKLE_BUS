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
  const photoHeight = Math.round(height * 0.345);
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
                '0 0 26px rgba(242, 181, 58, 0.56), 0 0 8px rgba(255, 226, 148, 0.55), 0 20px 36px rgba(0, 0, 0, 0.58)',
            } as any)
          : undefined,
        !isActive && Platform.OS === 'web'
          ? ({
              boxShadow: '0 14px 26px rgba(0, 0, 0, 0.48)',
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
        <View style={styles.body}>
          {/* Overlapping Floating Role Icon + Role Name + Badge */}
          <View style={styles.headerRow}>
            <View
              style={[
                styles.floatingIconBox,
                { backgroundColor: slide.iconBg },
              ]}
            >
              <Ionicons name={slide.iconName} size={22} color={slide.iconColor} />
            </View>

            <View style={styles.titleBlock}>
              <Text
                style={[styles.roleTitle, isLongTitle && styles.roleTitleCompact]}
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
          <Text style={styles.description} numberOfLines={2}>
            {slide.description}
          </Text>

          {/* 3 Key Benefits */}
          <View style={styles.featureList}>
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
                <Text style={styles.featureText} numberOfLines={2}>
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
                  {
                    backgroundColor: slide.ctaBg,
                    borderColor: slide.ctaBorderColor,
                  },
                  pressed && styles.ctaPressed,
                ]}
              >
                <Text
                  style={[styles.ctaText, { color: slide.ctaTextColor }]}
                  numberOfLines={1}
                >
                  {slide.ctaLabel}
                </Text>
                <Ionicons
                  name="arrow-forward"
                  size={15}
                  color={slide.ctaTextColor}
                />
              </Pressable>
            ) : (
              <View
                style={[
                  styles.ctaBtn,
                  {
                    backgroundColor: slide.ctaBg,
                    borderColor: slide.ctaBorderColor,
                  },
                ]}
              >
                <Text
                  style={[styles.ctaText, { color: slide.ctaTextColor }]}
                  numberOfLines={1}
                >
                  {slide.ctaLabel}
                </Text>
                <Ionicons
                  name="arrow-forward"
                  size={15}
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
    borderWidth: 2.2,
    borderColor: '#2563EB',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  sideOuterFrame: {
    borderWidth: 1.2,
    borderColor: '#D1D5DB',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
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
    backgroundColor: '#FFF2D9',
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: -18,
    marginBottom: 5,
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
  titleBlock: {
    flex: 1,
    paddingTop: 14,
    gap: 4,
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
  featureList: {
    gap: 5.5,
    marginBottom: 8,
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
  ctaPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.985 }],
  },
  ctaText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.2,
    letterSpacing: 0.2,
  },
});
