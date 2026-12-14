import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerRegisteredShopsScreen() {
  const outletShops = useAppStore((s) => s.outletShops || []);
  const addOutletShop = useAppStore((s) => s.addOutletShop);
  const showToast = useAppStore((s) => s.showToast);

  const [modalOpen, setModalOpen] = useState(false);
  const [shopName, setShopName] = useState('Sri Balaji General Stores');
  const [ownerName, setOwnerName] = useState('K. Suresh');
  const [mobile, setMobile] = useState('9848012345');
  const [email, setEmail] = useState('suresh@retail.test');
  const [shopType, setShopType] = useState('General Retail');
  const [address, setAddress] = useState('Shop #14, Main Bazaar');
  const [city, setCity] = useState('Hyderabad');
  const [state, setState] = useState('Telangana');
  const [pinCode, setPinCode] = useState('500001');

  const handleCreate = () => {
    addOutletShop({
      id: `shop-${Date.now()}`,
      manufacturerId: 'mfg-1',
      shopName,
      ownerName,
      mobile,
      email,
      shopType,
      address,
      city,
      state,
      pinCode,
      createdAt: new Date().toISOString(),
    });
    setModalOpen(false);
    showToast(`Registered shop "${shopName}" added`);
  };

  return (
    <BurgundyCanvas>
      <TopBar title="Registered Retail Shops" showBack avatarText="RS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Button
          title="+ Register New Shop"
          fullWidth
          onPress={() => setModalOpen(true)}
          style={{ marginBottom: 14 }}
          leftIcon={<Ionicons name="storefront-outline" size={17} color={Burgundy.creamBtnText} />}
        />

        {outletShops.length === 0 ? (
          <View style={styles.emptyCard}>
            <FrostedBackdrop />
            <Ionicons name="storefront-outline" size={38} color={Burgundy.creamMuted} />
            <Text style={styles.emptyTitle}>No registered shops yet</Text>
            <Text style={styles.emptySub}>Register retail stores to associate outlet orders and incoming requests.</Text>
          </View>
        ) : (
          outletShops.map((sh) => (
            <View key={sh.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <Text style={styles.shopName}>{sh.shopName}</Text>
                <StatusBadge label={sh.shopType} tone="green" />
              </View>
              <Text style={styles.ownerText}>Owner: {sh.ownerName} · {sh.mobile}</Text>
              <Text style={styles.addressText}>{sh.address}, {sh.city}, {sh.state} - {sh.pinCode}</Text>
            </View>
          ))
        )}

        <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
          <Pressable style={styles.backdrop} onPress={() => setModalOpen(false)}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <FrostedBackdrop variant="elevated" intensity={38} />
              <Text style={styles.modalTitle}>Register Retail Shop</Text>
              <TextInput value={shopName} onChangeText={setShopName} placeholder="Shop Name" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
              <TextInput value={ownerName} onChangeText={setOwnerName} placeholder="Owner Name" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
              <TextInput value={mobile} onChangeText={setMobile} placeholder="Mobile Number" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
              <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
              <TextInput value={address} onChangeText={setAddress} placeholder="Address" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput value={city} onChangeText={setCity} placeholder="City" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { flex: 1 }]} />
                <TextInput value={state} onChangeText={setState} placeholder="State" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { flex: 1 }]} />
              </View>
              <TextInput value={pinCode} onChangeText={setPinCode} placeholder="PIN Code" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
              <Button title="Save Registered Shop" fullWidth onPress={handleCreate} />
            </Pressable>
          </Pressable>
        </Modal>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 100 },
  emptyCard: {
    marginTop: 20,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 32,
    alignItems: 'center',
    gap: 8,
    ...WebGlassStyle.card(20),
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, textAlign: 'center' },
  card: {
    marginTop: 10,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 4,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shopName: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  ownerText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight },
  addressText: { fontFamily: Fonts.sans, fontSize: 11.5, color: Burgundy.creamMuted },
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.56)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 2,
    borderColor: '#D97706',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    ...WebGlassStyle.elevated(28),
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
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
});
