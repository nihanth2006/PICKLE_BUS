import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { newPhase1InventoryService } from '@/services/newPhase1InventoryService';
import { SupplierOrder } from '@/types';
import { formatINR, formatWeight } from '@/utils/format';

export default function SupplierOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const orders = useAppStore((s) => s.supplierOrders);
  const acceptSupplierOrder = useAppStore((s) => s.acceptSupplierOrder);
  const createInvoice = useAppStore((s) => s.createInvoice);
  const setActiveConversation = useAppStore((s) => s.setActiveConversation);
  const showToast = useAppStore((s) => s.showToast);

  const [livePo, setLivePo] = useState<SupplierOrder | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadLivePo = useCallback(async () => {
    if (!id) return;
    const list = await newPhase1InventoryService.getPurchaseOrders('supplier');
    const found = list.find((item) => item.id === id);
    setLivePo(found ?? null);
  }, [id]);

  useEffect(() => {
    loadLivePo();
  }, [loadLivePo]);

  useFocusEffect(
    useCallback(() => {
      loadLivePo();
    }, [loadLivePo])
  );

  const po = livePo ?? orders.find((o) => o.id === id);

  if (!po) {
    return (
      <BurgundyCanvas>
        <View style={styles.root}>
          <TopBar title="Purchase Order" showBack avatarText="GS" />
          <EmptyState
            icon="clipboard-outline"
            title="Order not found"
            description="This purchase order could not be found."
            actionLabel="Back to orders"
            onAction={() => router.back()}
          />
        </View>
      </BurgundyCanvas>
    );
  }

  const normalizedStatus = String(po.status || '').toUpperCase();
  const tone =
    normalizedStatus === 'COMPLETED' || normalizedStatus === 'RECEIVED'
      ? 'green'
      : normalizedStatus === 'NEW'
      ? 'amber'
      : 'blue';

  const handleChat = () => {
    setActiveConversation('conv-1');
    router.push('/shared/chat');
  };

  const handleCreateInvoice = () => {
    createInvoice(po.manufacturerName, po.id, po.totalValue);
    router.push('/supplier/invoices');
  };

  const handleMarkDelivered = async () => {
    setUpdatingStatus(true);
    const res = await newPhase1InventoryService.updatePurchaseOrderStatus(po.id, 'DELIVERED');
    setUpdatingStatus(false);
    if (!res.ok) {
      showToast(res.error || 'Could not mark shipment delivered.');
      return;
    }
    showToast(`Order #${po.id} marked DELIVERED. Manufacturer can now inspect and receive.`);
    loadLivePo();
  };

  return (
    <BurgundyCanvas>
      <View style={styles.root}>
        <TopBar title={po.id} showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <View style={styles.heroTop}>
            <Text style={styles.poId}>{po.id}</Text>
            <StatusBadge label={po.status} tone={tone} />
          </View>
          <Text style={styles.buyer}>{po.manufacturerName}</Text>
          <Text style={styles.address}>{po.address}</Text>
          <Text style={styles.dates}>
            Issued {po.createdDate} · Deliver by {po.deliveryBy}
          </Text>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop intensity={22} />
          <View style={styles.itemRow}>
            <Image source={{ uri: po.image }} style={styles.img} contentFit="cover" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.itemName}>{po.ingredientName}</Text>
              <Text style={styles.itemGrade}>{po.grade}</Text>
              <Text style={styles.itemLot}>Lot {po.lotId}</Text>
            </View>
          </View>

          <View style={styles.lineBreak} />

          <View style={styles.row}>
            <Text style={styles.lbl}>Quantity</Text>
            <Text style={styles.val}>{formatWeight(po.quantityKg)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.lbl}>Agreed unit rate</Text>
            <Text style={styles.val}>{formatINR(po.pricePerKg)}/kg</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.lbl}>Freight & crate charge</Text>
            <Text style={styles.val}>{formatINR(po.deliveryCharge)}</Text>
          </View>
          <View style={[styles.row, styles.totalRow]}>
            <Text style={styles.totalLbl}>Total PO value</Text>
            <Text style={styles.totalVal}>{formatINR(po.totalValue)}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop intensity={22} />
          <Text style={styles.cardHeading}>Payment terms</Text>
          <Text style={styles.termsText}>{po.paymentTerms}</Text>
        </View>

        <View style={styles.actions}>
          {normalizedStatus === 'NEW' && (
            <Button
              title="Accept order & reserve stock"
              fullWidth
              leftIcon={<Ionicons name="checkmark-circle-outline" size={18} color={Burgundy.creamBtnText} />}
              onPress={() => acceptSupplierOrder(po.id)}
            />
          )}

          {(normalizedStatus === 'CONFIRMED' || normalizedStatus === 'ACCEPTED' || normalizedStatus === 'PREPARING') && (
            <Button
              title="Prepare & record dispatch"
              fullWidth
              leftIcon={<Ionicons name="car-outline" size={18} color={Burgundy.creamBtnText} />}
              onPress={() => router.push(`/supplier/dispatch/${po.id}` as any)}
            />
          )}

          {(normalizedStatus === 'DISPATCHED' || normalizedStatus === 'IN_TRANSIT') && (
            <Button
              title={updatingStatus ? 'Updating Delivery...' : 'Mark Shipment Delivered'}
              loading={updatingStatus}
              fullWidth
              leftIcon={<Ionicons name="checkmark-done-outline" size={18} color={Burgundy.creamBtnText} />}
              onPress={handleMarkDelivered}
            />
          )}

          {normalizedStatus !== 'NEW' && normalizedStatus !== 'CANCELLED' && normalizedStatus !== 'REJECTED' && (
            <Button
              title="Open Live 5-Step Delivery Tracker"
              fullWidth
              leftIcon={<Ionicons name="navigate-circle-outline" size={18} color={Burgundy.creamBtnText} />}
              onPress={() =>
                router.push({
                  pathname: '/supplier/newDeliveryDetails',
                  params: { poId: po.id },
                })
              }
            />
          )}

          <Button
            title="Generate GST invoice"
            variant="secondary"
            fullWidth
            leftIcon={<Ionicons name="receipt-outline" size={17} color={Burgundy.cream} />}
            onPress={handleCreateInvoice}
          />

          <Button
            title="Discuss order in business chat"
            variant="ghost"
            fullWidth
            leftIcon={<Ionicons name="chatbubble-outline" size={17} color={Burgundy.goldLight} />}
            onPress={handleChat}
          />
        </View>
        </ScrollView>
      </View>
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
  heroCard: {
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
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  poId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  buyer: { fontFamily: Fonts.serif, fontSize: 23, color: Burgundy.cream, marginTop: 4 },
  address: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  dates: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight, marginTop: 6 },
  card: {
    marginTop: 14,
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
  itemRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  img: { width: 58, height: 58, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  itemGrade: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.goldLight },
  itemLot: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  lineBreak: { height: 1, backgroundColor: Burgundy.glassBorder, marginVertical: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lbl: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  val: { fontFamily: Fonts.sansSemiBold, fontSize: 13, color: Burgundy.cream },
  totalRow: { borderTopWidth: 1, borderTopColor: Burgundy.glassBorder, paddingTop: 10, marginTop: 4 },
  totalLbl: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  totalVal: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.goldLight },
  cardHeading: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  termsText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  actions: { gap: 10, marginTop: 18 },
});
