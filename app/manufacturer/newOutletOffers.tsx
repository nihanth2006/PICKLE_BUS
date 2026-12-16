import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

const PACKET_SIZES = ['20 g', '30 g', '40 g', '50 g', '60 g', '70 g', '100 g', '500 g', '1 kg'];

export default function ManufacturerOutletOffersScreen() {
  const customerProducts = useAppStore((s) => s.customerProducts || []);
  const createOutletOffer = useAppStore((s) => s.createOutletOffer);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedProduct, setSelectedProduct] = useState(customerProducts[0]?.name || 'Avakaya Mango Pickle');
  const [packetSize, setPacketSize] = useState('100 g');
  const [packetCount, setPacketCount] = useState('100');
  const [pricePerPacket, setPricePerPacket] = useState('120');

  const parsedCount = parseInt(packetCount, 10) || 0;
  const parsedPrice = parseInt(pricePerPacket, 10) || 0;
  const totalValue = parsedCount * parsedPrice;

  const handlePublish = () => {
    if (parsedCount <= 0 || parsedPrice <= 0) {
      showToast('Enter valid packet count and price');
      return;
    }
    const prod = customerProducts.find((p) => p.name === selectedProduct) || customerProducts[0];
    createOutletOffer({
      id: `offer-${Date.now()}`,
      manufacturerId: 'mfg-1',
      productId: prod?.id || 'prod-1',
      productName: selectedProduct,
      batchId: 'BATCH-2026-042',
      packetSize,
      packetCount: parsedCount,
      pricePerPacket: parsedPrice,
      totalQuantityKg: (parsedCount * 100) / 1000,
      totalValueInr: totalValue,
      reportingPeriod: '2 months',
      manufacturingDate: '2026-05-10',
      expiryDate: '2027-05-10',
      status: 'Active',
      createdAt: new Date().toISOString(),
    });
    showToast('Outlet stock offer published successfully');
  };

  return (
    <BurgundyCanvas>
      <TopBar title="Create Outlet Offers" showBack avatarText="OF" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.heading}>Configure Packet Size & Pricing</Text>

          <Text style={styles.label}>Select Pickle Product *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {customerProducts.slice(0, 10).map((p) => {
              const active = p.name === selectedProduct;
              return (
                <View key={p.id} style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]} onPress={() => setSelectedProduct(p.name)}>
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
                <View key={sz} style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]} onPress={() => setPacketSize(sz)}>
                    {sz}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          <Text style={styles.label}>Planned Packet Count *</Text>
          <TextInput value={packetCount} onChangeText={setPacketCount} keyboardType="numeric" style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Price per Packet (INR) *</Text>
          <TextInput value={pricePerPacket} onChangeText={setPricePerPacket} keyboardType="numeric" style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <View style={styles.summaryBox}>
            <Text style={styles.summaryText}>Total Offer Value: ₹{totalValue.toLocaleString('en-IN')}</Text>
          </View>

          <Button
            title="Publish Outlet Offer"
            fullWidth
            onPress={handlePublish}
            leftIcon={<Ionicons name="pricetag-outline" size={17} color={Burgundy.creamBtnText} />}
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
