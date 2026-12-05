import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerComplaintsScreen() {
  const router = useRouter();
  const complaints = useAppStore((s) => s.manufacturerComplaints);
  const updateComplaintSeverity = useAppStore((s) => s.updateComplaintSeverity);

  const openCount = complaints.filter((c) => c.severity !== 'RESOLVED').length;

  return (
    <View style={styles.root}>
      <TopBar title="Customer Complaints" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryCard}>
          <Text style={styles.sumKicker}>QUALITY FEEDBACK TRIAGE</Text>
          <Text style={styles.sumVal}>{openCount} open reports</Text>
          <Text style={styles.sumSub}>
            Linked directly to production batches for root-cause corrective action
          </Text>
        </View>

        <View style={styles.disclaimerBox}>
          <Ionicons name="sparkles-outline" size={16} color={Colors.turmericText} />
          <Text style={styles.disclaimerText}>
            Suggested categories are demo-assisted classifications and always require human QA verification before batch recall or CAPA.
          </Text>
        </View>

        {complaints.map((cmp) => {
          const tone =
            cmp.severity === 'HIGH' ? 'red' : cmp.severity === 'RESOLVED' ? 'green' : 'amber';
          return (
            <View key={cmp.id} style={styles.card}>
              <View style={styles.topRow}>
                <Text style={styles.cmpId}>{cmp.id} · {cmp.customerCity}</Text>
                <StatusBadge label={cmp.severity} tone={tone} />
              </View>
              <Text style={styles.prodName}>{cmp.productName}</Text>
              <Text style={styles.quote}>{cmp.quote}</Text>
              <View style={styles.catBadge}>
                <Text style={styles.catText}>{cmp.suggestedCategory}</Text>
              </View>

              <Pressable
                onPress={() => router.push(`/manufacturer/batch/${cmp.linkedBatch}` as any)}
                style={styles.batchLink}
              >
                <Ionicons name="flask-outline" size={14} color={Colors.primaryGreen} />
                <Text style={styles.batchLinkText}>Inspect Batch {cmp.linkedBatch} →</Text>
              </Pressable>

              {cmp.severity !== 'RESOLVED' && (
                <View style={styles.actions}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Mark resolved"
                      compact
                      onPress={() => updateComplaintSeverity(cmp.id, 'RESOLVED')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Escalate High"
                      variant="secondary"
                      compact
                      onPress={() => updateComplaintSeverity(cmp.id, 'HIGH')}
                    />
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  summaryCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
  },
  sumKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  sumVal: { fontFamily: Fonts.serif, fontSize: 28, color: Colors.white },
  sumSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  disclaimerBox: {
    marginVertical: 12,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Colors.turmericBanner,
    borderWidth: 1,
    borderColor: '#EAD5A1',
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
  },
  disclaimerText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.turmericText, flex: 1, lineHeight: 16 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    marginBottom: 12,
    gap: 8,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cmpId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted },
  prodName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
  quote: { fontFamily: Fonts.serifItalic, fontSize: 15, color: Colors.darkGreen },
  catBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.creamWarm,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
  },
  catText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Colors.ink },
  batchLink: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  batchLinkText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
