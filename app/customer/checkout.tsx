import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

export default function CustomerCheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cart = useAppStore((s) => s.cart);
  const promoCode = useAppStore((s) => s.promoCode);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const addresses = useAppStore((s) => s.addresses);
  const customerUser = useAppStore((s) => s.customerUser);
  const setDefaultAddress = useAppStore((s) => s.setDefaultAddress);
  const showToast = useAppStore((s) => s.showToast);

  const [editingAddr, setEditingAddr] = useState(false);
  const [addrInput, setAddrInput] = useState(selectedAddress);
  const [slot, setSlot] = useState('Morning · 9 AM – 1 PM');

  useEffect(() => {
    setAddrInput(selectedAddress);
  }, [selectedAddress]);

  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const discount = promoCode ? Math.round(subtotal * 0.1) : 0;
  const tax = Math.round((subtotal - discount) * 0.085);
  const total = subtotal - discount + tax;

  if (cart.length === 0) {
    return (
      <View style={styles.root}>
        <TopBar title="Checkout" showBack />
        <EmptyState
          icon="cart-outline"
          title="Your cart is empty"
          description="Add pickle jars to your cart before proceeding to checkout."
          actionLabel="Explore pickles"
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
      <TopBar title="Checkout" showBack />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <Text style={styles.cardTitle}>Deliver to</Text>
            <Pressable
              onPress={() => {
                setAddrInput(selectedAddress);
                setEditingAddr(!editingAddr);
              }}
            >
              <Text style={styles.editLink}>{editingAddr ? 'Cancel' : 'Change'}</Text>
            </Pressable>
          </View>
          <Text style={styles.buyerName}>
            {customerUser
              ? `${customerUser.fullName} · ${customerUser.mobile || customerUser.email}`
              : 'Ananya Reddy · +91 98765 43210'}
          </Text>
          {editingAddr ? (
            <View style={styles.editBox}>
              <Text style={styles.selectAddrTitle}>Select delivery address:</Text>
              {addresses.map((a) => {
                const full = `${a.line1}, ${a.line2}`;
                const isSelected = selectedAddress === full || a.isDefault;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => {
                      setDefaultAddress(a.id);
                      setEditingAddr(false);
                      showToast(`Selected ${a.label} address`);
                    }}
                    style={[styles.addrChoice, isSelected && styles.addrChoiceActive]}
                  >
                    <View style={styles.addrChoiceTop}>
                      <Text style={styles.addrChoiceLabel}>{a.label}</Text>
                      {isSelected && <Text style={styles.addrChoiceSelected}>Selected</Text>}
                    </View>
                    <Text style={styles.addrChoiceText}>{full}</Text>
                  </Pressable>
                );
              })}
              <Button
                title="Manage saved addresses"
                variant="secondary"
                compact
                onPress={() => {
                  setEditingAddr(false);
                  router.push('/customer/addresses');
                }}
              />
            </View>
          ) : (
            <Text style={styles.addrText}>{selectedAddress}</Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Delivery window</Text>
          <View style={styles.slotList}>
            {['Morning · 9 AM – 1 PM', 'Evening · 4 PM – 8 PM'].map((s) => {
              const active = slot === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setSlot(s)}
                  style={[styles.slotRow, active && styles.slotActive]}
                >
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={18}
                    color={active ? Colors.primaryGreen : Colors.muted}
                  />
                  <Text style={[styles.slotText, active && styles.slotTextActive]}>{s}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order summary ({cart.length} items)</Text>
          {cart.map((item) => (
            <View key={`${item.productId}-${item.sizeLabel}`} style={styles.itemLine}>
              <Text style={styles.itemText}>
                {item.name} ({item.sizeLabel}) × {item.quantity}
              </Text>
              <Text style={styles.itemPrice}>
                {formatINR(item.unitPrice * item.quantity)}
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.itemLine}>
            <Text style={styles.itemText}>Subtotal</Text>
            <Text style={styles.itemPrice}>{formatINR(subtotal)}</Text>
          </View>
          {discount > 0 && (
            <View style={styles.itemLine}>
              <Text style={styles.itemText}>Promo ({promoCode})</Text>
              <Text style={[styles.itemPrice, styles.discountVal]}>−{formatINR(discount)}</Text>
            </View>
          )}
          <View style={styles.itemLine}>
            <Text style={styles.itemText}>Applicable GST</Text>
            <Text style={styles.itemPrice}>{formatINR(tax)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.itemLine}>
            <Text style={styles.totalLabel}>Total payable</Text>
            <Text style={styles.totalVal}>{formatINR(total)}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button
          title={`Continue to payment · ${formatINR(total)}`}
          fullWidth
          onPress={() => router.push('/customer/payment')}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 104, gap: 12 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.ink },
  editLink: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  buyerName: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  addrText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, lineHeight: 18 },
  editBox: { gap: 8 },
  selectAddrTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.muted, marginBottom: 2 },
  addrChoice: {
    padding: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.cream,
    gap: 2,
    marginBottom: 4,
  },
  addrChoiceActive: {
    borderColor: Colors.primaryGreen,
    backgroundColor: Colors.paleGreen + '55',
  },
  addrChoiceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addrChoiceLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  addrChoiceSelected: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.primaryGreen },
  addrChoiceText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.ink },
  addrInput: {
    minHeight: 62,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    padding: 10,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.ink,
  },
  slotList: { gap: 8, marginTop: 4 },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  slotActive: {
    borderColor: Colors.primaryGreen,
    backgroundColor: Colors.paleGreen,
  },
  slotText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.ink },
  slotTextActive: { fontFamily: Fonts.sansBold, color: Colors.primaryGreen },
  itemLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, flex: 1 },
  itemPrice: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  discountVal: { color: Colors.primaryGreen },
  divider: { height: 1, backgroundColor: Colors.line, marginVertical: 4 },
  totalLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  totalVal: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
});
