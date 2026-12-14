import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';
import { DeliveryAddress } from '@/types';

export default function CustomerAddressesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const addresses = useAppStore((s) => s.addresses);
  const addAddress = useAppStore((s) => s.addAddress);
  const updateAddress = useAppStore((s) => s.updateAddress);
  const deleteAddress = useAppStore((s) => s.deleteAddress);
  const setDefaultAddress = useAppStore((s) => s.setDefaultAddress);
  const showToast = useAppStore((s) => s.showToast);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState<DeliveryAddress['label']>('Home');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const handleOpenAdd = () => {
    setEditingId(null);
    setLabel('Home');
    setLine1('');
    setLine2('');
    setIsDefault(addresses.length === 0);
    setModalVisible(true);
  };

  const handleOpenEdit = (addr: DeliveryAddress) => {
    setEditingId(addr.id);
    setLabel(addr.label);
    setLine1(addr.line1);
    setLine2(addr.line2);
    setIsDefault(addr.isDefault);
    setModalVisible(true);
  };

  const handleSave = () => {
    if (!line1.trim()) {
      showToast('Please enter Address Line 1');
      return;
    }
    if (editingId) {
      updateAddress(editingId, { label, line1: line1.trim(), line2: line2.trim(), isDefault });
    } else {
      addAddress({ label, line1: line1.trim(), line2: line2.trim(), isDefault });
    }
    setModalVisible(false);
  };

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <TopBar title="Saved Addresses" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.lead}>
          <Text style={styles.kicker}>MULTIPLE LOCATIONS</Text>
          <Text style={styles.title}>Your delivery addresses.</Text>
          <Text style={styles.sub}>
            Manage Home, Work, Friend or other addresses for quick checkout.
          </Text>
        </View>

        {addresses.map((addr) => {
          const tone = addr.label === 'Home' ? 'green' : addr.label === 'Work' ? 'blue' : 'amber';
          return (
            <View
              key={addr.id}
              style={[
                styles.card,
                WebGlassStyle.card(22),
                addr.isDefault && styles.cardDefault,
              ]}
            >
              <FrostedBackdrop
                intensity={addr.isDefault ? 28 : 22}
                variant={addr.isDefault ? 'elevated' : 'default'}
                highlightOpacity={0.22}
              />
              <View style={styles.cardTop}>
                <View style={styles.labelRow}>
                  <StatusBadge label={addr.label.toUpperCase()} tone={tone} />
                  {addr.isDefault && <StatusBadge label="DEFAULT" tone="green" />}
                </View>
                <View style={styles.actions}>
                  <Pressable onPress={() => handleOpenEdit(addr)} style={styles.actionBtn}>
                    <Ionicons name="pencil-outline" size={16} color={Burgundy.goldLight} />
                  </Pressable>
                  {addresses.length > 1 && (
                    <Pressable onPress={() => deleteAddress(addr.id)} style={styles.actionBtn}>
                      <Ionicons name="trash-outline" size={16} color={Burgundy.redText} />
                    </Pressable>
                  )}
                </View>
              </View>

              <Text style={styles.line1}>{addr.line1}</Text>
              <Text style={styles.line2}>{addr.line2}</Text>

              {!addr.isDefault && (
                <Pressable
                  onPress={() => setDefaultAddress(addr.id)}
                  style={styles.defaultLink}
                >
                  <Text style={styles.defaultLinkText}>Set as default delivery address →</Text>
                </Pressable>
              )}
            </View>
          );
        })}

        <View style={styles.btnWrap}>
          <Button title="+ Add new address" variant="secondary" fullWidth onPress={handleOpenAdd} />
        </View>
      </ScrollView>

      {/* Add/Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalFlex}
        >
          <Pressable style={styles.modalOverlay} onPress={() => setModalVisible(false)}>
            <Pressable
              style={[
                styles.modalContent,
                WebGlassStyle.elevated(28),
                { paddingBottom: Math.max(insets.bottom, 20) },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <FrostedBackdrop intensity={40} variant="elevated" highlightOpacity={0.24} />
              <View style={styles.sheetHandle} />
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {editingId ? 'Edit address' : 'Add new address'}
                </Text>
                <Pressable onPress={() => setModalVisible(false)} hitSlop={8}>
                  <Ionicons name="close" size={22} color={Burgundy.cream} />
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>Address label</Text>
              <View style={styles.labelGrid}>
                {(['Home', 'Work', 'Friend', 'Other'] as const).map((l) => {
                  const active = label === l;
                  return (
                    <Pressable
                      key={l}
                      onPress={() => setLabel(l)}
                      style={[styles.labelChip, active && styles.labelChipActive]}
                    >
                      <Text style={[styles.labelChipText, active && styles.labelChipTextActive]}>
                        {l}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Address Line 1</Text>
              <TextInput
                value={line1}
                onChangeText={setLine1}
                placeholder="Door no, Street name, Area"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
                multiline
              />

              <Text style={styles.fieldLabel}>Address Line 2</Text>
              <TextInput
                value={line2}
                onChangeText={setLine2}
                placeholder="City, State, PIN Code"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
                multiline
              />

              <Pressable
                onPress={() => setIsDefault(!isDefault)}
                style={styles.checkboxRow}
              >
                <Ionicons
                  name={isDefault ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={Burgundy.goldLight}
                />
                <Text style={styles.checkboxText}>Set as default delivery address</Text>
              </Pressable>

              <View style={styles.modalActions}>
                <View style={styles.modalActionHalf}>
                  <Button
                    title="Cancel"
                    variant="secondary"
                    fullWidth
                    onPress={() => setModalVisible(false)}
                  />
                </View>
                <View style={styles.modalActionMain}>
                  <Button title="Save Address" fullWidth onPress={handleSave} />
                </View>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: 18,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  lead: {
    marginTop: 14,
    marginBottom: 14,
    padding: 16,
    borderRadius: Radii.xl,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: CustomerThemePalette.leafGreen },
  title: { fontFamily: Fonts.serif, fontSize: 25, color: BrandPalette.textDark, marginTop: 4 },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, marginTop: 4 },
  card: {
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 16,
    marginBottom: 12,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  cardDefault: {
    borderColor: BrandPalette.emerald,
    backgroundColor: 'rgba(236, 253, 245, 0.94)',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  labelRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line1: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark },
  line2: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  defaultLink: { marginTop: 6 },
  defaultLinkText: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.blue },
  btnWrap: { marginTop: 8 },
  modalFlex: {
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalContent: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: BrandPalette.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 11,
    overflow: 'hidden',
    position: 'relative',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 4,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: BrandPalette.textDark },
  fieldLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark, marginTop: 4 },
  labelGrid: { flexDirection: 'row', gap: 8 },
  labelChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  labelChipActive: {
    borderColor: BrandPalette.blue,
    backgroundColor: BrandPalette.blue,
  },
  labelChipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.textSecondary },
  labelChipTextActive: { fontFamily: Fonts.sansBold, color: BrandPalette.white },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    borderRadius: Radii.md,
    padding: 12,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textDark,
    backgroundColor: '#F8FAFC',
  },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 },
  checkboxText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.textDark },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  modalActionHalf: { flex: 1 },
  modalActionMain: { flex: 1.4 },
});
