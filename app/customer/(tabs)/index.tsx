import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BrandPalette,
  Fonts,
  Radii,
  Shadows,
  WebGlassStyle,
  ZoneGradients,
} from '@/constants/theme';
import { AVAKAYA_STORY_IMAGES, IMAGES } from '@/data/mock/images';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { TopBar } from '@/components/common/TopBar';
import { NewUserProfileAvatar } from '@/components/common/newUserProfileAvatar';
import { Button } from '@/components/common/Button';
import { SectionTitle } from '@/components/common/SectionTitle';
import { ProductTile } from '@/components/cards/ProductTile';
import { ComboOfferTile } from '@/components/cards/ComboOfferTile';
import { COMBO_OFFERS } from '@/data/mock/comboOffers';
import { projectCustomerProductAvailability } from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation, translateCategory } from '@/lib/i18n';
import { TRANSLATIONS } from '@/constants/i18n';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

const CATEGORIES: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  filterKey: string;
  accentBg: string;
  accentColor: string;
}[] = [
  {
    icon: 'grid-outline',
    label: 'All Pickles',
    filterKey: 'All',
    accentBg: '#ECFDF5',
    accentColor: '#059669',
  },
  {
    icon: 'leaf-outline',
    label: 'Mango',
    filterKey: 'Mango',
    accentBg: '#FEF3C7',
    accentColor: '#D97706',
  },
  {
    icon: 'flame-outline',
    label: 'Chilli',
    filterKey: 'Chilli',
    accentBg: '#FEE2E2',
    accentColor: '#DC2626',
  },
  {
    icon: 'sunny-outline',
    label: 'Lemon',
    filterKey: 'Lemon',
    accentBg: '#FEF9C3',
    accentColor: '#CA8A04',
  },
  {
    icon: 'sparkles-outline',
    label: 'Gongura',
    filterKey: 'Gongura',
    accentBg: '#ECFDF5',
    accentColor: '#059669',
  },
  {
    icon: 'restaurant-outline',
    label: 'Non-Veg',
    filterKey: 'Non-Veg',
    accentBg: '#FFEDD5',
    accentColor: '#EA580C',
  },
  {
    icon: 'star-outline',
    label: 'Special',
    filterKey: 'Special',
    accentBg: '#F5F3FF',
    accentColor: '#7C3AED',
  },
];

