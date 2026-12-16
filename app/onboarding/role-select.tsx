import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Fonts, Radii, Shadows, WebGlassStyle, ZoneGradients } from '@/constants/theme';
import { BrandMark } from '@/components/common/BrandMark';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ROLE_FLOW_ITEMS, type RolePortalMeta } from '@/services/authRoleRouting';

function badgeToneForRole(roleId: RolePortalMeta['id']) {
  switch (roleId) {
    case 'customer':
      return 'green' as const;
    case 'supplier':
      return 'blue' as const;
    case 'manufacturer':
      return 'amber' as const;
    case 'verification_admin':
      return 'purple' as const;
  }
}

function roleIconAccent(roleId: RolePortalMeta['id']) {
  switch (roleId) {
    case 'customer':
      return { bg: BrandPalette.emeraldSoft, color: BrandPalette.emeraldDeep };
    case 'supplier':
      return { bg: BrandPalette.blueSoft, color: BrandPalette.blueDark };
    case 'manufacturer':
      return { bg: BrandPalette.warmCream, color: BrandPalette.amberText };
    case 'verification_admin':
      return { bg: BrandPalette.purpleSoft, color: BrandPalette.purpleDark };
    default:
      return { bg: BrandPalette.emeraldSoft, color: BrandPalette.emeraldDeep };
  }
}

export default function RoleSelectScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleSignInForRole = (roleId: RolePortalMeta['id']) => {
    router.push({
      pathname: '/auth/login',
      params: { role: roleId },
    });
  };

  const handleRegisterForRole = (roleId: 'customer' | 'supplier' | 'manufacturer') => {
    router.push({
      pathname: '/auth/register',
      params: { role: roleId },
    });
  };

  return (
    <BurgundyCanvas style={styles.flex}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 24) + 12 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* TOP ZONE — EMERALD GREEN (#10B981) */}
        <View
          style={[
            styles.emeraldTopZone,
            { paddingTop: Math.max(insets.top, 16) + 10 },
          ]}
        >
          <LinearGradient
            pointerEvents="none"
            colors={ZoneGradients.emeraldTop}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.topRow}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/auth/login'))}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Back to Sign In"
              style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            >
              <Ionicons name="arrow-back" size={18} color={BrandPalette.white} />
            </Pressable>
            <BrandMark light />
            <View style={styles.topSpacer} />
          </View>

          <View style={styles.headerBlock}>
            <Text style={styles.kicker}>ROLE-BASED AUTHENTICATION</Text>
            <Text style={styles.title}>Select Your Platform Role</Text>
            <Text style={styles.subtitle}>
              Choose your MA INTI PACHALLU workspace below to sign in or register. Supabase Auth verifies your assigned permissions on login.
            </Text>
          </View>
        </View>

        {/* MIDDLE ZONE — BLUE (#2563EB) ROLE CARDS SECTION */}
        <View style={styles.blueMiddleZone}>
          <View style={styles.list}>
            {ROLE_FLOW_ITEMS.map((item) => {
              const isAdminPortal = item.id === 'verification_admin';
              const accent = roleIconAccent(item.id);
              return (
                <View
                  key={item.id}
                  style={[styles.roleCard, isAdminPortal && styles.adminCard]}
                  testID={`role-flow-card-${item.id}`}
                >
                  <View style={styles.cardTopRow}>
                    <View style={[styles.iconBox, { backgroundColor: accent.bg }]}>
                      <Ionicons name={item.icon} size={22} color={accent.color} />
                    </View>
                    <View style={styles.cardHeadingCol}>
                      <View style={styles.titleBadgeRow}>
                        <Text style={styles.roleTitle}>
                          {item.order}. {item.title}
                        </Text>
                        <StatusBadge label={item.badge} tone={badgeToneForRole(item.id)} />
                      </View>
                      <Text style={styles.roleDesc}>{item.description}</Text>
                    </View>
                  </View>

                  <View style={styles.securityMetaRow}>
                    <Ionicons
                      name={isAdminPortal ? 'lock-closed-outline' : 'shield-checkmark-outline'}
                      size={13}
                      color={BrandPalette.blue}
                    />
                    <Text style={styles.securityMetaText}>{item.securityNote}</Text>
                  </View>

                  <View style={styles.actionsRow}>
                    <Pressable
                      onPress={() => handleSignInForRole(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Sign in as ${item.title}`}
                      testID={`role-flow-signin-${item.id}`}
                      style={({ pressed }) => [
                        styles.primaryAction,
                        isAdminPortal && styles.adminActionBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={isAdminPortal ? 'key-outline' : 'log-in-outline'}
                        size={16}
                        color={BrandPalette.white}
                      />
                      <Text style={styles.primaryActionText}>
                        {isAdminPortal ? 'Sign In as Super Admin' : `Sign In · ${item.shortLabel}`}
                      </Text>
                    </Pressable>

                    {item.allowPublicSignup &&
                      (item.id === 'customer' ||
                        item.id === 'supplier' ||
                        item.id === 'manufacturer') && (
                        <Pressable
                          onPress={() =>
                            handleRegisterForRole(
                              item.id as 'customer' | 'supplier' | 'manufacturer'
                            )
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`Register as ${item.title}`}
                          testID={`role-flow-register-${item.id}`}
                          style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
                        >
                          <Text style={styles.secondaryActionText}>Register</Text>
                        </Pressable>
                      )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* BOTTOM ZONE — PURPLE (#7C3AED) FOOTER */}
        <View style={styles.purpleBottomZone}>
          <Pressable
            onPress={() => router.replace('/auth/login')}
            accessibilityRole="button"
            accessibilityLabel="Open Unified Sign In"
            style={({ pressed }) => [styles.unifiedFooterBtn, pressed && styles.pressed]}
          >
            <Ionicons name="sparkles-outline" size={16} color={BrandPalette.white} />
            <Text style={styles.unifiedFooterText}>
              Return to Unified Sign In (auto-detect role)
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: 'transparent' },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 14,
  },
  emeraldTopZone: {
    backgroundColor: '#0E6626',
    borderBottomWidth: 1.5,
    borderBottomColor: '#D4AF37',
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    position: 'relative',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#D4AF37',
    backgroundColor: '#0A4B1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topSpacer: { width: 38 },
  headerBlock: {
    gap: 4,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: '#D4AF37',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 27,
    lineHeight: 32,
    color: BrandPalette.white,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  blueMiddleZone: {
    marginHorizontal: 14,
    padding: 12,
    borderRadius: 24,
    backgroundColor: BrandPalette.blue,
  },
  list: {
    gap: 12,
  },
  roleCard: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    backgroundColor: BrandPalette.white,
    padding: 15,
    gap: 11,
    ...Shadows.card,
    ...WebGlassStyle.card(),
  },
  adminCard: {
    borderColor: BrandPalette.purpleBorder,
    backgroundColor: BrandPalette.white,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardHeadingCol: {
    flex: 1,
    gap: 4,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  roleTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: BrandPalette.darkText,
  },
  roleDesc: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: BrandPalette.textSecondary,
  },
  securityMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.md,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.blueBorder,
  },
  securityMetaText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: BrandPalette.blueDark,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  adminActionBtn: {
    backgroundColor: BrandPalette.purple,
  },
  primaryActionText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.white,
  },
  secondaryAction: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.blueBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.blueDark,
  },
  purpleBottomZone: {
    marginHorizontal: 14,
  },
  unifiedFooterBtn: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: Radii.xl,
    backgroundColor: BrandPalette.purple,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.card,
  },
  unifiedFooterText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.white,
  },
  pressed: {
    opacity: 0.88,
  },
});
