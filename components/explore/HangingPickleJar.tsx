import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Fonts } from '@/constants/theme';
import { getProductImageSource } from '@/data/mock/images';
import { getJarVisualProfile } from '@/services/exploreCarouselEngine';
import { CustomerProduct } from '@/types';

export const JAR_BASE_WIDTH = 136;
export const JAR_BASE_HEIGHT = 208;

interface HangingPickleJarProps {
  product: CustomerProduct;
  displayName: string;
  positionNumber: number;
  totalCount: number;
  isCenter: boolean;
  isHighlighted: boolean;
  onPress: () => void;
  showHook?: boolean;
  testID?: string;
}

/**
 * Photorealistic hanging glass pickle jar matching MA INTI PACHALLU packaging:
 * - Curved golden metal hook clasping over the rope + brass hanging ring + lid eyelet
 * - Brushed metallic golden screw lid with rim bevels
 * - Rounded transparent glass jar with natural pickle color fill, real pickle texture,
 *   warm oil meniscus, and curved specular glass reflections (zero baked-in logo leaks)
 * - Heritage green MA INTI PACHALLU arch crest + warm cream parchment label
 * - Crisp UI <Text> product name
 */
export const HangingPickleJar = React.memo(function HangingPickleJar({
  product,
  displayName,
  positionNumber,
  totalCount,
  isCenter,
  isHighlighted,
  onPress,
  showHook = true,
  testID,
}: HangingPickleJarProps) {
  const visual = getJarVisualProfile(product.name, product.category);
  const imageSource = getProductImageSource(product.image);

  const fontSize = displayName.length > 22 ? 9.5 : displayName.length > 16 ? 10.5 : 11.8;
  const lineHeight = displayName.length > 22 ? 11.5 : displayName.length > 16 ? 12.5 : 14;
  const isOutOfStock = product.isAvailable === false || product.manualOutOfStock === true;

  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${displayName}, ${positionNumber} of ${totalCount}`}
      style={({ pressed }) => [
        styles.root,
        pressed && styles.rootPressed,
      ]}
    >
      {/* Subtle golden aura glow behind center/highlighted jar */}
      {(isCenter || isHighlighted) && (
        <View
          pointerEvents="none"
          style={[
            styles.auraWrap,
            isHighlighted && styles.auraWrapStrong,
            Platform.OS === 'web' &&
              ({
                filter: isHighlighted ? 'blur(20px)' : 'blur(14px)',
              } as any),
          ]}
        >
          <LinearGradient
            colors={
              isHighlighted
                ? [
                    'rgba(255, 224, 122, 0.78)',
                    'rgba(244, 174, 52, 0.44)',
                    'rgba(218, 62, 28, 0.16)',
                    'rgba(0, 0, 0, 0)',
                  ]
                : [
                    'rgba(255, 214, 108, 0.48)',
                    'rgba(242, 166, 52, 0.22)',
                    'rgba(0, 0, 0, 0)',
                  ]
            }
            style={styles.auraCircle}
          />
        </View>
      )}

      {/* 1. Golden Metal Hook & Hanging Ring Assembly (clasps over the braided rope) */}
      {showHook && (
        <View style={styles.hookAssembly} pointerEvents="none">
          <View style={styles.hookTopArc}>
            <View style={styles.hookTopArcInner} />
          </View>
          <LinearGradient
            colors={['#7B4F12', '#F8DB84', '#C68D26']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.hookStem}
          />
          <View style={styles.hangingRingOuter}>
            <View style={styles.hangingRingInner} />
          </View>
          <LinearGradient
            colors={['#9E6B18', '#FFE496', '#A8711A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.lidEyelet}
          />
        </View>
      )}

      {/* 2. Brushed Metallic Golden Lid */}
      <View style={styles.lidWrap} pointerEvents="none">
        <LinearGradient
          colors={['#7A4D10', '#C99028', '#FFE89E', '#F4C450', '#B37A1A', '#643C0A']}
          locations={[0, 0.18, 0.36, 0.56, 0.82, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.lidBody}
        >
          <View style={styles.lidTopSpecular} />
          <View style={styles.lidGroove} />
          <LinearGradient
            colors={['rgba(0,0,0,0)', 'rgba(34, 14, 2, 0.54)']}
            style={styles.lidBottomShade}
          />
        </LinearGradient>
        <View style={styles.lidNeckShadow} />
      </View>

      {/* 3. Transparent Glass Neck */}
      <View style={styles.glassNeck} pointerEvents="none">
        <LinearGradient
          colors={['rgba(255,244,218,0.22)', visual.fillDeep, 'rgba(255,232,188,0.18)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.neckHighlight} />
      </View>

      {/* 4. Photorealistic Curved Glass Jar Body */}
      <View
        style={[
          styles.jarBody,
          {
            backgroundColor: visual.fillDeep,
            borderColor: isHighlighted
              ? 'rgba(255, 224, 130, 0.88)'
              : isCenter
              ? 'rgba(255, 228, 168, 0.62)'
              : 'rgba(255, 224, 174, 0.36)',
          },
          Platform.OS === 'web' &&
            ({
              boxShadow: isHighlighted
                ? '0 20px 36px rgba(10, 2, 2, 0.74), 0 0 28px rgba(248, 198, 76, 0.54)'
                : isCenter
                ? '0 16px 28px rgba(10, 2, 2, 0.68), 0 0 16px rgba(248, 198, 76, 0.26)'
                : '0 10px 18px rgba(10, 2, 2, 0.54)',
            } as any),
        ]}
      >
        {/* Base rich natural pickle-fill & spice oil gradient */}
        <LinearGradient
          pointerEvents="none"
          colors={[visual.fillMid, visual.fillDeep, visual.fillMid, visual.fillDeep]}
          locations={[0, 0.32, 0.72, 1]}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Real pickle photography tightly cropped into bottom pickle-fill zone (no baked-in logo leaks) */}
        <View style={styles.pickleTextureCrop} pointerEvents="none">
          <Image
            source={imageSource}
            style={styles.picklePhotoLower}
            contentFit="cover"
            transition={120}
          />
        </View>

        {/* Rich spiced oil shoulder meniscus & natural chunk highlights at top of jar */}
        <LinearGradient
          pointerEvents="none"
          colors={[
            visual.fillDeep,
            visual.fillMid,
            visual.oilGlow,
            'rgba(0, 0, 0, 0)',
          ]}
          locations={[0, 0.42, 0.78, 1]}
          style={styles.topOilShoulder}
        />

        {/* Subtle organic pickle chunk & spice texture pockets along shoulders and base */}
        <View pointerEvents="none" style={[styles.chunkBubble, styles.chunk1, { backgroundColor: visual.fillAccent }]} />
        <View pointerEvents="none" style={[styles.chunkBubble, styles.chunk2, { backgroundColor: visual.fillDeep }]} />
        <View pointerEvents="none" style={[styles.chunkBubble, styles.chunk3, { backgroundColor: visual.fillAccent }]} />
        <View pointerEvents="none" style={[styles.chunkBubble, styles.chunk4, { backgroundColor: visual.fillMid }]} />
        <View pointerEvents="none" style={[styles.chunkBubble, styles.chunk5, { backgroundColor: visual.fillAccent }]} />
        <View pointerEvents="none" style={[styles.chunkBubble, styles.chunk6, { backgroundColor: visual.fillDeep }]} />

        {/* Cylindrical edge shading for authentic 3D round glass depth */}
        <LinearGradient
          pointerEvents="none"
          colors={[
            'rgba(24, 4, 2, 0.62)',
            'rgba(24, 4, 2, 0.08)',
            'rgba(24, 4, 2, 0)',
            'rgba(24, 4, 2, 0.10)',
            'rgba(24, 4, 2, 0.64)',
          ]}
          locations={[0, 0.18, 0.5, 0.82, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Curved left glass specular streak */}
        <LinearGradient
          pointerEvents="none"
          colors={[
            'rgba(255, 252, 240, 0.48)',
            'rgba(255, 250, 232, 0.14)',
            'rgba(255, 250, 232, 0)',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.15 }}
          style={styles.glassSpecularLeft}
        />

        {/* Subtle right glass rim reflection */}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255, 242, 204, 0)', 'rgba(255, 242, 204, 0.34)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.glassSpecularRight}
        />

        {/* 5. Signature MA INTI PACHALLU Packaging Label (Green Crest + Cream Parchment + Crisp UI Text) */}
        <View style={styles.labelOuter}>
          <LinearGradient
            colors={['#1F6E30', '#144D21', '#0D3616']}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.brandGreenArch}
          >
            <Text style={styles.brandArchText} numberOfLines={1}>
              MA INTI PACHALLU
            </Text>
          </LinearGradient>

          <LinearGradient
            colors={['#FDF7E6', '#F7E9C4', '#ECD29A']}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={styles.creamLabelFace}
          >
            <View style={styles.creamInnerBorder}>
              <View style={styles.ornamentRow}>
                <View style={styles.ornamentLine} />
                <View style={[styles.ornamentDiamond, { backgroundColor: visual.labelAccent }]} />
                <View style={styles.ornamentLine} />
              </View>

              <Text
                style={[styles.labelProductName, { fontSize, lineHeight }]}
                numberOfLines={3}
                ellipsizeMode="tail"
              >
                {displayName}
              </Text>

              <View style={styles.labelFooterRow}>
                <View style={[styles.flavorDot, { backgroundColor: visual.fillMid }]} />
                <Text style={styles.labelSubTag} numberOfLines={1}>
                  {product.spiceLevel}
                </Text>
                <View style={[styles.flavorDot, { backgroundColor: visual.fillAccent }]} />
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* Thick bottom glass refraction rim */}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255, 224, 150, 0)', 'rgba(255, 214, 128, 0.34)', 'rgba(24, 4, 2, 0.68)']}
          locations={[0, 0.55, 1]}
          style={styles.glassBottomRim}
        />

        {isOutOfStock && (
          <View pointerEvents="none" style={styles.outOfStockRibbon}>
            <Text style={styles.outOfStockRibbonText}>OUT OF STOCK</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  root: {
    width: JAR_BASE_WIDTH,
    height: JAR_BASE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
  },
  rootPressed: {
    opacity: 0.96,
  },
  auraWrap: {
    position: 'absolute',
    top: 34,
    width: 162,
    height: 176,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
  },
  auraWrapStrong: {
    top: 26,
    width: 186,
    height: 198,
  },
  auraCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 96,
  },
  hookAssembly: {
    alignItems: 'center',
    zIndex: 4,
    marginBottom: -2,
  },
  hookTopArc: {
    width: 16,
    height: 13,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderWidth: 3,
    borderBottomWidth: 0,
    borderColor: '#F6D172',
    alignItems: 'center',
    justifyContent: 'flex-end',
    shadowColor: '#120302',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.72,
    shadowRadius: 3,
  },
  hookTopArcInner: {
    width: 8,
    height: 5,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 248, 220, 0.76)',
  },
  hookStem: {
    width: 3.5,
    height: 8,
    borderRadius: 2,
    marginTop: -1,
  },
  hangingRingOuter: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2.4,
    borderColor: '#F7D47A',
    backgroundColor: 'transparent',
    marginTop: -2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hangingRingInner: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    borderWidth: 0.8,
    borderColor: 'rgba(122, 76, 14, 0.7)',
  },
  lidEyelet: {
    width: 16,
    height: 5,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    marginTop: -2,
    borderWidth: 0.6,
    borderColor: 'rgba(255, 244, 200, 0.55)',
  },
  lidWrap: {
    alignItems: 'center',
    zIndex: 3,
  },
  lidBody: {
    width: 84,
    height: 20,
    borderRadius: 6,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 236, 174, 0.64)',
    overflow: 'hidden',
    position: 'relative',
  },
  lidTopSpecular: {
    position: 'absolute',
    top: 2,
    left: 6,
    right: 6,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 250, 225, 0.68)',
  },
  lidGroove: {
    position: 'absolute',
    top: 8,
    left: 2,
    right: 2,
    height: 1.5,
    backgroundColor: 'rgba(92, 54, 8, 0.38)',
  },
  lidBottomShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 7,
  },
  lidNeckShadow: {
    width: 72,
    height: 3,
    backgroundColor: 'rgba(24, 5, 3, 0.55)',
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  glassNeck: {
    width: 74,
    height: 9,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    overflow: 'hidden',
    position: 'relative',
    zIndex: 2,
    marginTop: -2,
  },
  neckHighlight: {
    position: 'absolute',
    left: 10,
    top: 1,
    bottom: 1,
    width: 11,
    backgroundColor: 'rgba(255, 248, 228, 0.36)',
    borderRadius: 4,
  },
  jarBody: {
    width: 118,
    height: 146,
    marginTop: -2,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    shadowColor: '#0E0202',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.62,
    shadowRadius: 16,
    elevation: 10,
  },
  pickleTextureCrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 62,
    overflow: 'hidden',
    opacity: 0.72,
  },
  picklePhotoLower: {
    position: 'absolute',
    left: -18,
    right: -18,
    bottom: -14,
    height: 140,
  },
  topOilShoulder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 54,
  },
  chunkBubble: {
    position: 'absolute',
    borderRadius: 9,
    opacity: 0.42,
  },
  chunk1: { top: 8, left: 16, width: 22, height: 14, transform: [{ rotate: '-18deg' }] },
  chunk2: { top: 14, right: 18, width: 20, height: 12, transform: [{ rotate: '22deg' }] },
  chunk3: { top: 24, left: 38, width: 24, height: 11, transform: [{ rotate: '8deg' }] },
  chunk4: { bottom: 18, left: 12, width: 24, height: 15, transform: [{ rotate: '14deg' }] },
  chunk5: { bottom: 14, right: 14, width: 22, height: 14, transform: [{ rotate: '-12deg' }] },
  chunk6: { bottom: 26, left: 46, width: 18, height: 11, transform: [{ rotate: '26deg' }] },
  glassSpecularLeft: {
    position: 'absolute',
    left: 7,
    top: 10,
    bottom: 14,
    width: 18,
    borderRadius: 10,
  },
  glassSpecularRight: {
    position: 'absolute',
    right: 6,
    top: 14,
    bottom: 16,
    width: 10,
    borderRadius: 6,
  },
  labelOuter: {
    width: 96,
    borderRadius: 11,
    overflow: 'hidden',
    borderWidth: 1.25,
    borderColor: '#EAC05E',
    backgroundColor: '#F7E9C4',
    shadowColor: '#160402',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.56,
    shadowRadius: 6,
    elevation: 6,
    marginTop: 6,
  },
  brandGreenArch: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(246, 208, 108, 0.75)',
  },
  brandArchText: {
    fontFamily: Fonts.sansBold,
    fontSize: 6.3,
    letterSpacing: 0.55,
    color: '#FCE49E',
  },
  creamLabelFace: {
    padding: 3.5,
  },
  creamInnerBorder: {
    borderWidth: 0.75,
    borderColor: 'rgba(176, 128, 38, 0.55)',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 62,
    gap: 3,
  },
  ornamentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: '72%',
  },
  ornamentLine: {
    flex: 1,
    height: 0.75,
    backgroundColor: 'rgba(168, 118, 32, 0.52)',
  },
  ornamentDiamond: {
    width: 4,
    height: 4,
    transform: [{ rotate: '45deg' }],
  },
  labelProductName: {
    fontFamily: Fonts.serif,
    color: '#340A08',
    textAlign: 'center',
    fontWeight: '700',
  },
  labelFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 1,
  },
  flavorDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
  },
  labelSubTag: {
    fontFamily: Fonts.sansBold,
    fontSize: 6.5,
    color: '#7A3E18',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
    maxWidth: 64,
  },
  glassBottomRim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 15,
  },
  outOfStockRibbon: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    backgroundColor: 'rgba(153, 27, 27, 0.94)',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 6,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outOfStockRibbonText: {
    fontFamily: Fonts.sansBold,
    fontSize: 7.5,
    letterSpacing: 0.7,
    color: '#FFFFFF',
  },
});
