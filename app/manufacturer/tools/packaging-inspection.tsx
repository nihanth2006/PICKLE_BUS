import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { IMAGES } from '@/data/mock/pickleData';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation } from '@/lib/i18n';

export default function PackagingInspectionScreen() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const [scanned, setScanned] = useState(true);
  const [disposition, setDisposition] = useState<'PENDING' | 'APPROVED' | 'HOLD'>('PENDING');

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.packagingInspection')} showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.notice}>
          <FrostedBackdrop />
          <Ionicons name="information-circle-outline" size={17} color={Burgundy.goldLight} />
          <Text style={styles.noticeText}>{t('manufacturer.tools.pkgInspectSub')}</Text>
        </View>

        <View style={styles.sampleCard}>
          <Image source={{ uri: IMAGES.pickleJar }} style={styles.jarImg} contentFit="cover" />
          <View style={styles.overlayRow}>
            <FrostedBackdrop variant="capsule" intensity={26} />
            <StatusBadge
              label={
                disposition === 'APPROVED'
                  ? 'APPROVED'
                  : disposition === 'HOLD'
                  ? 'ON HOLD'
                  : 'PENDING'
              }
              tone={
                disposition === 'APPROVED'
                  ? 'green'
                  : disposition === 'HOLD'
                  ? 'red'
                  : 'amber'
              }
            />
            <Text style={styles.batchTag}>BAT-AVA-260616-03</Text>
          </View>
        </View>

        <Button
          title={t('manufacturer.tools.runSealCheck')}
          variant="secondary"
          fullWidth
          leftIcon={<Ionicons name="camera-outline" size={18} color={Burgundy.cream} />}
          onPress={() => {
            setScanned(true);
            setDisposition('PENDING');
            showToast(t('manufacturer.tools.runSealCheck'));
          }}
          style={{ marginVertical: 14 }}
        />

        {scanned && (
          <View style={styles.card}>
            <FrostedBackdrop />
            <Text style={styles.cardTitle}>{t('manufacturer.tools.pkgInspectTitle')} (#J-48)</Text>
            {[
              { label: t('manufacturer.batchDetails.jarSizeField'), status: 'PASS', detail: '99.2%' },
              { label: t('manufacturer.batchDetails.materialLotField'), status: 'PASS', detail: 'OK' },
              { label: t('manufacturer.batchDetails.labelVerField'), status: 'WARNING', detail: 'QC' },
            ].map((chk) => (
              <View key={chk.label} style={styles.chkRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.chkLabel}>{chk.label}</Text>
                  <Text style={styles.chkDetail}>{chk.detail}</Text>
                </View>
                <StatusBadge
                  label={chk.status}
                  tone={chk.status === 'PASS' ? 'green' : 'amber'}
                />
              </View>
            ))}

            <View style={styles.btnRow}>
              <View style={{ flex: 1 }}>
                <Button
                  title={t('actions.approve')}
                  compact
                  onPress={() => {
                    setDisposition('APPROVED');
                    showToast(t('manufacturer.tools.recordDisposition'));
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title={t('manufacturer.batchDetails.holdBtn')}
                  variant="danger"
                  compact
                  onPress={() => {
                    setDisposition('HOLD');
                    showToast(t('manufacturer.tools.recordDisposition'));
                  }}
                />
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  notice: {
    marginTop: 14,
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
    ...WebGlassStyle.card(16),
  },
  noticeText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight, flex: 1, lineHeight: 16 },
  sampleCard: {
    marginTop: 14,
    height: 196,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    ...WebGlassStyle.card(16),
  },
  jarImg: { width: '100%', height: '100%' },
  overlayRow: {
    position: 'absolute',
    overflow: 'hidden',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Burgundy.glassCapsule,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    padding: 10,
    borderRadius: Radii.md,
    ...WebGlassStyle.capsule(22),
  },
  batchTag: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 12,
    ...WebGlassStyle.card(20),
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  chkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  chkLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  chkDetail: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
