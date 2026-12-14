import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function ShopOwnerMyShopScreen() {
  const shopProfile = useAppStore((s) => s.shopProfile);
  const saveShopProfile = useAppStore((s) => s.saveShopProfile);
  const showToast = useAppStore((s) => s.showToast);

  const [shopName, setShopName] = useState(shopProfile?.shopName || 'Sri Balaji General Stores');
  const [ownerName, setOwnerName] = useState(shopProfile?.ownerName || 'K. Suresh');
  const [mobile, setMobile] = useState(shopProfile?.mobile || '9848012345');
  const [email, setEmail] = useState(shopProfile?.email || 'suresh.store@retail.test');
  const [shopType, setShopType] = useState(shopProfile?.shopType || 'General Retail & Provisions');
  const [address, setAddress] = useState(shopProfile?.address || 'Shop #14, Main Bazaar Road');
  const [city, setCity] = useState(shopProfile?.city || 'Hyderabad');
  const [state, setState] = useState(shopProfile?.state || 'Telangana');
  const [pinCode, setPinCode] = useState(shopProfile?.pinCode || '500001');

  const handleSave = () => {
    saveShopProfile({
      id: shopProfile?.id || `shop-${Date.now()}`,
      userId: shopProfile?.userId || 'usr-shop',
      shopName,
      ownerName,
      mobile,
      email,
      shopType,
      address,
      city,
      state,
      pinCode,
      createdAt: shopProfile?.createdAt || new Date().toISOString(),
    });
    showToast('Shop profile updated successfully');
  };

  return (
    <BurgundyCanvas>
      <TopBar title="My Shop Profile" showBack avatarText="MS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.heading}>Store Information</Text>

          <Text style={styles.label}>Shop Name *</Text>
          <TextInput value={shopName} onChangeText={setShopName} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Owner Name *</Text>
          <TextInput value={ownerName} onChangeText={setOwnerName} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Mobile Number *</Text>
          <TextInput value={mobile} onChangeText={setMobile} keyboardType="phone-pad" style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Email Address *</Text>
          <TextInput value={email} onChangeText={setEmail} keyboardType="email-address" style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Shop Type *</Text>
          <TextInput value={shopType} onChangeText={setShopType} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Text style={styles.label}>Address *</Text>
          <TextInput value={address} onChangeText={setAddress} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>City *</Text>
              <TextInput value={city} onChangeText={setCity} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>State *</Text>
              <TextInput value={state} onChangeText={setState} style={styles.input} placeholderTextColor={Burgundy.creamMuted} />
            </View>
          </View>

          <Text style={styles.label}>PIN Code *</Text>
          <TextInput value={pinCode} onChangeText={setPinCode} keyboardType="numeric" style={styles.input} placeholderTextColor={Burgundy.creamMuted} />

          <Button
            title="Save Shop Details"
            fullWidth
            onPress={handleSave}
            style={{ marginTop: 12 }}
            leftIcon={<Ionicons name="checkmark-circle-outline" size={17} color={Burgundy.creamBtnText} />}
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
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(20),
  },
  heading: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginBottom: 4 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: Burgundy.creamSoft, marginTop: 4 },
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
  row: { flexDirection: 'row', gap: 10 },
});
