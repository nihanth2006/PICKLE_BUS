import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';
import { DeliveryAddress } from '@/types';

export default function CustomerAddressesScreen() {
  const router = useRouter();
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
    <View style={styles.root}>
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
            <View key={addr.id} style={[styles.card, addr.isDefault && styles.cardDefault]}>
              <View style={styles.cardTop}>
                <View style={styles.labelRow}>
                  <StatusBadge label={addr.label.toUpperCase()} tone={tone} />
                  {addr.isDefault && <StatusBadge label="DEFAULT" tone="green" />}
                </View>
                <View style={styles.actions}>
                  <Pressable onPress={() => handleOpenEdit(addr)} style={styles.actionBtn}>
                    <Ionicons name="pencil-outline" size={16} color={Colors.primaryGreen} />
                  </Pressable>
                  {addresses.length > 1 && (
                    <Pressable onPress={() => deleteAddress(addr.id)} style={styles.actionBtn}>
                      <Ionicons name="trash-outline" size={16} color={Colors.chiliRed} />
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
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingId ? 'Edit address' : 'Add new address'}
              </Text>
              <Pressable onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={Colors.ink} />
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
              placeholderTextColor={Colors.muted}
              style={styles.input}
              multiline
            />

            <Text style={styles.fieldLabel}>Address Line 2</Text>
            <TextInput
              value={line2}
              onChangeText={setLine2}
              placeholder="City, State, PIN Code"
              placeholderTextColor={Colors.muted}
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
                color={Colors.primaryGreen}
              />
              <Text style={styles.checkboxText}>Set as default delivery address</Text>
            </Pressable>

            <View style={styles.modalActions}>
              <Button title="Cancel" variant="secondary" onPress={() => setModalVisible(false)} />
              <Button title="Save Address" onPress={handleSave} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 40 },
  lead: { paddingTop: 14, paddingBottom: 14 },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Colors.muted },
  title: { fontFamily: Fonts.serif, fontSize: 26, color: Colors.ink, marginTop: 4 },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, marginTop: 4 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 16,
    marginBottom: 12,
    gap: 6,
  },
  cardDefault: {
    borderColor: Colors.primaryGreen,
    backgroundColor: Colors.paleGreen + '44',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  labelRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  actionBtn: { width: 30, height: 30, borderRadius: 8, backgroundColor: Colors.cream, alignItems: 'center', justifyContent: 'center' },
  line1: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  line2: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  defaultLink: { marginTop: 6 },
  defaultLinkText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  btnWrap: { marginTop: 8 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    padding: 20,
    gap: 12,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink },
  fieldLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink, marginTop: 4 },
  labelGrid: { flexDirection: 'row', gap: 8 },
  labelChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    alignItems: 'center',
    backgroundColor: Colors.cream,
  },
  labelChipActive: {
    borderColor: Colors.primaryGreen,
    backgroundColor: Colors.paleGreen,
  },
  labelChipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.ink },
  labelChipTextActive: { fontFamily: Fonts.sansBold, color: Colors.primaryGreen },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    padding: 10,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.ink,
    backgroundColor: Colors.creamWarm,
  },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 },
  checkboxText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.ink },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
});
