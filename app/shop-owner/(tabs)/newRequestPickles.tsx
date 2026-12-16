import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

const PACKET_SIZES = ['20 g', '30 g', '40 g', '50 g', '60 g', '70 g', '100 g', '500 g', '1 kg'];

export default function ShopOwnerRequestPicklesScreen() {
  const shopProfile = useAppStore((s) => s.shopProfile);
  const customerProducts = useAppStore((s) => s.customerProducts || []);
  const createOutletRequest = useAppStore((s) => s.createOutletRequest);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedProduct, setSelectedProduct] = useState(customerProducts[0]?.name || 'Avakaya Mango Pickle');
  const [packetSize, setPacketSize] = useState('100 g');
  const [packetCount, setPacketCount] = useState('20');
  const [deliveryDate, setDeliveryDate] = useState('2026-12-25');
  const [message, setMessage] = useState('Please include GST tax invoice with delivery.');

  const unitPrice = 120; // estimated unit price per packet
  const parsedCount = parseInt(packetCount, 10) || 0;
  const estimatedAmount = parsedCount * unitPrice;

  const handleSubmit = () => {
    if (parsedCount <= 0) {
      showToast('Enter a valid packet quantity');
      return;
    }
    const prod = customerProducts.find((p) => p.name === selectedProduct) || customerProducts[0];
    createOutletRequest({
      id: `req-${Date.now()}`,
      shopId: shopProfile?.id || 'shop-1',
      shopName: shopProfile?.shopName || 'Sri Balaji General Stores',
      ownerName: shopProfile?.ownerName || 'K. Suresh',
      manufacturerId: 'mfg-1',
      productId: prod?.id || 'prod-1',
      productName: selectedProduct,
      packetSize,
      packetCount: parsedCount,
      preferredDeliveryDate: deliveryDate,
      estimatedAmountInr: estimatedAmount,
      message,
      status: 'NEW',
      createdAt: new Date().toISOString(),
    });
    showToast('Pickle stock request sent to manufacturer');
  };

  return (
    <BurgundyCanvas>
      <TopBar title="Request Pickle Stock" showBack avatarText="RP" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.heading}>New Stock Request Form</Text>

          <Text style={styles.label}>Select Pickle Variety *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {customerProducts.slice(0, 10).map((p) => {
              const active = p.name === selectedProduct;
              return (
                <View
                  key={p.id}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                    onPress={() => setSelectedProduct(p.name)}
                  >
                    {p.name}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          <Text style={styles.label}>Packet Size *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {PACKET_SIZES.map((sz) => {
              const active = sz === packetSize;
              return (
                <View
                  key={sz}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                    onPress={() => setPacketSize(sz)}
                  >
                    {sz}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          <Text style={styles.label}>Number of Packets *</Text>
          <TextInput
            value={packetCount}
            onChangeText={setPacketCount}
            keyboardType="numeric"
            style={styles.input}
            placeholderTextColor={Burgundy.creamMuted}
          />

          <Text style={styles.label}>Preferred Delivery Date (YYYY-MM-DD) *</Text>
          <TextInput
            value={deliveryDate}
            onChangeText={setDeliveryDate}
            style={styles.input}
            placeholderTextColor={Burgundy.creamMuted}
          />

          <Text style={styles.label}>Optional Note to Manufacturer</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            style={[styles.input, { minHeight: 64, paddingTop: 10, textAlignVertical: 'top' }]}
            placeholderTextColor={Burgundy.creamMuted}
          />

          <View style={styles.summaryBox}>
            <Text style={styles.summaryText}>Estimated Total: ₹{estimatedAmount.toLocaleString('en-IN')}</Text>
          </View>

          <Button
            title="Submit Stock Request"
            fullWidth
            onPress={handleSubmit}
            leftIcon={<Ionicons name="send-outline" size={17} color={Burgundy.creamBtnText} />}
          />
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 100 },
  card: {
    marginTop: 14,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(20),
  },
  heading: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginBottom: 2 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: Burgundy.creamSoft, marginTop: 4 },
  chipScroll: { flexDirection: 'row', marginVertical: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginRight: 6,
  },
  chipActive: { backgroundColor: Burgundy.gold, borderColor: Burgundy.goldLight },
  chipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  chipTextActive: { fontFamily: Fonts.sansBold, color: Burgundy.creamBtnText },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  summaryBox: {
    backgroundColor: Burgundy.glassDark,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    marginVertical: 4,
  },
  summaryText: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.goldLight },
});
