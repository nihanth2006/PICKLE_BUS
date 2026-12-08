import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LANGUAGES } from '@/constants/i18n';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/common/Button';
import { BrandMark } from '@/components/common/BrandMark';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';

export default function LanguageScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const showToast = useAppStore((s) => s.showToast);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);

  const isSettingsReturn = params.returnTo === 'settings' || isAuthenticated;

  const handleContinue = () => {
    if (isSettingsReturn) {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/customer/settings');
      }
    } else {
      router.push('/auth/login');
    }
  };

  return (
    <BurgundyCanvas style={[styles.root, { paddingTop: Math.max(insets.top, 16) }]}>
      <View style={styles.header}>
        <BrandMark />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.kicker}>LANGUAGE PREFERENCE</Text>
        <Text style={styles.title}>Choose your preferred language</Text>
        <Text style={styles.subtitle}>
          Select any Indian regional language supported across MA INTI PACHALLU. You can change this anytime in settings.
        </Text>

        <View style={styles.list}>
          {LANGUAGES.map((lang) => {
            const selected = lang.code === language;
            return (
              <Pressable
                key={lang.code}
                onPress={() => {
                  setLanguage(lang.code);
                  showToast(`Language set to ${lang.name}`);
                  if (isSettingsReturn) {
                    if (router.canGoBack()) {
                      router.back();
                    } else {
                      router.replace('/customer/settings');
                    }
                  }
                }}
                style={({ pressed }) => [
                  styles.card,
                  selected && styles.cardSelected,
                  pressed && styles.pressed,
                ]}
              >
                <FrostedBackdrop variant={selected ? 'elevated' : 'default'} intensity={24} />
                <View style={styles.cardCopy}>
                  <Text style={styles.nativeName}>{lang.nativeName}</Text>
                  <Text style={styles.meta}>
                    {lang.name} · {lang.region}
                  </Text>
                </View>
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected && <Ionicons name="checkmark" size={14} color={Burgundy.cream} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <FrostedBackdrop variant="capsule" intensity={36} />
        <View style={styles.footerInner}>
          <Button
            title={isSettingsReturn ? 'Save and return' : 'Continue to sign in'}
            fullWidth
            onPress={handleContinue}
          />
        </View>
      </View>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  scroll: {
    paddingHorizontal: 22,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: Burgundy.goldLight,
    marginTop: 10,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 28,
    color: Burgundy.cream,
    marginTop: 6,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: Burgundy.creamSoft,
    marginBottom: 18,
  },
  list: {
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 15,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  cardSelected: {
    borderWidth: 2,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.glassElevated,
    ...WebGlassStyle.elevated(22),
  },
  pressed: {
    opacity: 0.85,
  },
  cardCopy: {
    flex: 1,
    gap: 3,
  },
  nativeName: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: Burgundy.cream,
  },
  meta: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamSoft,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    backgroundColor: Burgundy.chilliRed,
    borderColor: Burgundy.gold,
  },
  footer: {
    paddingHorizontal: 22,
    paddingTop: 12,
    backgroundColor: Burgundy.glassCapsule,
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorderBright,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.capsule(28),
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
  },
});
