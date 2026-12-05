import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatWeight } from '@/utils/format';

export default function SupplierDispatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const orders = useAppStore((s) => s.supplierOrders);
  const recordDispatch = useAppStore((s) => s.recordDispatch);
  const showToast = useAppStore((s) => s.showToast);

  const po = orders.find((o) => o.id === id);

  const [vehicleRef, setVehicleRef] = useState('AP 03 TX 4582');
  const [packages, setPackages] = useState('60 ventilated crates');
  const [expectedDate, setExpectedDate] = useState(po?.deliveryBy ?? '20 June 2026');
  const [lotVerified, setLotVerified] = useState(true);

  if (!po) {
    return (
      <View style={styles.root}>
        <TopBar title="Record Dispatch" showBack avatarText="GS" />
        <EmptyState
          icon="car-outline"
          title="Order not found"
          description="Unable to locate the purchase order for dispatch."
          actionLabel="Back to orders"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const handleDispatch = () => {
    if (!vehicleRef.trim() || !packages.trim()) {
      showToast('Enter vehicle registration and package count');
      return;
    }
    recordDispatch(po.id, vehicleRef.trim(), packages.trim(), expectedDate.trim());
    router.replace('/supplier/(tabs)/deliveries');
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TopBar title="Dispatch Management" showBack avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.poCard}>
          <Text style={styles.kicker}>DISPATCH FOR PURCHASE ORDER</Text>
          <Text style={styles.poTitle}>{po.id} · {po.manufacturerName}</Text>
          <Text style={styles.poSub}>
            {formatWeight(po.quantityKg)} {po.ingredientName} ({po.lotId})
          </Text>
          <Text style={styles.poDest}>Destination: {po.address}</Text>
        </View>

        <View style={styles.checkCard}>
          <Ionicons
            name={lotVerified ? 'checkbox' : 'square-outline'}
            size={20}
            color={Colors.primaryGreen}
            onPress={() => setLotVerified((v) => !v)}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.checkTitle}>Reserved stock & QA lot tags verified</Text>
            <Text style={styles.checkSub}>
              Lot {po.lotId} matched to Chittoor QA record prior to loading.
            </Text>
          </View>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.label}>Transport vehicle registration</Text>
          <TextInput
            value={vehicleRef}
            onChangeText={setVehicleRef}
            placeholder="e.g. AP 03 TX 4582"
            style={styles.input}
          />

          <Text style={styles.label}>Packages / crates loaded</Text>
          <TextInput
            value={packages}
            onChangeText={setPackages}
            placeholder="e.g. 60 ventilated crates"
            style={styles.input}
          />

          <Text style={styles.label}>Expected delivery date</Text>
          <TextInput
            value={expectedDate}
            onChangeText={setExpectedDate}
            placeholder="e.g. 20 June 2026"
            style={styles.input}
          />
        </View>

        <Button
          title="Confirm & dispatch shipment"
          fullWidth
          disabled={!lotVerified}
          leftIcon={<Ionicons name="car-outline" size={18} color={Colors.white} />}
          onPress={handleDispatch}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  poCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  poTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Colors.white },
  poSub: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.mintText },
  poDest: { fontFamily: Fonts.sans, fontSize: 11, color: '#B7C8BC', marginTop: 4 },
  checkCard: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.paleGreen,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    borderRadius: Radii.lg,
    padding: 14,
  },
  checkTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.darkGreen },
  checkSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, marginTop: 2 },
  formCard: {
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted, marginTop: 6 },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 13,
    color: Colors.ink,
  },
});
