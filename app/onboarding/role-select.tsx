import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { IMAGES } from '@/data/mock/pickleData';
import { BrandMark } from '@/components/common/BrandMark';
import { useAppStore } from '@/store/useAppStore';
import { Role } from '@/types';
import { TRANSLATIONS } from '@/constants/i18n';

const ROLES: {
  role: Role;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
}[] = [
  {
    role: 'customer',
    title: 'Continue as Customer',
    subtitle: 'Discover, shop, track and review pickles',
    icon: 'cart-outline',
    iconBg: '#FFF0D5',
    iconColor: '#916116',
  },
  {
    role: 'supplier',
    title: 'Continue as FPO / Supplier',
    subtitle: 'Supply ingredients and manage orders',
    icon: 'cube-outline',
    iconBg: Colors.paleGreen,
    iconColor: Colors.primaryGreen,
  },
  {
    role: 'manufacturer',
    title: 'Continue as Manufacturer',
    subtitle: 'Procurement, production and intelligence',
    icon: 'flask-outline',
    iconBg: '#FDE9E5',
    iconColor: Colors.chiliRed,
  },
  {
    role: 'verification_admin',
    title: 'Continue as Verification Admin',
    subtitle: 'Review KYC, FSSAI certificates & approve manufacturers',
    icon: 'shield-checkmark-outline',
    iconBg: Colors.paleGreen,
    iconColor: Colors.darkGreen,
  },
];

export default function RoleSelectScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const setRole = useAppStore((s) => s.setRole);
  const language = useAppStore((s) => s.language);

  const chooseRole = (role: Role) => {
    setRole(role);
    router.push('/auth/login');
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) }}
    >
      <View style={styles.visualHero}>
        <Image source={{ uri: IMAGES.pickle }} style={styles.heroImg} contentFit="cover" />
        <View style={styles.heroOverlay} />
        <View style={[styles.heroContent, { paddingTop: Math.max(insets.top, 16) + 10 }]}>
          <BrandMark light />
          <View style={styles.heroBottom}>
            <Text style={styles.kicker}>ONE CONNECTED ECOSYSTEM</Text>
            <Text style={styles.heroTitle}>
              From farm to jar,{'\n'}connected.
            </Text>
            <Text style={styles.heroSub}>{TRANSLATIONS[language].tagline}</Text>
          </View>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.sectionKicker}>HOW WILL YOU USE PICKLEPRO?</Text>
        <Text style={styles.sectionTitle}>{TRANSLATIONS[language].chooseRole}</Text>
        <Text style={styles.sectionSub}>
          Your role controls the workspace and information you can access.
        </Text>

        <View style={styles.roleList}>
          {ROLES.map((item) => (
            <Pressable
              key={item.role}
              onPress={() => chooseRole(item.role)}
              style={({ pressed }) => [styles.roleCard, pressed && styles.pressed]}
            >
              <View style={[styles.roleIconBox, { backgroundColor: item.iconBg }]}>
                <Ionicons name={item.icon} size={22} color={item.iconColor} />
              </View>
              <View style={styles.roleCopy}>
                <Text style={styles.roleTitle}>{item.title}</Text>
                <Text style={styles.roleSub}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.muted} />
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={() => router.push('/onboarding/language')}
          style={styles.langLink}
        >
          <Ionicons name="language-outline" size={15} color={Colors.primaryGreen} />
          <Text style={styles.langLinkText}>Change app language</Text>
        </Pressable>

        <Text style={styles.demoFooter}>
          Demo prototype · Each role has separate permissions and records
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.cream,
  },
  visualHero: {
    height: 320,
    backgroundColor: Colors.darkGreen,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    position: 'relative',
  },
  heroImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(17, 45, 31, 0.68)',
  },
  heroContent: {
    flex: 1,
    paddingHorizontal: 22,
    paddingBottom: 24,
    justifyContent: 'space-between',
  },
  heroBottom: {
    gap: 6,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: Colors.goldLight,
  },
  heroTitle: {
    fontFamily: Fonts.serif,
    fontSize: 34,
    lineHeight: 36,
    color: Colors.white,
  },
  heroSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#D2DDD5',
  },
  body: {
    paddingHorizontal: 22,
    paddingTop: 24,
  },
  sectionKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: Colors.primaryGreen,
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 26,
    color: Colors.ink,
    marginTop: 4,
  },
  sectionSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
    marginTop: 4,
    marginBottom: 16,
  },
  roleList: {
    gap: 10,
  },
  roleCard: {
    minHeight: 72,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    opacity: 0.85,
  },
  roleIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleCopy: {
    flex: 1,
    gap: 3,
  },
  roleTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.ink,
  },
  roleSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Colors.muted,
  },
  langLink: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  langLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.primaryGreen,
  },
  demoFooter: {
    textAlign: 'center',
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: Colors.muted,
    marginTop: 10,
  },
});
