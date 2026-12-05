import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function SupplierOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const orders = useAppStore((s) => s.supplierOrders);
  const acceptSupplierOrder = useAppStore((s) => s.acceptSupplierOrder);
  const createInvoice = useAppStore((s) => s.createInvoice);
  const setActiveConversation = useAppStore((s) => s.setActiveConversation);

  const po = orders.find((o) => o.id === id);

  if (!po) {
    return (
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
    );
  }

  const tone =
    po.status === 'COMPLETED' ? 'green' : po.status === 'NEW' ? 'amber' : 'blue';

  const handleChat = () => {
    setActiveConversation('conv-1');
    router.push('/shared/chat');
  };

  const handleCreateInvoice = () => {
    createInvoice(po.manufacturerName, po.id, po.totalValue);
    router.push('/supplier/invoices');
  };

  return (
    <View style={styles.root}>
      <TopBar title={po.id} showBack avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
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
          <Text style={styles.cardHeading}>Payment terms</Text>
          <Text style={styles.termsText}>{po.paymentTerms}</Text>
        </View>

        <View style={styles.actions}>
          {po.status === 'NEW' && (
            <Button
              title="Accept order & reserve stock"
              fullWidth
              leftIcon={<Ionicons name="checkmark-circle-outline" size={18} color={Colors.white} />}
              onPress={() => acceptSupplierOrder(po.id)}
            />
          )}

          {(po.status === 'CONFIRMED' || po.status === 'PREPARING') && (
            <Button
              title="Prepare & record dispatch"
              fullWidth
              leftIcon={<Ionicons name="car-outline" size={18} color={Colors.white} />}
              onPress={() => router.push(`/supplier/dispatch/${po.id}` as any)}
            />
          )}

          <Button
            title="Generate GST invoice"
            variant="secondary"
            fullWidth
            leftIcon={<Ionicons name="receipt-outline" size={17} color={Colors.primaryGreen} />}
            onPress={handleCreateInvoice}
          />

          <Button
            title="Discuss order in business chat"
            variant="ghost"
            fullWidth
            leftIcon={<Ionicons name="chatbubble-outline" size={17} color={Colors.primaryGreen} />}
            onPress={handleChat}
          />
        </View>
      </ScrollView>
    </View>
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
    gap: 4,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  poId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.goldLight },
  buyer: { fontFamily: Fonts.serif, fontSize: 23, color: Colors.white, marginTop: 4 },
  address: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  dates: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.goldLight, marginTop: 6 },
  card: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  itemRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  img: { width: 58, height: 58, borderRadius: Radii.md, backgroundColor: Colors.creamDark },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
  itemGrade: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.primaryGreen },
  itemLot: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  lineBreak: { height: 1, backgroundColor: Colors.line, marginVertical: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lbl: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  val: { fontFamily: Fonts.sansSemiBold, fontSize: 13, color: Colors.ink },
  totalRow: { borderTopWidth: 1, borderTopColor: Colors.line, paddingTop: 10, marginTop: 4 },
  totalLbl: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  totalVal: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.darkGreen },
  cardHeading: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  termsText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, lineHeight: 18 },
  actions: { gap: 10, marginTop: 18 },
});
