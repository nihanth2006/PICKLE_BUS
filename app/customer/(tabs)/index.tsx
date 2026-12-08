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
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { AVAKAYA_STORY_IMAGES, IMAGES } from '@/data/mock/images';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { SectionTitle } from '@/components/common/SectionTitle';
import { ProductTile } from '@/components/cards/ProductTile';
import { ComboOfferTile } from '@/components/cards/ComboOfferTile';
import { COMBO_OFFERS } from '@/data/mock/comboOffers';
import { projectCustomerProductAvailability } from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation, translateCategory } from '@/lib/i18n';
import { TRANSLATIONS } from '@/constants/i18n';

const CATEGORIES: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  filterKey: string;
  active?: boolean;
}[] = [
  { icon: 'grid-outline', label: 'All Pickles', filterKey: 'All', active: true },
  { icon: 'nutrition-outline', label: 'Fruit', filterKey: 'Fruit' },
  { icon: 'leaf-outline', label: 'Mango', filterKey: 'Mango' },
  { icon: 'flower-outline', label: 'Vegetable', filterKey: 'Vegetable' },
  { icon: 'flame-outline', label: 'Non-Veg', filterKey: 'Non-Veg' },
  { icon: 'sparkles-outline', label: 'Gongura', filterKey: 'Gongura' },
  { icon: 'sunny-outline', label: 'Lemon', filterKey: 'Lemon' },
  { icon: 'ellipsis-horizontal', label: 'More', filterKey: 'All' },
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

  const [addrModal, setAddrModal] = useState(false);
  const [addrDraft, setAddrDraft] = useState(selectedAddress);

  const t = TRANSLATIONS[language];
  const firstName = customerUser?.fullName.trim().split(/\s+/)[0] || 'there';

  const openAddrModal = () => {
    setAddrDraft(selectedAddress);
    setAddrModal(true);
  };

  return (
    <BurgundyCanvas themeKey="home">
      <TopBar showCart />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Compact Greeting & Delivery Location Strip */}
        <View style={styles.greetingRow}>
          <Text style={styles.greeting} numberOfLines={1}>
            {t.greeting}, {firstName}
          </Text>
          <Pressable onPress={openAddrModal} style={[styles.locPill, WebGlassStyle.input(16)]}>
            <FrostedBackdrop intensity={20} variant="pill" highlightOpacity={0.18} />
            <Ionicons name="location-outline" size={13} color={Burgundy.goldLight} />
            <Text style={styles.locText} numberOfLines={1}>
              {selectedAddress.split(',')[1]?.trim() || selectedAddress}
            </Text>
            <Ionicons name="chevron-down" size={12} color={Burgundy.creamSoft} />
          </Pressable>
        </View>

        {/* Hero Glass Banner matching reference UI */}
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <Image source={{ uri: IMAGES.heroJar }} style={styles.heroBg} contentFit="cover" />
          <LinearGradient
            pointerEvents="none"
            colors={[
              'rgba(66, 13, 11, 0.88)',
              'rgba(86, 18, 14, 0.68)',
              'rgba(74, 16, 12, 0.14)',
            ]}
            locations={[0, 0.5, 1]}
            start={{ x: 0, y: 0.45 }}
            end={{ x: 1, y: 0.55 }}
            style={styles.heroScrim}
          />
          <FrostedBackdrop intensity={16} variant="elevated" highlightOpacity={0.26} />
          <View style={styles.heroInner}>
            <View style={styles.heroKickerRow}>
              <Ionicons name="storefront-outline" size={12} color={Burgundy.cream} />
              <Text style={styles.heroKicker}>
                {tI18n('customer.home.kicker', 'Authentic • Homemade • Regional')}
              </Text>
            </View>
            <Text style={styles.heroTitle}>
              {tI18n('customer.home.heroTitle', 'Traditional\nIndian Pickles')}
            </Text>
            <Text style={styles.heroSub}>
              {tI18n('customer.home.heroSubtitle', 'Discover 56+ authentic pickle varieties from across India.')}
            </Text>
            <Pressable
              onPress={() => router.push('/customer/(tabs)/explore')}
              style={({ pressed }) => [styles.heroCta, pressed && styles.pressed]}
            >
              <Text style={styles.heroCtaText}>{t.explorePickles}</Text>
              <Ionicons name="arrow-forward" size={14} color={Burgundy.creamBtnText} />
            </Pressable>
          </View>
        </View>

        {/* Category Quick Tiles Row */}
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
                styles.catTile,
                WebGlassStyle.card(18),
                cat.active && styles.catTileActive,
                pressed && styles.pressed,
              ]}
            >
              {cat.active ? (
                <LinearGradient
                  pointerEvents="none"
                  colors={['rgba(220, 56, 46, 0.86)', 'rgba(168, 22, 26, 0.82)', 'rgba(122, 14, 16, 0.88)']}
                  start={{ x: 0.1, y: 0 }}
                  end={{ x: 0.9, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              ) : (
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.22} />
              )}
              <Ionicons name={cat.icon} size={22} color="#FFFFFF" />
              <Text style={styles.catLabel} numberOfLines={1}>
                {translateCategory(tI18n, cat.label)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Frosted Taste Matcher Promo Card */}
        <Pressable
          onPress={() => router.push('/customer/(tabs)/taste')}
          style={({ pressed }) => [
            styles.tasteCard,
            WebGlassStyle.elevated(24),
            pressed && styles.pressed,
          ]}
        >
          <FrostedBackdrop intensity={30} variant="elevated" highlightOpacity={0.26} />
          <LinearGradient
            pointerEvents="none"
            colors={[
              'rgba(186, 36, 30, 0.34)',
              'rgba(108, 20, 18, 0.22)',
              'rgba(242, 181, 58, 0.18)',
            ]}
            locations={[0, 0.62, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.tasteLeftIcon}>
            <View style={styles.targetOuter}>
              <View style={styles.targetInner}>
                <Ionicons name="disc-outline" size={24} color="#FFFFFF" />
              </View>
            </View>
          </View>

          <View style={styles.tasteCenter}>
            <Text style={styles.tasteTitle}>
              {tI18n('customer.home.tasteMatcher', 'Taste Matcher')}
            </Text>
            <Text style={styles.tasteSub}>
              {tI18n('customer.home.tasteMatcherSub', 'Tell us your tastes & get perfect pickle recommendations!')}
            </Text>
            <View style={styles.tasteFooter}>
              <View style={styles.tasteCtaPill}>
                <Text style={styles.tasteCtaText}>
                  {tI18n('customer.home.findMyPickles', 'Find My Pickles')}
                </Text>
                <Ionicons name="arrow-forward" size={13} color={Burgundy.creamBtnText} />
              </View>
            </View>
          </View>

          <View style={styles.tasteJarWrap}>
            <Image source={{ uri: IMAGES.tasteJar }} style={styles.tasteJarImg} contentFit="cover" />
          </View>
        </Pressable>

        {/* Featured Pickles Section */}
        <SectionTitle
          title={tI18n('customer.home.featuredPickles', t.customerFavourites)}
          actionLabel={tI18n('navigation.explore', t.explore)}
          onActionPress={() => router.push('/customer/(tabs)/explore')}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.featuredRow}
        >
          {featuredProducts.map((product) => (
            <ProductTile key={product.id} product={product} width={156} />
          ))}
        </ScrollView>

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
              width={308}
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
              style={[styles.modalSheet, WebGlassStyle.elevated(28)]}
              onPress={(e) => e.stopPropagation()}
            >
              <FrostedBackdrop intensity={38} variant="elevated" highlightOpacity={0.24} />
              <Text style={styles.modalTitle}>
                {tI18n('customer.home.deliveryAddress', 'Delivery address')}
              </Text>
              <TextInput
                value={addrDraft}
                onChangeText={setAddrDraft}
                placeholder={tI18n('customer.home.addressPlaceholder', 'Enter full street address and PIN code')}
                placeholderTextColor={Burgundy.creamMuted}
                multiline
                style={styles.modalInput}
              />
              <Button
                title={tI18n('customer.home.saveAddress', 'Save address')}
                fullWidth
                onPress={() => {
                  const trimmed = addrDraft.trim();
                  if (trimmed.length < 6) {
                    showToast(tI18n('customer.home.invalidAddress', 'Please enter a valid delivery address'));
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
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 118 },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  greeting: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Burgundy.cream,
    flexShrink: 1,
  },
  locPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    maxWidth: 175,
    overflow: 'hidden',
    position: 'relative',
  },
  locText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: Burgundy.creamSoft,
    flexShrink: 1,
  },
  heroCard: {
    minHeight: 236,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    position: 'relative',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  heroBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(66, 13, 11, 0.70)',
  },
  heroInner: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    maxWidth: '72%',
  },
  heroKickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  heroKicker: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: Burgundy.cream,
  },
  heroTitle: {
    fontFamily: Fonts.serif,
    fontSize: 29,
    lineHeight: 33,
    color: '#FFFFFF',
    marginBottom: 8,
  },
  heroSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: Burgundy.creamSoft,
    marginBottom: 16,
  },
  heroCta: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Burgundy.creamBtnBg,
    borderRadius: Radii.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  heroCtaText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.creamBtnText,
  },
  catRow: {
    gap: 10,
    paddingTop: 16,
    paddingBottom: 4,
  },
  catTile: {
    width: 68,
    height: 68,
    borderRadius: 16,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  catTileActive: {
    backgroundColor: Burgundy.chilliRed,
    borderColor: Burgundy.glassBorderStrong,
  },
  catLabel: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  tasteCard: {
    marginTop: 16,
    borderRadius: 22,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    position: 'relative',
    overflow: 'hidden',
  },
  tasteLeftIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetOuter: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(168, 22, 26, 0.42)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(242, 181, 58, 0.20)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tasteCenter: {
    flex: 1,
    gap: 4,
  },
  tasteTitle: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: '#FFFFFF',
  },
  tasteSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 16,
    color: Burgundy.creamSoft,
  },
  tasteFooter: {
    marginTop: 6,
    flexDirection: 'row',
  },
  tasteCtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Burgundy.creamBtnBg,
    borderRadius: Radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tasteCtaText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.creamBtnText,
  },
  tasteJarWrap: {
    width: 58,
    height: 66,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    alignSelf: 'flex-start',
  },
  tasteJarImg: {
    width: '100%',
    height: '100%',
  },
  pressed: { opacity: 0.88 },
  featuredRow: {
    gap: 12,
    paddingVertical: 4,
  },
  storyBanner: {
    width: '100%',
    aspectRatio: 2.6,
    marginTop: 20,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: Burgundy.wineDeep,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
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
    backgroundColor: 'rgba(34, 7, 6, 0.72)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  storyBadge: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1,
    color: Burgundy.goldLight,
  },
  storyCaption: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: Burgundy.cream,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 3, 3, 0.70)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'rgba(78, 16, 14, 0.72)',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    gap: 14,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    overflow: 'hidden',
    position: 'relative',
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  modalInput: {
    minHeight: 76,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    backgroundColor: Burgundy.glassInput,
  },
});
