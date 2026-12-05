import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { formatINR } from '@/utils/format';

export default function CostSimulatorScreen() {
  const [jarsStr, setJarsStr] = useState('160');
  const [sellingPriceStr, setSellingPriceStr] = useState('249');
  const [ingredientsStr, setIngredientsStr] = useState('13400');
  const [packagingStr, setPackagingStr] = useState('4480');
  const [labourStr, setLabourStr] = useState('2800');
  const [utilitiesStr, setUtilitiesStr] = useState('950');
  const [transportStr, setTransportStr] = useState('1600');
  const [overheadStr, setOverheadStr] = useState('1200');

  const jars = Math.max(1, Number(jarsStr) || 1);
  const sellingPrice = Math.max(1, Number(sellingPriceStr) || 1);
  const totalBatchCost =
    (Number(ingredientsStr) || 0) +
    (Number(packagingStr) || 0) +
    (Number(labourStr) || 0) +
    (Number(utilitiesStr) || 0) +
    (Number(transportStr) || 0) +
    (Number(overheadStr) || 0);

  const costPerJar = totalBatchCost / jars;
  const grossProfitPerJar = sellingPrice - costPerJar;
  const grossMarginPct = ((grossProfitPerJar / sellingPrice) * 100).toFixed(1);
  const markupPct = costPerJar > 0 ? ((grossProfitPerJar / costPerJar) * 100).toFixed(1) : '0.0';

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TopBar title="Recipe Cost Simulator" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Live Output Hero */}
        <View style={styles.heroCard}>
          <Text style={styles.kicker}>LIVE BATCH UNIT ECONOMICS · 500 G JAR</Text>
          <View style={styles.heroGrid}>
            <View style={styles.heroMetric}>
              <Text style={styles.heroVal}>{formatINR(totalBatchCost)}</Text>
              <Text style={styles.heroLbl}>Total batch cost</Text>
            </View>
            <View style={styles.heroMetric}>
              <Text style={styles.heroVal}>{formatINR(costPerJar)}</Text>
              <Text style={styles.heroLbl}>Cost per jar</Text>
            </View>
          </View>
          <View style={styles.marginRow}>
            <View style={styles.marginPill}>
              <Text style={styles.marginText}>Gross margin: {grossMarginPct}%</Text>
            </View>
            <View style={styles.marginPill}>
              <Text style={styles.marginText}>Markup: {markupPct}%</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Batch yield & MRP</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Output jars (500 g)</Text>
              <TextInput
                value={jarsStr}
                onChangeText={setJarsStr}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Selling price / jar (₹)</Text>
              <TextInput
                value={sellingPriceStr}
                onChangeText={setSellingPriceStr}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cost components (₹ per batch)</Text>
          {[
            ['Raw ingredients (mango, chilli, oil, spices)', ingredientsStr, setIngredientsStr],
            ['Glass jars, caps & labels', packagingStr, setPackagingStr],
            ['Floor & kitchen labour', labourStr, setLabourStr],
            ['Utilities & steam curing', utilitiesStr, setUtilitiesStr],
            ['Inbound & outbound transport', transportStr, setTransportStr],
            ['Plant overhead allocation', overheadStr, setOverheadStr],
          ].map(([label, val, setter]) => (
            <View key={String(label)} style={styles.costRow}>
              <Text style={styles.costLbl}>{label as string}</Text>
              <TextInput
                value={val as string}
                onChangeText={setter as (v: string) => void}
                keyboardType="numeric"
                style={styles.costInput}
              />
            </View>
          ))}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  heroCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 10,
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  heroGrid: { flexDirection: 'row', gap: 14 },
  heroMetric: { flex: 1, gap: 2 },
  heroVal: { fontFamily: Fonts.serif, fontSize: 28, color: Colors.white },
  heroLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.mintText },
  marginRow: { flexDirection: 'row', gap: 8 },
  marginPill: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  marginText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.goldLight },
  card: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 10,
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  row: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted, marginBottom: 4 },
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.ink,
  },
  costRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  costLbl: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.ink, flex: 1 },
  costInput: {
    width: 96,
    height: 40,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.darkGreen,
    textAlign: 'right',
  },
});