export default function CustomerHomeScreen() {
  const router = useRouter();
  const language = useAppStore((s) => s.language);
  const rawProducts = useAppStore((s) => s.customerProducts);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const { t: tI18n } = useTranslation();
  const products = useMemo(
    () => projectCustomerProductAvailability(rawProducts, finishedInventoryLots),
    [rawProducts, finishedInventoryLots]
  );
  const featuredProducts = useMemo(() => products.slice(0, 6), [products]);
  const customerUser = useAppStore((s) => s.customerUser);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const setAddress = useAppStore((s) => s.setAddress);
  const showToast = useAppStore((s) => s.showToast);

  useRootBackProtection('Customer');

  const [homeQuery, setHomeQuery] = useState('');
  const [addrModal, setAddrModal] = useState(false);
  const [addrDraft, setAddrDraft] = useState(selectedAddress);

  const t = TRANSLATIONS[language];
  const firstName = customerUser?.fullName.trim().split(/\s+/)[0] || 'there';

  const openAddrModal = () => {
    setAddrDraft(selectedAddress);
    setAddrModal(true);
  };

  const handleHomeSearchSubmit = () => {
    const trimmed = homeQuery.trim();
    router.push(
      trimmed
        ? { pathname: '/customer/(tabs)/explore', params: { query: trimmed } }
        : '/customer/(tabs)/explore'
    );
  };

  return (
    <NewCustomerThemeCanvas variant="home">
      <TopBar showCart />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* ZONE 1 (TOP) — SEAMLESS EMERALD WELCOME HERO */}
        <LinearGradient
          colors={ZoneGradients.emeraldTop}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.emeraldZone}
          testID="customer-home-emerald-zone"
        >
          <View style={styles.greetingRow}>
            <Pressable
              onPress={() => router.push('/customer/(tabs)/profile')}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              testID="dashboard-profile-avatar-btn"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <NewUserProfileAvatar
                avatarUrl={customerUser?.avatarUrl}
                gender={customerUser?.gender}
                size={40}
                showGlow={false}
                borderWidth={2}
                testID="dashboard-user-avatar"
              />
            </Pressable>
            <View style={styles.greetingCopy}>
              <Text style={styles.welcomeKicker} numberOfLines={1}>
                MA INTI PACHALLU · FRESH
              </Text>
              <Text style={styles.greeting} numberOfLines={2}>
                {t.greeting}, {firstName}
              </Text>
            </View>
            <Pressable
              onPress={openAddrModal}
              style={({ pressed }) => [styles.locPill, pressed && styles.pressed]}
              accessibilityLabel="Change delivery address"
            >
              <Ionicons name="location" size={13} color="#FFFFFF" />
              <Text style={styles.locText} numberOfLines={1}>
                {selectedAddress.split(',')[1]?.trim() || selectedAddress}
              </Text>
              <Ionicons name="chevron-down" size={12} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* White Pill Search Bar inside Forest Green Header */}
          <View style={styles.searchBarShell}>
            <Ionicons name="search-outline" size={18} color="#0E6626" />
            <TextInput
              value={homeQuery}
              onChangeText={setHomeQuery}
              onSubmitEditing={handleHomeSearchSubmit}
              returnKeyType="search"
              placeholder={tI18n(
                'customer.home.searchPlaceholder',
                'Search 56 pickles (Mango, Chicken...)'
              )}
              placeholderTextColor={BrandPalette.textMuted}
              style={[
                styles.searchInput,
                Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
              ]}
            />
            {homeQuery.length > 0 ? (
              <Pressable onPress={() => setHomeQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={BrandPalette.textMuted} />
              </Pressable>
            ) : (
              <Pressable
                onPress={handleHomeSearchSubmit}
                style={styles.searchGoBtn}
                accessibilityLabel="Search pickles"
              >
                <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
              </Pressable>
            )}
          </View>
        </LinearGradient>

        {/* CATEGORY DISCOVERY & SIGNATURE MANGO PROMO */}
        <View style={[styles.blueZone, WebGlassStyle.card(22)]} testID="customer-home-blue-zone">
          <View style={styles.zoneHeadRow}>
            <View>
              <Text style={styles.zoneKickerLight}>DISCOVER BY FLAVOUR</Text>
              <Text style={styles.zoneTitleLight}>Pickle Categories</Text>
            </View>
            <Pressable
              onPress={() => router.push('/customer/(tabs)/explore')}
              style={styles.zoneLinkPill}
            >
              <Text style={styles.zoneLinkText}>All 56</Text>
              <Ionicons name="arrow-forward" size={12} color={BrandPalette.emerald} />
            </Pressable>
          </View>

          {/* Interactive Pickle Category Cards */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catRow}
          >
            {CATEGORIES.map((cat) => (
              <Pressable
                key={cat.label}
                onPress={() =>
                  router.push({
                    pathname: '/customer/(tabs)/explore',
                    params: { category: cat.filterKey },
                  })
                }
                style={({ pressed }) => [
                  styles.catCard,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Browse ${cat.label}`}
              >
                <View style={[styles.catIconCircle, { backgroundColor: cat.accentBg }]}>
                  <Ionicons name={cat.icon} size={20} color={cat.accentColor} />
                </View>
                <Text style={styles.catLabel} numberOfLines={1}>
                  {translateCategory(tI18n, cat.label)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Mango Pickle Promotional Banner */}
          <View style={[styles.promoCard, Shadows.elevated]}>
            <Image
              source={{ uri: IMAGES.heroJar }}
              style={styles.promoBg}
              contentFit="cover"
            />
            <LinearGradient
              pointerEvents="none"
              colors={[
                'rgba(17, 24, 39, 0.78)',
                'rgba(6, 78, 59, 0.58)',
                'rgba(6, 78, 59, 0.16)',
              ]}
              locations={[0, 0.56, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.promoInner}>
              <View style={styles.promoTag}>
                <Ionicons name="sparkles" size={11} color={BrandPalette.emerald} />
                <Text style={styles.promoTagText}>SIGNATURE MANGO SEASON</Text>
              </View>
              <Text style={styles.promoTitle}>
                {tI18n('customer.home.heroTitle', 'Traditional\nIndian Pickles')}
              </Text>
              <Text style={styles.promoSub}>
                {tI18n(
                  'customer.home.heroSubtitle',
                  'Discover 56+ authentic pickle varieties from across India.'
                )}
              </Text>
              <View style={styles.promoCtaRow}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/customer/(tabs)/explore',
                      params: { category: 'Mango' },
                    })
                  }
                  style={({ pressed }) => [styles.promoCtaBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.promoCtaText}>Shop Mango</Text>
                  <Ionicons name="arrow-forward" size={13} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  onPress={() => router.push('/customer/(tabs)/taste')}
                  style={({ pressed }) => [styles.promoGhostBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="disc-outline" size={13} color={BrandPalette.darkText} />
                  <Text style={styles.promoGhostText}>
                    {tI18n('customer.home.tasteMatcher', 'Taste Matcher')}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        {/* FEATURED PICKLES SECTION */}
        <View
          style={[styles.featuredCrimsonZone, WebGlassStyle.card(22)]}
          testID="customer-home-featured-zone"
        >
          <SectionTitle
            title={tI18n('customer.home.featuredPickles', 'Featured Pickles')}
            actionLabel={tI18n('navigation.explore', t.explore)}
            onActionPress={() => router.push('/customer/(tabs)/explore')}
          />

          <View style={styles.popularGrid}>
            {featuredProducts.map((product) => (
              <View key={product.id} style={styles.popularGridItem}>
                <ProductTile product={product} />
              </View>
            ))}
          </View>
        </View>

        {/* COMBO OFFERS & HERITAGE STORY BANNER */}
        <View
          style={[styles.purpleZone, WebGlassStyle.card(22)]}
          testID="customer-home-purple-zone"
        >
          {/* Combo Offers */}
          <SectionTitle
            title={tI18n('customer.home.comboOffers', t.comboOffers)}
            actionLabel={tI18n('navigation.explore', t.explore)}
            onActionPress={() => router.push('/customer/(tabs)/explore')}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.featuredRow}
          >
            {COMBO_OFFERS.map((offer) => (
              <ComboOfferTile
                key={offer.id}
                offer={offer}
                products={products}
                width={300}
              />
            ))}
          </ScrollView>

          {/* Andhra Avakaya Story Banner */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Read the story of Andhra Avakaya and see how it is made"
            onPress={() => router.push('/customer/avakaya-story')}
            style={({ pressed }) => [styles.storyBanner, pressed && styles.pressed]}
          >
            <Image
              source={AVAKAYA_STORY_IMAGES.banner}
              style={styles.storyBannerImage}
              contentFit="cover"
            />
            <View style={styles.storyOverlay}>
              <Text style={styles.storyBadge}>
                {tI18n('customer.home.heritageCraft', 'HERITAGE CRAFT')}
              </Text>
              <Text style={styles.storyCaption}>
                {tI18n('customer.home.storyCaption', 'The Story of Andhra Avakaya →')}
              </Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={addrModal}
        transparent
        animationType="slide"
        onRequestClose={() => setAddrModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setAddrModal(false)}>
            <Pressable
              style={[styles.modalSheet, WebGlassStyle.elevated()]}
              onPress={(e) => e.stopPropagation()}
            >
              <Text style={styles.modalTitle}>
                {tI18n('customer.home.deliveryAddress', 'Delivery address')}
              </Text>
              <TextInput
                value={addrDraft}
                onChangeText={setAddrDraft}
                placeholder={tI18n(
                  'customer.home.addressPlaceholder',
                  'Enter full street address and PIN code'
                )}
                placeholderTextColor={BrandPalette.textMuted}
                multiline
                style={styles.modalInput}
              />
              <Button
                title={tI18n('customer.home.saveAddress', 'Save address')}
                fullWidth
                onPress={() => {
                  const trimmed = addrDraft.trim();
                  if (trimmed.length < 6) {
                    showToast(
                      tI18n(
                        'customer.home.invalidAddress',
                        'Please enter a valid delivery address'
                      )
                    );
                    return;
                  }
                  setAddress(trimmed);
                  setAddrModal(false);
                }}
              />
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: 112,
    gap: 14,
  },
  /* ZONE 1: FOREST GREEN #0E6626 CUSTOMER GREETING HEADER ATTACHED TO TOPBAR */
  emeraldZone: {
    backgroundColor: '#0E6626',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderBottomWidth: 1.5,
    borderBottomColor: '#D4AF37',
    borderLeftWidth: 1,
    borderLeftColor: '#D4AF37',
    borderRightWidth: 1,
    borderRightColor: '#D4AF37',
    gap: 12,
    ...Shadows.card,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  greetingCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  welcomeKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.9,
    color: '#D4AF37',
  },
  greeting: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    lineHeight: 22,
    color: '#FFFFFF',
  },
  locPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: '#0A4B1C',
    borderWidth: 1,
    borderColor: '#D4AF37',
    maxWidth: 124,
    flexShrink: 0,
  },
  locText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#FFFFFF',
    flexShrink: 1,
  },
  searchBarShell: {
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: '#FFFFFF',
    paddingLeft: 14,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    ...Shadows.soft,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.darkText,
    paddingVertical: 0,
  },
  searchGoBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#0E6626',
    borderWidth: 1,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* CATEGORY & PROMO SECTION — FROSTED WARM CREAM OVER VEGGIE BACKDROP */
  blueZone: {
    marginHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 253, 247, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 14,
    paddingVertical: 15,
    gap: 12,
  },
  zoneHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  zoneKickerLight: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.9,
    color: CustomerThemePalette.leafGreen,
  },
  zoneTitleLight: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: BrandPalette.darkText,
  },
  zoneLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  zoneLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.emeraldDark,
  },
  catRow: {
    gap: 9,
    paddingVertical: 2,
  },
  catCard: {
    width: 78,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...Shadows.soft,
  },
  catIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: BrandPalette.darkText,
    textAlign: 'center',
  },
  promoCard: {
    minHeight: 196,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#111827',
    position: 'relative',
  },
  promoBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  promoInner: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    maxWidth: '82%',
    gap: 6,
  },
  promoTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: '#ECFDF5',
  },
  promoTagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.6,
    color: BrandPalette.emeraldDark,
  },
  promoTitle: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    lineHeight: 28,
    color: '#FFFFFF',
  },
  promoSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 16,
    color: 'rgba(255, 255, 255, 0.90)',
  },
  promoCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  promoCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: BrandPalette.emerald,
    borderRadius: Radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  promoCtaText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#FFFFFF',
  },
  promoGhostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFDF7',
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  promoGhostText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: BrandPalette.darkText,
  },

  /* FEATURED PICKLES SECTION */
  featuredCrimsonZone: {
    marginHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 253, 247, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 18,
  },

  /* COMBO OFFERS & STORY SECTION */
  purpleZone: {
    marginHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 253, 247, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 18,
  },
  popularGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  popularGridItem: {
    width: '48.4%',
  },
  featuredRow: {
    gap: 12,
    paddingVertical: 4,
  },
  storyBanner: {
    width: '100%',
    aspectRatio: 2.5,
    marginTop: 18,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: BrandPalette.warmCream,
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.85)',
    position: 'relative',
  },
  storyBannerImage: { width: '100%', height: '100%' },
  storyOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(17, 24, 39, 0.84)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  storyBadge: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1,
    color: '#6EE7B7',
  },
  storyCaption: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: '#FFFFFF',
  },
  pressed: { opacity: 0.88 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.54)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    gap: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    position: 'relative',
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.darkText },
  modalInput: {
    minHeight: 76,
    borderWidth: 1,
    borderColor: BrandPalette.borderMedium,
    borderRadius: Radii.md,
    padding: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.darkText,
    backgroundColor: BrandPalette.canvasBg,
  },
});
