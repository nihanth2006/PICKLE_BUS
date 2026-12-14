import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { newPhase1InventoryService } from '@/services/newPhase1InventoryService';
import { SupplierOrder } from '@/types';
import { formatWeight } from '@/utils/format';

export default function SupplierDispatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const orders = useAppStore((s) => s.supplierOrders);
  const recordDispatch = useAppStore((s) => s.recordDispatch);
  const showToast = useAppStore((s) => s.showToast);

  const [livePo, setLivePo] = useState<SupplierOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    newPhase1InventoryService.getPurchaseOrders('supplier').then((list) => {
      const found = list.find((o) => o.id === id);
      if (found) {
        setLivePo(found);
        if (found.deliveryBy) setExpectedDate(found.deliveryBy);
      }
    });
  }, [id]);

  const po = livePo ?? orders.find((o) => o.id === id);

  const [vehicleRef, setVehicleRef] = useState('AP 03 TX 4582');
  const [packages, setPackages] = useState('60 ventilated crates');
  const [expectedDate, setExpectedDate] = useState(po?.deliveryBy ?? '20 June 2026');
  const [lotVerified, setLotVerified] = useState(true);

  if (!po) {
    return (
      <BurgundyCanvas>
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
      </BurgundyCanvas>
    );
  }

  const handleDispatch = async () => {
    if (!vehicleRef.trim() || !packages.trim()) {
      showToast('Enter vehicle registration and package count');
      return;
    }
    if (livePo) {
      setSubmitting(true);
      const res = await newPhase1InventoryService.updatePurchaseOrderStatus(livePo.id, 'DISPATCHED', {
        vehicleRef: vehicleRef.trim(),
        notes: `${packages.trim()} · Expected delivery ${expectedDate.trim()}`,
      });
      setSubmitting(false);
      if (!res.ok) {
        showToast(res.error || 'Failed to persist shipment dispatch.');
        return;
      }
      showToast(`Shipment #${livePo.id} dispatched! Manufacturer can confirm arrival and inspect.`);
      router.replace(`/supplier/order/${livePo.id}` as any);
      return;
    }
    recordDispatch(po.id, vehicleRef.trim(), packages.trim(), expectedDate.trim());
    router.replace('/supplier/(tabs)/deliveries');
  };

  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title="Dispatch Management" showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.poCard}>
            <FrostedBackdrop variant="elevated" intensity={28} />
            <Text style={styles.kicker}>DISPATCH FOR PURCHASE ORDER</Text>
            <Text style={styles.poTitle}>{po.id} · {po.manufacturerName}</Text>
            <Text style={styles.poSub}>
              {formatWeight(po.quantityKg)} {po.ingredientName} ({po.lotId})
            </Text>
            <Text style={styles.poDest}>Destination: {po.address}</Text>
          </View>

          <View style={styles.checkCard}>
            <FrostedBackdrop intensity={20} />
            <Ionicons
              name={lotVerified ? 'checkbox' : 'square-outline'}
              size={20}
              color={lotVerified ? Burgundy.mintText : Burgundy.creamMuted}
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
            <FrostedBackdrop intensity={22} />
            <Text style={styles.label}>Transport vehicle registration</Text>
            <TextInput
              value={vehicleRef}
              onChangeText={setVehicleRef}
              placeholder="e.g. AP 03 TX 4582"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Packages / crates loaded</Text>
            <TextInput
              value={packages}
              onChangeText={setPackages}
              placeholder="e.g. 60 ventilated crates"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>Expected delivery date</Text>
            <TextInput
              value={expectedDate}
              onChangeText={setExpectedDate}
              placeholder="e.g. 20 June 2026"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
          </View>

          <Button
            title={submitting ? 'Dispatching Shipment...' : 'Confirm & dispatch shipment'}
            fullWidth
            loading={submitting}
            disabled={!lotVerified || submitting}
            leftIcon={<Ionicons name="car-outline" size={18} color={Burgundy.creamBtnText} />}
            onPress={handleDispatch}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  poCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(24),
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  poTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
  poSub: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  poDest: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 4 },
  checkCard: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Burgundy.mintBg,
    borderWidth: 1,
    borderColor: 'rgba(167, 227, 184, 0.35)',
    borderRadius: Radii.lg,
    padding: 14,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  checkTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.mintText },
  checkSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, marginTop: 2 },
  formCard: {
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft, marginTop: 6 },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
});
