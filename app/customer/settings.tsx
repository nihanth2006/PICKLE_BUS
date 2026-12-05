import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { useAppStore } from '@/store/useAppStore';
import { LANGUAGES } from '@/constants/i18n';

export default function CustomerSettingsScreen() {
  const router = useRouter();
  const language = useAppStore((s) => s.language);
  const resetDemoData = useAppStore((s) => s.resetDemoData);
  const signOut = useAppStore((s) => s.signOut);

  const [orderAlerts, setOrderAlerts] = useState(true);
  const [promoAlerts, setPromoAlerts] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const currentLang = LANGUAGES.find((l) => l.code === language)?.name ?? 'English';

  return (
    <View style={styles.root}>
      <TopBar title="Settings" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <Pressable
            onPress={() => router.push('/onboarding/language')}
            style={styles.row}
          >
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>App language</Text>
              <Text style={styles.rowSub}>{currentLang}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.muted} />
          </Pressable>

          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>Order & dispatch updates</Text>
              <Text style={styles.rowSub}>Recorded fulfilment milestones</Text>
            </View>
            <Switch
              value={orderAlerts}
              onValueChange={setOrderAlerts}
              trackColor={{ true: Colors.primaryGreen, false: Colors.line }}
            />
          </View>

          <View style={[styles.row, styles.lastRow]}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>Seasonal harvest announcements</Text>
              <Text style={styles.rowSub}>New Avakaya & Gongura batches</Text>
            </View>
            <Switch
              value={promoAlerts}
              onValueChange={setPromoAlerts}
              trackColor={{ true: Colors.primaryGreen, false: Colors.line }}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Pressable onPress={() => setConfirmReset(true)} style={[styles.row, styles.lastRow]}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>Reset prototype demo data</Text>
              <Text style={styles.rowSub}>Restore initial orders, cart & listings</Text>
            </View>
            <Ionicons name="refresh-outline" size={18} color={Colors.primaryGreen} />
          </Pressable>
        </View>

        <Pressable
          onPress={() => {
            signOut();
            router.replace('/onboarding/role-select');
          }}
          style={styles.signOutBtn}
        >
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </ScrollView>

      <ConfirmDialog
        visible={confirmReset}
        title="Reset demo data?"
        message="This restores all orders, cart items, inventory lots, and batches to the initial demo state."
        confirmLabel="Reset"
        onConfirm={() => {
          resetDemoData();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 14 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
  },
  lastRow: { borderBottomWidth: 0 },
  rowCopy: { flex: 1, gap: 2, paddingRight: 10 },
  rowTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  rowSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  signOutBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 12 },
  signOutText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.chiliRed },
});
