import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <View style={styles.root}>
      <TopBar title="Plant Settings & Audit" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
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
          <Text style={styles.cardTitle}>Quality tolerance gates</Text>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Enforce salt & pH tolerance lock</Text>
              <Text style={styles.switchSub}>Require Owner/QA override if variance exceeds ±10%</Text>
            </View>
            <Switch
              value={strictSaltGate}
              onValueChange={setStrictSaltGate}
              trackColor={{ false: Colors.line, true: Colors.primaryGreen }}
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
              trackColor={{ false: Colors.line, true: Colors.primaryGreen }}
            />
          </View>
        </View>

        <View style={styles.card}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  card: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink, marginBottom: 2 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  memberName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  memberRole: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  switchLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  switchSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, marginTop: 1 },
  logRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
    gap: 2,
  },
  logHead: { flexDirection: 'row', justifyContent: 'space-between' },
  logActor: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  logTime: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.muted },
  logAction: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  logTarget: { fontFamily: Fonts.sansBold, color: Colors.primaryGreen },
});
