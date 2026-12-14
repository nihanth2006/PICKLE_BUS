import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

const FAQS = [
  {
    q: 'How are MA INTI PACHALLU jars packed to prevent oil leakage?',
    a: 'All glass jars use induction-sealed inner liners and cushioned corrugated sleeves prior to dispatch.',
  },
  {
    q: 'How do I check the raw ingredient lot of my pickle?',
    a: 'Open any Product Details page and expand “Manufacturer & traceability” to inspect the recorded batch and FPO lot ID.',
  },
  {
    q: 'What is the shelf life of traditional Andhra Avakaya?',
    a: 'Unopened jars stay fresh up to 12 months in a cool, dry pantry. Always use a dry spoon.',
  },
];

export default function CustomerSupportScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <TopBar title="Customer support" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <Ionicons name="headset-outline" size={26} color={Burgundy.goldLight} />
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>We’re here to help</Text>
            <Text style={styles.heroSub}>
              MA INTI PACHALLU Care · Mon–Sat, 8:00 AM – 8:00 PM IST
            </Text>
          </View>
        </View>

        <View style={styles.quickRow}>
          <View style={styles.half}>
            <Button
              title="Returns & refunds"
              variant="secondary"
              compact
              onPress={() => router.push('/customer/returns')}
            />
          </View>
          <View style={styles.half}>
            <Button
              title="File complaint"
              compact
              onPress={() => router.push('/customer/complaints')}
            />
          </View>
        </View>

        <View style={styles.sectionHeaderPill}>
          <Text style={styles.sectionTitle}>Frequently asked questions</Text>
        </View>
        <View style={styles.faqCard}>
          <FrostedBackdrop />
          {FAQS.map((item, idx) => {
            const open = openIdx === idx;
            return (
              <Pressable
                key={item.q}
                onPress={() => setOpenIdx(open ? null : idx)}
                style={[styles.faqRow, idx === FAQS.length - 1 && styles.lastRow]}
              >
                <View style={styles.faqHead}>
                  <Text style={styles.faqQ}>{item.q}</Text>
                  <Ionicons
                    name={open ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={Burgundy.goldLight}
                  />
                </View>
                {open && <Text style={styles.faqA}>{item.a}</Text>}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.contactBox}>
          <FrostedBackdrop variant="elevated" intensity={24} />
          <Text style={styles.contactTitle}>Need direct assistance?</Text>
          <Text style={styles.contactSub}>care@picklepro.in · +91 40 2345 6789 (Demo)</Text>
          <Button
            title="Request callback (demo)"
            variant="secondary"
            compact
            onPress={() => showToast('Callback request logged for today')}
          />
        </View>
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32 },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  heroCopy: { flex: 1, gap: 3 },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  half: { flex: 1 },
  sectionHeaderPill: {
    alignSelf: 'flex-start',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 10,
  },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  faqCard: {
    position: 'relative',
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    ...WebGlassStyle.card(Radii.xl),
  },
  faqRow: { padding: 14, borderBottomWidth: 1, borderBottomColor: Burgundy.glassBorder, gap: 8 },
  lastRow: { borderBottomWidth: 0 },
  faqHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  faqQ: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  faqA: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Burgundy.creamSoft },
  contactBox: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 18,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorderStrong,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    alignItems: 'flex-start',
    ...WebGlassStyle.elevated(Radii.xl),
  },
  contactTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  contactSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
});
