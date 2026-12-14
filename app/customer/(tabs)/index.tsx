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
    accentBg: BrandPalette.emeraldSoft,
    accentColor: BrandPalette.emeraldDeep,
  },
  {
    icon: 'leaf-outline',
    label: 'Mango',
    filterKey: 'Mango',
    accentBg: '#FEF3C7',
    accentColor: '#B45309',
  },
  {
    icon: 'flame-outline',
    label: 'Chilli',
    filterKey: 'Chilli',
    accentBg: '#FEE2E2',
    accentColor: '#B91C1C',
  },
  {
    icon: 'sunny-outline',
    label: 'Lemon',
    filterKey: 'Lemon',
    accentBg: '#FEF9C3',
    accentColor: '#A16207',
  },
  {
    icon: 'sparkles-outline',
    label: 'Gongura',
    filterKey: 'Gongura',
    accentBg: BrandPalette.emeraldSoft,
    accentColor: BrandPalette.emeraldDeep,
  },
  {
    icon: 'restaurant-outline',
    label: 'Non-Veg',
    filterKey: 'Non-Veg',
    accentBg: '#FFEDD5',
    accentColor: '#C2410C',
  },
  {
    icon: 'star-outline',
    label: 'Special',
    filterKey: 'Special',
    accentBg: BrandPalette.purpleSoft,
    accentColor: BrandPalette.purpleDark,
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
        {/* ══════════════════════════════════════════════════════════════
            ZONE 1 (TOP) — EMERALD GREEN (#10B981)
            Brand identity, welcome greeting, address & search bar
        ══════════════════════════════════════════════════════════════ */}
        <View style={styles.emeraldZone} testID="customer-home-emerald-zone">
          <LinearGradient
            pointerEvents="none"
            colors={ZoneGradients.emeraldTop}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />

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
                showGlow
                borderWidth={2}
                testID="dashboard-user-avatar"
              />
            </Pressable>
            <View style={styles.greetingCopy}>
              <Text style={styles.welcomeKicker} numberOfLines={1}>
                MA INTI PACHALLU · FRESH
              </Text>
              <Text style={styles.greeting} numberOfLines={1}>
                {t.greeting}, {firstName}
              </Text>
            </View>
            <Pressable
              onPress={openAddrModal}
              style={({ pressed }) => [styles.locPill, pressed && styles.pressed]}
              accessibilityLabel="Change delivery address"
            >
              <Ionicons name="location" size={13} color={BrandPalette.warmCream} />
              <Text style={styles.locText} numberOfLines={1}>
                {selectedAddress.split(',')[1]?.trim() || selectedAddress}
              </Text>
              <Ionicons name="chevron-down" size={12} color={BrandPalette.white} />
            </Pressable>
          </View>

          {/* Crisp White Search Bar inside Emerald Green Header */}
          <View style={styles.searchBarShell}>
            <Ionicons name="search-outline" size={18} color={BrandPalette.emeraldDark} />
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
                <Ionicons name="arrow-forward" size={14} color={BrandPalette.white} />
              </Pressable>
            )}
          </View>
        </View>

        {/* ══════════════════════════════════════════════════════════════
            CATEGORY DISCOVERY & SIGNATURE MANGO PROMO
        ══════════════════════════════════════════════════════════════ */}
        <View style={styles.blueZone} testID="customer-home-blue-zone">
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
              <Ionicons name="arrow-forward" size={12} color={CustomerThemePalette.leafGreen} />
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
                  WebGlassStyle.card(),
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
          <View style={[styles.promoCard, WebGlassStyle.elevated()]}>
            <Image
              source={{ uri: IMAGES.heroJar }}
              style={styles.promoBg}
              contentFit="cover"
            />
            <LinearGradient
              pointerEvents="none"
              colors={[
                'rgba(22, 68, 38, 0.90)',
                'rgba(30, 82, 48, 0.72)',
                'rgba(15, 23, 42, 0.24)',
              ]}
              locations={[0, 0.56, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.promoInner}>
              <View style={styles.promoTag}>
                <Ionicons name="sparkles" size={11} color={BrandPalette.emeraldDeep} />
                <Text style={styles.promoTagText}>SIGNATURE MANGO SEASON</Text>
              </View>
              <Text style={styles.promoTitle}>
                {tI18n('customer.home.heroTitle', 'Andhra Avakaya\nMango Pickles')}
              </Text>
              <Text style={styles.promoSub}>
                {tI18n(
                  'customer.home.heroSubtitle',
                  'Sun-cured raw mango, Guntur mirchi & cold-pressed gingelly oil.'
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
                  <Ionicons name="arrow-forward" size={13} color={BrandPalette.white} />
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

        {/* ══════════════════════════════════════════════════════════════
            FEATURED PICKLES SECTION
            Preserves exact product cards, grid, prices, badges & actions
        ══════════════════════════════════════════════════════════════ */}
        <View style={styles.featuredCrimsonZone} testID="customer-home-featured-zone">
          <SectionTitle
            title={tI18n('customer.home.featuredPickles', 'Popular Pickles')}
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

        {/* ══════════════════════════════════════════════════════════════
            COMBO OFFERS & HERITAGE STORY BANNER
        ══════════════════════════════════════════════════════════════ */}
        <View style={styles.purpleZone} testID="customer-home-purple-zone">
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
  /* ZONE 1: EMERALD GREEN TOP */
  emeraldZone: {
    backgroundColor: BrandPalette.emerald,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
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
    letterSpacing: 0.7,
    color: BrandPalette.warmCream,
  },
  greeting: {
    fontFamily: Fonts.serif,
    fontSize: 17.5,
    color: BrandPalette.white,
  },
  locPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.36)',
    maxWidth: 124,
    flexShrink: 0,
  },
  locText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.white,
    flexShrink: 1,
  },
  searchBarShell: {
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.white,
    paddingLeft: 14,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...Shadows.card,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.darkText,
    paddingVertical: 0,
  },
  searchGoBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: BrandPalette.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* CATEGORY & PROMO SECTION — WARM FROSTED OVER ILLUSTRATED CANVAS */
  blueZone: {
    marginHorizontal: 14,
    borderRadius: 24,
    backgroundColor: CustomerThemePalette.sectionSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    paddingHorizontal: 14,
    paddingVertical: 15,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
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
    color: CustomerThemePalette.ink,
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
    color: CustomerThemePalette.leafGreen,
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
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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
    backgroundColor: '#1B4332',
    position: 'relative',
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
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
    backgroundColor: BrandPalette.warmCream,
  },
  promoTagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.6,
    color: BrandPalette.emeraldDeep,
  },
  promoTitle: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    lineHeight: 28,
    color: BrandPalette.white,
  },
  promoSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 16,
    color: 'rgba(255, 255, 255, 0.92)',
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
    color: BrandPalette.white,
  },
  promoGhostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: BrandPalette.warmCream,
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  promoGhostText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: BrandPalette.darkText,
  },

  /* FEATURED PICKLES SECTION — WARM FROSTED OVER ILLUSTRATED CANVAS */
  featuredCrimsonZone: {
    marginHorizontal: 14,
    borderRadius: 24,
    backgroundColor: CustomerThemePalette.sectionSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 18,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },

  /* COMBO OFFERS & STORY SECTION — WARM FROSTED OVER ILLUSTRATED CANVAS */
  purpleZone: {
    marginHorizontal: 14,
    borderRadius: 24,
    backgroundColor: CustomerThemePalette.sectionSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 18,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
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
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.35)',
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
    backgroundColor: 'rgba(31, 41, 55, 0.78)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  storyBadge: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1,
    color: BrandPalette.warmCream,
  },
  storyCaption: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: BrandPalette.white,
  },
  pressed: { opacity: 0.88 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.54)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: BrandPalette.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    gap: 14,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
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
