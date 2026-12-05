import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { IMAGES } from '@/data/mock/pickleData';
import { useAppStore } from '@/store/useAppStore';

export default function PackagingInspectionScreen() {
  const showToast = useAppStore((s) => s.showToast);
  const [scanned, setScanned] = useState(true);
  const [disposition, setDisposition] = useState<'PENDING' | 'APPROVED' | 'HOLD'>('PENDING');

  return (
    <View style={styles.root}>
      <TopBar title="Packaging Inspection" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.notice}>
          <Ionicons name="information-circle-outline" size={17} color={Colors.turmericText} />
          <Text style={styles.noticeText}>
            Simulated visual inspection prototype. Final jar-lot release requires human QA inspector sign-off.
          </Text>
        </View>

        <View style={styles.sampleCard}>
          <Image source={{ uri: IMAGES.pickleJar }} style={styles.jarImg} contentFit="cover" />
          <View style={styles.overlayRow}>
            <StatusBadge
              label={
                disposition === 'APPROVED'
                  ? 'QA APPROVED'
                  : disposition === 'HOLD'
                  ? 'LOT ON HOLD'
                  : 'INSPECTION DEMO'
              }
              tone={
                disposition === 'APPROVED'
                  ? 'green'
                  : disposition === 'HOLD'
                  ? 'red'
                  : 'amber'
              }
            />
            <Text style={styles.batchTag}>Batch BAT-AVA-260616-03</Text>
          </View>
        </View>

        <Button
          title={scanned ? 'Re-run simulated jar capture' : 'Run simulated jar inspection'}
          variant="secondary"
          fullWidth
          leftIcon={<Ionicons name="camera-outline" size={18} color={Colors.primaryGreen} />}
          onPress={() => {
            setScanned(true);
            setDisposition('PENDING');
            showToast('Simulated inspection scan refreshed');
          }}
          style={{ marginVertical: 14 }}
        />

        {scanned && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Inspection checks (Sample #J-48)</Text>
            {[
              { label: 'Induction cap seal alignment', status: 'PASS', detail: '99.2% concentric seal' },
              { label: 'Neck oil-wipe cleanliness', status: 'PASS', detail: 'Zero oil residue detected' },
              { label: 'MRP & FSSAI batch stamp legibility', status: 'REVIEW', detail: 'Low contrast near date edge — verify visually' },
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
                  title="Approve lot"
                  compact
                  onPress={() => {
                    setDisposition('APPROVED');
                    showToast('Human QA approval recorded for Batch BAT-AVA-260616-03');
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Hold for re-label"
                  variant="danger"
                  compact
                  onPress={() => {
                    setDisposition('HOLD');
                    showToast('Jar lot held for manual label check');
                  }}
                />
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  notice: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Colors.turmericBanner,
    borderWidth: 1,
    borderColor: '#EAD5A1',
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
  },
  noticeText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.turmericText, flex: 1, lineHeight: 16 },
  sampleCard: {
    marginTop: 14,
    height: 196,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: Colors.darkGreen,
  },
  jarImg: { width: '100%', height: '100%' },
  overlayRow: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(23, 62, 41, 0.85)',
    padding: 10,
    borderRadius: Radii.md,
  },
  batchTag: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.white },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 12,
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  chkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  chkLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  chkDetail: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
