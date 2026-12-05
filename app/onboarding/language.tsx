import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LANGUAGES } from '@/constants/i18n';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { Button } from '@/components/common/Button';
import { BrandMark } from '@/components/common/BrandMark';

export default function LanguageScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, 16) }]}>
      <View style={styles.header}>
        <BrandMark />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.kicker}>LANGUAGE PREFERENCE</Text>
        <Text style={styles.title}>Choose your preferred language</Text>
        <Text style={styles.subtitle}>
          Select any Indian regional language supported across PicklePro. You can change this anytime in settings.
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
                }}
                style={({ pressed }) => [
                  styles.card,
                  selected && styles.cardSelected,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.cardCopy}>
                  <Text style={styles.nativeName}>{lang.nativeName}</Text>
                  <Text style={styles.meta}>
                    {lang.name} · {lang.region}
                  </Text>
                </View>
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected && <Ionicons name="checkmark" size={14} color={Colors.white} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Button
          title="Continue to role selection"
          fullWidth
          onPress={() => router.push('/onboarding/role-select')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.cream,
  },
  header: {
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  scroll: {
    paddingHorizontal: 22,
    paddingBottom: 24,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: Colors.primaryGreen,
    marginTop: 10,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 28,
    color: Colors.darkGreen,
    marginTop: 6,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.muted,
    marginBottom: 18,
  },
  list: {
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
  },
  cardSelected: {
    borderWidth: 2,
    borderColor: Colors.primaryGreen,
    backgroundColor: Colors.paleGreen,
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
    color: Colors.ink,
  },
  meta: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    backgroundColor: Colors.primaryGreen,
    borderColor: Colors.primaryGreen,
  },
  footer: {
    paddingHorizontal: 22,
    paddingTop: 12,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
  },
});
