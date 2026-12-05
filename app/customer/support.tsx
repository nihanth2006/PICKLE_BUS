import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <View style={styles.root}>
      <TopBar title="Customer support" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.heroCard}>
          <Ionicons name="headset-outline" size={26} color={Colors.goldLight} />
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

        <Text style={styles.sectionTitle}>Frequently asked questions</Text>
        <View style={styles.faqCard}>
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
                    color={Colors.muted}
                  />
                </View>
                {open && <Text style={styles.faqA}>{item.a}</Text>}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.contactBox}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32 },
  heroCard: {
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  heroCopy: { flex: 1, gap: 3 },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.white },
  heroSub: { fontFamily: Fonts.sans, fontSize: 11, color: '#CBD6CE' },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  half: { flex: 1 },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink, marginBottom: 10 },
  faqCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    overflow: 'hidden',
  },
  faqRow: { padding: 14, borderBottomWidth: 1, borderBottomColor: Colors.line, gap: 8 },
  lastRow: { borderBottomWidth: 0 },
  faqHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  faqQ: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  faqA: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Colors.muted },
  contactBox: {
    marginTop: 18,
    backgroundColor: Colors.paleGreen,
    borderRadius: Radii.lg,
    padding: 16,
    gap: 8,
    alignItems: 'flex-start',
  },
  contactTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.primaryGreen },
  contactSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
});
