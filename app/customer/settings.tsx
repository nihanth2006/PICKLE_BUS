import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { useAppStore } from '@/store/useAppStore';
import { LANGUAGES } from '@/constants/i18n';
import { useTranslation } from '@/lib/i18n';

export default function CustomerSettingsScreen() {
  const router = useRouter();
  const language = useAppStore((s) => s.language);
  const resetDemoData = useAppStore((s) => s.resetDemoData);
  const signOut = useAppStore((s) => s.signOut);
  const { t } = useTranslation();

  const [orderAlerts, setOrderAlerts] = useState(true);
  const [promoAlerts, setPromoAlerts] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const currentLang = LANGUAGES.find((l) => l.code === language)?.name ?? 'English';

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={t('customer.settings.title', 'Settings')} showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <FrostedBackdrop />
          <Pressable
            onPress={() => router.push({ pathname: '/onboarding/language', params: { returnTo: 'settings' } })}
            style={styles.row}
          >
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>{t('customer.settings.appLanguage', 'App language')}</Text>
              <Text style={styles.rowSub}>{currentLang}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
          </Pressable>

          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>{t('customer.settings.orderAlerts', 'Order & dispatch updates')}</Text>
              <Text style={styles.rowSub}>{t('customer.settings.orderAlertsSub', 'Recorded fulfilment milestones')}</Text>
            </View>
            <Switch
              value={orderAlerts}
              onValueChange={setOrderAlerts}
              trackColor={{ true: Burgundy.chilliRed, false: 'rgba(255, 224, 190, 0.22)' }}
              thumbColor={Burgundy.cream}
            />
          </View>

          <View style={[styles.row, styles.lastRow]}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>{t('customer.settings.promoAlerts', 'Seasonal harvest announcements')}</Text>
              <Text style={styles.rowSub}>{t('customer.settings.promoAlertsSub', 'New Avakaya & Gongura batches')}</Text>
            </View>
            <Switch
              value={promoAlerts}
              onValueChange={setPromoAlerts}
              trackColor={{ true: Burgundy.chilliRed, false: 'rgba(255, 224, 190, 0.22)' }}
              thumbColor={Burgundy.cream}
            />
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Pressable onPress={() => setConfirmReset(true)} style={[styles.row, styles.lastRow]}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>{t('customer.settings.resetDemo', 'Reset prototype demo data')}</Text>
              <Text style={styles.rowSub}>{t('customer.settings.resetDemoSub', 'Restore initial orders, cart & listings')}</Text>
            </View>
            <Ionicons name="refresh-outline" size={18} color={Burgundy.goldLight} />
          </Pressable>
        </View>

        <Pressable
          onPress={() => {
            signOut();
            router.replace('/auth/login');
          }}
          style={styles.signOutBtn}
        >
          <Text style={styles.signOutText}>{t('customer.settings.signOut', 'Sign out')}</Text>
        </Pressable>
      </ScrollView>

      <ConfirmDialog
        visible={confirmReset}
        title={t('customer.settings.resetConfirmTitle', 'Reset demo data?')}
        message={t('customer.settings.resetConfirmMessage', 'This restores all orders, cart items, inventory lots, and batches to the initial demo state.')}
        confirmLabel="Reset"
        onConfirm={() => {
          resetDemoData();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 14 },
  card: {
    position: 'relative',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    ...WebGlassStyle.card(Radii.xl),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
  },
  lastRow: { borderBottomWidth: 0 },
  rowCopy: { flex: 1, gap: 2, paddingRight: 10 },
  rowTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  rowSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  signOutBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    backgroundColor: Burgundy.redBg,
    ...WebGlassStyle.capsule(Radii.pill),
  },
  signOutText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.redText },
});
