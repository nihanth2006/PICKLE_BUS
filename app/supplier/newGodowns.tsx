import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { validateGodownInput } from '@/services/newSupplierHubRules';
import { newSupplierHubService, SupplierGodownWithStats } from '@/services/newSupplierHubService';

export default function NewSupplierGodownsScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);

  const [godowns, setGodowns] = useState<SupplierGodownWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [godownName, setGodownName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');

  const loadGodowns = useCallback(async () => {
    setErrorMsg(null);
    const res = await newSupplierHubService.getGodowns();
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to load godowns.');
      setLoading(false);
      return;
    }
    setGodowns(res.godowns ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadGodowns();
  }, [loadGodowns]);

  const startCreate = () => {
    setEditingId(null);
    setGodownName('');
    setAddress('');
    setCity('');
    setState('');
    setPostalCode('');
    setErrorMsg(null);
    setFormOpen(true);
  };

  const startEdit = (g: SupplierGodownWithStats) => {
    setEditingId(g.id);
    setGodownName(g.godownName);
    setAddress(g.address);
    setCity(g.city);
    setState(g.state);
    setPostalCode(g.postalCode);
    setErrorMsg(null);
    setFormOpen(true);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    const check = validateGodownInput({ godownName, address, city, state, postalCode });
    if (!check.ok) {
      setErrorMsg(check.error);
      showToast(check.error);
      return;
    }

    setSaving(true);
    const res = editingId
      ? await newSupplierHubService.updateGodown(editingId, check.data)
      : await newSupplierHubService.createGodown(check.data);
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to save godown.');
      showToast(res.error || 'Unable to save godown.');
      return;
    }

    showToast(
      editingId
        ? 'Godown updated & synced to linked raw ingredients.'
        : `Godown "${check.data.godownName}" saved.`
    );
    setFormOpen(false);
    setEditingId(null);
    loadGodowns();
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="My Godowns & Warehouses" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" />
          <Text style={styles.kicker}>PHYSICAL STOCK WAREHOUSE REGISTRY</Text>
          <Text style={styles.title}>Supplier Godowns ({godowns.length})</Text>
          <Text style={styles.sub}>
            Manage physical warehouses separately from your registered business address. Updating a godown automatically syncs linked ingredient listings.
          </Text>
          <Button
            title={formOpen ? 'Close Godown Form' : '+ Add New Godown'}
            compact
            onPress={() => (formOpen ? setFormOpen(false) : startCreate())}
          />
        </View>

        {errorMsg && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={Burgundy.redText} />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {formOpen && (
          <View style={[styles.card, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={24} variant="default" />
            <Text style={styles.formTitle}>
              {editingId ? 'Edit Physical Godown' : 'Register New Godown'}
            </Text>
            <Input
              label="Godown / Warehouse Name *"
              value={godownName}
              onChangeText={setGodownName}
              placeholder="e.g. Sri Lakshmi Agricultural Warehouse"
            />
            <Input
              label="Full Address *"
              value={address}
              onChangeText={setAddress}
              placeholder="e.g. Main Road, Industrial Area"
            />
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Input label="City *" value={city} onChangeText={setCity} placeholder="e.g. Chittoor" />
              </View>
              <View style={{ flex: 1 }}>
                <Input label="State *" value={state} onChangeText={setState} placeholder="e.g. Andhra Pradesh" />
              </View>
            </View>
            <Input
              label="Postal Code (optional)"
              value={postalCode}
              onChangeText={setPostalCode}
              placeholder="e.g. 517001"
            />
            <Button
              title={editingId ? 'Save & Sync Linked Ingredients' : 'Save Godown'}
              loading={saving}
              onPress={handleSave}
            />
          </View>
        )}

        {loading ? (
          <Text style={styles.loadingText}>Loading warehouses...</Text>
        ) : godowns.length === 0 ? (
          <EmptyState
            icon="business-outline"
            title="No godowns registered yet"
            description="Create a physical godown location before publishing agricultural raw material lots."
            actionLabel="Register First Godown"
            onAction={startCreate}
          />
        ) : (
          <View style={styles.list}>
            {godowns.map((g) => (
              <View key={g.id} style={[styles.card, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={22} variant="default" />
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>{g.godownName}</Text>
                  <StatusBadge label={`${g.ingredientsCount} LISTINGS`} tone="green" />
                </View>
                <Text style={styles.metaText}>{g.address}</Text>
                <Text style={styles.locText}>
                  {g.city}, {g.state} {g.postalCode ? `· ${g.postalCode}` : ''}
                </Text>
                <Text style={styles.metaText}>
                  Available Stock: {g.totalAvailableKg} kg · Reserved Stock: {g.totalReservedKg} kg
                </Text>
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Button title="Edit Godown" variant="secondary" compact onPress={() => startEdit(g)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="+ Add Ingredient Here"
                      compact
                      onPress={() =>
                        router.push({
                          pathname: '/supplier/newAddIngredient',
                          params: { godownId: g.id },
                        })
                      }
                    />
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 90,
    gap: 14,
  },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.redText,
    backgroundColor: 'rgba(140, 20, 20, 0.38)',
  },
  errorText: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamMuted, textAlign: 'center', padding: 24 },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  formTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  row2: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, flex: 1 },
  metaText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  locText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
});
