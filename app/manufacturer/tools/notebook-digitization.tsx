import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

interface LogRow {
  id: string;
  item: string;
  qty: string;
  lot: string;
}

export default function NotebookDigitizationScreen() {
  const showToast = useAppStore((s) => s.showToast);

  const [rows, setRows] = useState<LogRow[]>([
    { id: 'r1', item: 'Raw Mango (cut)', qty: '34 kg', lot: 'LOT-MNG-2026-032' },
    { id: 'r2', item: 'Rock Salt', qty: '4.8 kg', lot: 'LOT-SLT-2026-003' },
    { id: 'r3', item: 'Guntur Red Chilli Powder', qty: '3.6 kg', lot: 'LOT-RCP-2026-007' },
  ]);
  const [imported, setImported] = useState(false);

  const updateQty = (id: string, qty: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, qty } : r)));
  };

  return (
    <View style={styles.root}>
      <TopBar title="Notebook Digitization" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.notice}>
          <Ionicons name="journal-outline" size={17} color={Colors.turmericText} />
          <Text style={styles.noticeText}>
            Simulated floor-register capture. Edit handwritten quantities below before importing into batch records.
          </Text>
        </View>

        <View style={styles.captureBox}>
          <Ionicons name="document-text-outline" size={32} color={Colors.goldLight} />
          <Text style={styles.captureTitle}>Kitchen Register · Page #18 (16 Jun)</Text>
          <Text style={styles.captureSub}>
            Operator: R. Prasad · Linked to BAT-AVA-260616-03
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Extracted handwritten entries</Text>
            <StatusBadge
              label={imported ? 'IMPORTED' : 'EDITABLE'}
              tone={imported ? 'green' : 'blue'}
            />
          </View>

          {rows.map((row) => (
            <View key={row.id} style={styles.rowItem}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{row.item}</Text>
                <Text style={styles.itemLot}>{row.lot}</Text>
              </View>
              <TextInput
                value={row.qty}
                onChangeText={(val) => updateQty(row.id, val)}
                style={styles.qtyInput}
              />
            </View>
          ))}
        </View>

        <Button
          title={imported ? 'Entries imported to batch log' : 'Confirm & import to batch record'}
          fullWidth
          disabled={imported}
          onPress={() => {
            setImported(true);
            showToast('Digitized register entries imported to BAT-AVA-260616-03');
          }}
        />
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
  captureBox: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  captureTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.white },
  captureSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  card: {
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 10,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  itemLot: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  qtyInput: {
    width: 88,
    height: 38,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.darkGreen,
    textAlign: 'right',
  },
});
