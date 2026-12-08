import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerSettingsScreen() {
  const auditLogs = useAppStore((s) => s.auditLogs);
  const resetDemoData = useAppStore((s) => s.resetDemoData);

  const [strictSaltGate, setStrictSaltGate] = useState(true);
  const [requireLotScan, setRequireLotScan] = useState(true);

  return (
    <BurgundyCanvas>
      <TopBar title="Plant Settings & Audit" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>Team & approval permissions</Text>
          {[
            { name: 'K. Narayana', role: 'Owner · Final Batch Release & POs', badge: 'ADMIN' },
            { name: 'R. Prasad', role: 'QA Lead · Validation & Lab Checks', badge: 'QA' },
            { name: 'K. Madhavi', role: 'Floor Supervisor · Batch Logging', badge: 'OPS' },
          ].map((m, idx, arr) => (
            <View key={m.name} style={[styles.memberRow, idx === arr.length - 1 && styles.rowLast]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.memberName}>{m.name}</Text>
                <Text style={styles.memberRole}>{m.role}</Text>
              </View>
              <StatusBadge label={m.badge} tone="green" />
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>Quality tolerance gates</Text>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Enforce salt & pH tolerance lock</Text>
              <Text style={styles.switchSub}>Require Owner/QA override if variance exceeds ±10%</Text>
            </View>
            <Switch
              value={strictSaltGate}
              onValueChange={setStrictSaltGate}
              trackColor={{ false: Burgundy.creamSubtle, true: Burgundy.chilliRed }}
              thumbColor={Burgundy.cream}
            />
          </View>
          <View style={[styles.switchRow, styles.rowLast]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Mandatory supplier lot linkage</Text>
              <Text style={styles.switchSub}>Every batch requires FPO lot IDs before start</Text>
            </View>
            <Switch
              value={requireLotScan}
              onValueChange={setRequireLotScan}
              trackColor={{ false: Burgundy.creamSubtle, true: Burgundy.chilliRed }}
              thumbColor={Burgundy.cream}
            />
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>Plant audit trail ({auditLogs.length} entries)</Text>
          {auditLogs.slice(0, 8).map((log, idx, arr) => (
            <View key={log.id} style={[styles.logRow, idx === arr.length - 1 && styles.rowLast]}>
              <View style={styles.logHead}>
                <Text style={styles.logActor}>{log.actor}</Text>
                <Text style={styles.logTime}>{log.timestamp}</Text>
              </View>
              <Text style={styles.logAction}>
                {log.action} · <Text style={styles.logTarget}>{log.targetId}</Text>
              </Text>
            </View>
          ))}
        </View>

        <Button
          title="Reset all prototype demo data"
          variant="secondary"
          fullWidth
          onPress={resetDemoData}
          style={{ marginTop: 14 }}
        />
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
  card: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.card(Radii.lg),
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, marginBottom: 2 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  memberName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  memberRole: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  switchLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  switchSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 1 },
  logRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
    gap: 2,
  },
  logHead: { flexDirection: 'row', justifyContent: 'space-between' },
  logActor: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  logTime: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  logAction: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  logTarget: { fontFamily: Fonts.sansBold, color: Burgundy.goldLight },
});
