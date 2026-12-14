import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { TopBar } from '@/components/common/TopBar';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { getProductImageSource } from '@/data/mock/images';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import { rankTasteProducts, TasteRecommendationResults } from '@/services/tasteMatcher';
import { useAppStore } from '@/store/useAppStore';

export default function CustomerTasteResultsScreen() {
  const router = useRouter();
  const tasteProfile = useAppStore((state) => state.tasteProfile);
  const addToCart = useAppStore((state) => state.addToCart);
  const [results, setResults] = useState<TasteRecommendationResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    customerSupabaseRepository.fetchTasteMatcherProducts().then((response) => {
      if (!active) return;
      if (response.error || !response.products) {
        setLoadError(response.error ?? 'Unable to load pickle recommendations.');
        setResults(null);
      } else {
        try {
          setResults(rankTasteProducts(response.products, tasteProfile));
        } catch (error) {
          setLoadError(
            error instanceof Error ? error.message : 'Product taste profiles are incomplete.'
          );
          setResults(null);
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [tasteProfile]);

  return (
    <NewCustomerThemeCanvas variant="taste" style={styles.root}>
      <TopBar title="Your taste matches" showBack />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Burgundy.goldLight} />
          <Text style={styles.loadingText}>Finding your best pickle matches...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={34} color={Burgundy.redText} />
          <Text style={styles.errorTitle}>Recommendations unavailable</Text>
          <Text style={styles.errorText}>{loadError}</Text>
          <Button title="Edit my preferences" onPress={() => router.back()} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.headerCard}>
            <Text style={styles.heading}>Made for your taste</Text>
            <Text style={styles.intro}>
              Ranked by heat, tanginess, oil, hero ingredient, and garlic preference. Your jar size
              is used separately to select available packs and prices.
            </Text>
          </View>

          {!results?.hasPerfectTasteMatch && (
            <View style={styles.notice}>
              <FrostedBackdrop />
              <Ionicons name="sparkles-outline" size={18} color={Burgundy.goldLight} />
              <Text style={styles.noticeText}>
                No perfect taste-profile match yet. These are your closest alternatives.
              </Text>
            </View>
          )}
          {results && !results.preferredSizeAvailable && (
            <View style={styles.notice}>
              <FrostedBackdrop />
              <Ionicons name="cube-outline" size={18} color={Burgundy.goldLight} />
              <Text style={styles.noticeText}>
                Your preferred jar size is unavailable. Showing the closest available pack sizes.
              </Text>
            </View>
          )}
          {results?.recommendations.some(
            (recommendation) =>
              recommendation.product.tasteAttributes?.verificationStatus === 'suggested'
          ) && (
            <Text style={styles.disclaimer}>
              Some profiles use initial suggested classifications, not manufacturer-verified
              recipes. Taste and ingredient information may change after approval.
            </Text>
          )}

          {results?.recommendations.map((recommendation) => (
            <View key={recommendation.product.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <View style={styles.imageFrame}>
                  <Image
                    source={getProductImageSource(recommendation.product.image)}
                    style={styles.image}
                    resizeMode="contain"
                  />
                </View>
                <View style={styles.productCopy}>
                  <Text style={styles.productName}>{recommendation.product.name}</Text>
                  <Text style={styles.category}>{recommendation.product.category}</Text>
                  <View style={styles.matchBadge}>
                    <Ionicons name="sparkles" size={12} color={Burgundy.goldLight} />
                    <Text style={styles.matchText}>{recommendation.matchPercentage}% match</Text>
                  </View>
                  <Text style={styles.price}>
                    ₹{recommendation.selectedSize.price} · {recommendation.selectedSize.label}
                  </Text>
                </View>
              </View>

              <Text style={styles.reasonTitle}>Why it matches</Text>
              <Text style={styles.reasons}>{recommendation.reasons.join(' · ')}</Text>
              {!recommendation.preferredSizeAvailable && (
                <Text style={styles.sizeSubstitute}>
                  Available as {recommendation.selectedSize.label}
                </Text>
              )}

              <View style={styles.actions}>
                <View style={styles.actionButton}>
                  <Button
                    title="Add to Cart"
                    compact
                    onPress={() =>
                      addToCart(
                        recommendation.product,
                        recommendation.selectedSize.label,
                        recommendation.selectedSize.price
                      )
                    }
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  style={styles.detailsButton}
                  onPress={() =>
                    router.push({
                      pathname: '/customer/product/[id]',
                      params: { id: recommendation.product.id },
                    })
                  }
                >
                  <Text style={styles.detailsText}>View Details</Text>
                  <Ionicons name="arrow-forward" size={14} color={Burgundy.goldLight} />
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 18, paddingBottom: 36 },
  center: {
    flex: 1,
    paddingHorizontal: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamSoft },
  errorTitle: { fontFamily: Fonts.serif, fontSize: 23, color: Burgundy.cream, textAlign: 'center' },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: Burgundy.creamSoft,
    textAlign: 'center',
    marginBottom: 8,
  },
  headerCard: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 14,
    marginBottom: 14,
  },
  heading: { fontFamily: Fonts.serif, fontSize: 26, color: CustomerThemePalette.ink },
  intro: {
    marginTop: 6,
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: CustomerThemePalette.inkMuted,
  },
  notice: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    padding: 12,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    marginBottom: 10,
    ...WebGlassStyle.card(Radii.md),
  },
  noticeText: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: Burgundy.cream },
  disclaimer: {
    marginBottom: 12,
    fontFamily: Fonts.sans,
    fontSize: 10,
    lineHeight: 15,
    color: CustomerThemePalette.inkMuted,
    backgroundColor: CustomerThemePalette.sectionSurface,
    padding: 10,
    borderRadius: 12,
  },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 13,
    marginBottom: 12,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTop: { flexDirection: 'row', gap: 13 },
  imageFrame: {
    width: 92,
    height: 118,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.wineDeep,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  productCopy: { flex: 1, paddingTop: 3 },
  productName: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 22, color: Burgundy.cream },
  category: { marginTop: 3, fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  matchBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.pill,
    ...WebGlassStyle.capsule(Radii.pill),
  },
  matchText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  price: { marginTop: 8, fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  reasonTitle: { marginTop: 12, fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  reasons: { marginTop: 4, fontFamily: Fonts.sans, fontSize: 11, lineHeight: 16, color: Burgundy.creamSoft },
  sizeSubstitute: { marginTop: 5, fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.redText },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
  },
  actionButton: { flex: 1 },
  detailsButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  detailsText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
});
