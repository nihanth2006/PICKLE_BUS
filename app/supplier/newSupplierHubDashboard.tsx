import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TabBar } from '@/components/common/TabBar';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { FilterChips } from '@/components/common/FilterChips';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { newSupplierHubService, SupplierGodownWithStats } from '@/services/newSupplierHubService';
import {
  computeStockLeft,
  getIngredientUnitMeta,
  IngredientStockLog,
  ManufacturerHubRequirement,
  STOCK_STATUS_OPTIONS,
  SupplierHubDashboardMetrics,
  SupplierHubIngredient,
  SupplierHubStockStatus,
} from '@/services/newSupplierHubRules';
import { formatINR } from '@/utils/format';

export default function NewSupplierHubDashboardScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);

  const [tab, setTab] = useState<'stock' | 'enquiries' | 'godowns' | 'logs'>('stock');
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [migrationMessage, setMigrationMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<SupplierHubDashboardMetrics>({
    activeListingsCount: 0,
    totalAvailableKg: 0,
    distinctIngredientsCount: 0,
    reservedStockKg: 0,
    soldOutCount: 0,
    incomingEnquiriesCount: 0,
    activeGodownsCount: 0,
  });
  const [godowns, setGodowns] = useState<SupplierGodownWithStats[]>([]);
  const [ingredients, setIngredients] = useState<SupplierHubIngredient[]>([]);
  const [requirements, setRequirements] = useState<ManufacturerHubRequirement[]>([]);
  const [stockLogs, setStockLogs] = useState<IngredientStockLog[]>([]);

  // Stock adjustment modal state
  const [stockTarget, setStockTarget] = useState<SupplierHubIngredient | null>(null);
  const [stockQtyText, setStockQtyText] = useState('');
  const [stockStatus, setStockStatus] = useState<SupplierHubStockStatus>('Available');
  const [stockActive, setStockActive] = useState(true);
  const [stockNote, setStockNote] = useState('');
  const [savingStock, setSavingStock] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setErrorMsg(null);
    const res = await newSupplierHubService.getSupplierDashboard();
    if (res.migrationPending) {
      setMigrationPending(true);
      setMigrationMessage(
        res.error || 'Execute supabase/new_supplier_hub_migration.sql in Supabase Dashboard SQL Editor.'
      );
      setLoading(false);
      return;
    }
    setMigrationPending(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to load Supplier Hub dashboard.');
      setLoading(false);
      return;
    }
    if (res.metrics) setMetrics(res.metrics);
    setGodowns(res.godowns ?? []);
    setIngredients(res.ingredients ?? []);
    setRequirements(res.requirements ?? []);
    setStockLogs(res.stockLogs ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard])
  );

  const openStockModal = (item: SupplierHubIngredient) => {
    setStockTarget(item);
    setStockQtyText(String(item.availableQuantityKg));
    setStockStatus(item.stockStatus);
    setStockActive(item.isActive);
    setStockNote('');
  };

  const handleSaveStock = async () => {
    if (!stockTarget) return;
    const qty = Number(stockQtyText);
    const modalUnitMeta = getIngredientUnitMeta(stockTarget.ingredientCategory);
    if (!Number.isFinite(qty) || qty < 0) {
      showToast(`Enter a valid non-negative quantity in ${modalUnitMeta.pluralLabel}.`);
      return;
    }
    setSavingStock(true);
    const res = await newSupplierHubService.adjustStock(stockTarget.id, {
      availableQuantityKg: qty,
      stockStatus,
      isActive: stockActive,
      note: stockNote.trim() || undefined,
    });
    setSavingStock(false);
    if (!res.ok) {
      showToast(res.error || 'Failed to update stock.');
      return;
    }
    showToast(`Stock updated for ${stockTarget.ingredientName}.`);
    setStockTarget(null);
    loadDashboard();
  };

  const handleMarkSoldOut = async (item: SupplierHubIngredient) => {
    setBusyId(item.id);
    const res = await newSupplierHubService.adjustStock(item.id, {
      availableQuantityKg: 0,
      stockStatus: 'Sold Out',
      isActive: item.isActive,
      note: 'Marked Sold Out from Supplier Hub',
    });
    setBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Could not update stock status.');
      return;
    }
    showToast(`${item.ingredientName} marked Sold Out.`);
    loadDashboard();
  };

  const handleDeleteListing = async (item: SupplierHubIngredient) => {
    setBusyId(item.id);
    const res = await newSupplierHubService.deleteIngredient(item.id);
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Cannot delete this listing.');
      showToast(res.error || 'Cannot delete this listing.');
      return;
    }
    showToast(`Deleted ${item.ingredientName}.`);
    loadDashboard();
  };

  const handleRequirementAction = async (
    req: ManufacturerHubRequirement,
    action: 'confirm' | 'reject' | 'fulfill'
  ) => {
    setBusyId(req.id);
    const res = await newSupplierHubService.respondToRequirement(req.id, {
      action,
      acceptedQuantityKg: action === 'confirm' ? req.requiredQuantityKg : undefined,
      proposedDeliveryDate: action === 'confirm' ? req.desiredDeliveryDate : undefined,
      note:
        action === 'confirm'
          ? `Confirmed ${req.requiredQuantityKg} kg from ${req.godownName}`
          : action === 'fulfill'
          ? 'Dispatched / fulfilled from godown stock'
          : 'Unable to fulfill requested specification',
    });
    setBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Action failed.');
      return;
    }
    showToast(
      action === 'confirm'
        ? `Confirmed & reserved ${req.requiredQuantityKg} kg for ${req.manufacturerBusinessName}.`
        : action === 'fulfill'
        ? 'Requirement marked Fulfilled.'
        : 'Enquiry declined.'
    );
    loadDashboard();
  };

  const openChatWithManufacturer = (req: ManufacturerHubRequirement) => {
    router.push({
      pathname: '/supplier/newDirectManufacturerChat',
      params: {
        requestId: req.id,
        requirementId: req.id,
        listingId: req.ingredientListingId,
        manufacturerId: req.manufacturerUserId,
        ingredientName: req.ingredientName,
        requestedQty: String(req.requiredQuantityKg),
        purchaseDate: req.desiredPurchaseDate,
        deliveryDate: req.desiredDeliveryDate,
        godownName: req.godownName,
        supplierCity: req.supplierCity,
        supplierState: req.supplierState,
      },
    });
  };

  const totalStockLeft = Math.round(
    ingredients
      .filter((item) => item.isActive)
      .reduce((sum, item) => sum + computeStockLeft(item.availableQuantityKg, item.soldQuantityKg), 0) * 100
  ) / 100;

  const kpiCards = [
    { label: 'ACTIVE LISTINGS', value: String(metrics.activeListingsCount), sub: 'Live in Hub' },
    { label: 'AVAILABLE STOCK', value: `${metrics.totalAvailableKg.toLocaleString('en-IN')} kg`, sub: `${metrics.distinctIngredientsCount} ingredients` },
    { label: 'STOCK LEFT', value: `${totalStockLeft.toLocaleString('en-IN')}`, sub: 'Available − Sold' },
    { label: 'ACTIVE GODOWNS', value: String(metrics.activeGodownsCount), sub: `${metrics.soldOutCount} sold out` },
    { label: 'OPEN ENQUIRIES', value: String(metrics.incomingEnquiriesCount), sub: `${requirements.length} total` },
  ];

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Supplier Hub" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={30} variant="elevated" highlightOpacity={0.26} />
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>MULTI-GODOWN RAW MATERIAL MARKETPLACE</Text>
              <Text style={styles.heroTitle}>Supplier Hub Command Center</Text>
              <Text style={styles.heroSub}>
                Publish agricultural stock with physical warehouse locations, reserve inventory on confirmation, and negotiate privately.
              </Text>
            </View>
          </View>
          <View style={styles.heroActions}>
            <View style={{ flex: 1 }}>
              <Button
                title="Add Ingredient"
                compact
                leftIcon={<Ionicons name="add-circle-outline" size={16} color={Burgundy.creamBtnText} />}
                onPress={() => router.push('/supplier/newAddIngredient')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Godowns"
                variant="secondary"
                compact
                leftIcon={<Ionicons name="business-outline" size={16} color={Burgundy.cream} />}
                onPress={() => router.push('/supplier/newGodowns')}
              />
            </View>
          </View>
          <View style={styles.heroActions}>
            <View style={{ flex: 1 }}>
              <Button
                title="Supplier Business Chat Inbox"
                variant="chilli"
                compact
                leftIcon={<Ionicons name="chatbubbles-outline" size={16} color={Burgundy.cream} />}
                onPress={() => router.push('/supplier/newSupplierChatInbox')}
              />
            </View>
          </View>
        </View>

        {migrationPending && (
          <View style={[styles.noticeCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={24} variant="dark" />
            <Ionicons name="construct-outline" size={20} color={Burgundy.goldLight} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.noticeTitle}>Supabase Schema Setup Required</Text>
              <Text style={styles.noticeBody}>{migrationMessage}</Text>
            </View>
          </View>
        )}

        {errorMsg && (
          <View style={[styles.errorCard, WebGlassStyle.card(18)]}>
            <Ionicons name="alert-circle-outline" size={18} color={Burgundy.redText} />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {/* KPI Grid */}
        <View style={styles.kpiGrid}>
          {kpiCards.map((k) => (
            <View key={k.label} style={[styles.kpiCard, WebGlassStyle.card(18)]}>
              <FrostedBackdrop intensity={20} variant="default" />
              <Text style={styles.kpiKicker}>{k.label}</Text>
              <Text style={styles.kpiValue}>{k.value}</Text>
              <Text style={styles.kpiSub}>{k.sub}</Text>
            </View>
          ))}
        </View>

        <TabBar
          activeKey={tab}
          onSelect={(key) => setTab(key as any)}
          tabs={[
            { key: 'stock', label: 'My Stock', badge: ingredients.length },
            { key: 'enquiries', label: 'Enquiries', badge: metrics.incomingEnquiriesCount },
            { key: 'godowns', label: 'Godowns', badge: godowns.length },
            { key: 'logs', label: 'Audit Logs', badge: stockLogs.length },
          ]}
        />

        {loading ? (
          <Text style={styles.loadingText}>Loading Supplier Hub workspace...</Text>
        ) : tab === 'stock' ? (
          ingredients.length === 0 ? (
            <EmptyState
              icon="leaf-outline"
              title="No raw ingredients published"
              description="Publish your first harvest or agricultural stock with physical godown City and State."
              actionLabel="Add Raw Ingredient"
              onAction={() => router.push('/supplier/newAddIngredient')}
            />
          ) : (
            <View style={styles.list}>
              {ingredients.map((item) => {
                const thumb = item.imageUrls[0]?.url;
                const unitMeta = getIngredientUnitMeta(item.ingredientCategory);
                const stockLeft = computeStockLeft(item.availableQuantityKg, item.soldQuantityKg);
                const tone =
                  !item.isActive || item.stockStatus === 'Sold Out' || stockLeft <= 0
                    ? 'red'
                    : item.stockStatus === 'Reserved'
                    ? 'amber'
                    : 'green';
                return (
                  <View key={item.id} style={[styles.card, WebGlassStyle.card(20)]}>
                    <FrostedBackdrop intensity={22} variant="default" />
                    <View style={styles.cardRow}>
                      {thumb ? (
                        <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
                      ) : (
                        <View style={styles.thumbPlaceholder}>
                          <Ionicons name="leaf-outline" size={22} color={Burgundy.goldLight} />
                        </View>
                      )}
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.catText}>{item.ingredientCategory}</Text>
                          <StatusBadge
                            label={
                              !item.isActive
                                ? 'INACTIVE'
                                : stockLeft <= 0
                                ? 'SOLD OUT'
                                : item.stockStatus.toUpperCase()
                            }
                            tone={tone}
                          />
                        </View>
                        <Text style={styles.itemTitle}>{item.ingredientName}</Text>
                        <Text style={styles.metaText}>
                          Grade: {item.qualityGrade} ·{' '}
                          {item.pricePerKg != null
                            ? `${formatINR(item.pricePerKg)}/${unitMeta.shortUnit}`
                            : 'Price Negotiable'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.stockStrip}>
                      <View style={styles.stockPill}>
                        <Text style={styles.stockLabel}>Available</Text>
                        <Text style={styles.stockVal}>
                          {item.availableQuantityKg} {unitMeta.shortUnit}
                        </Text>
                      </View>
                      <View style={styles.stockPill}>
                        <Text style={styles.stockLabel}>Stock Left</Text>
                        <Text style={styles.stockVal}>
                          {stockLeft} {unitMeta.shortUnit}
                        </Text>
                      </View>
                      <View style={styles.stockPill}>
                        <Text style={styles.stockLabel}>Sold</Text>
                        <Text style={styles.stockVal}>
                          {item.soldQuantityKg} {unitMeta.shortUnit}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.locBox}>
                      <Ionicons name="location-outline" size={14} color={Burgundy.goldLight} />
                      <Text style={styles.locText}>
                        {item.godownName} · {item.city}, {item.state} (From {item.availableFromDate})
                      </Text>
                    </View>

                    <View style={styles.btnRow}>
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Adjust Stock"
                          compact
                          onPress={() => openStockModal(item)}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Edit"
                          variant="secondary"
                          compact
                          onPress={() =>
                            router.push({
                              pathname: '/supplier/newAddIngredient',
                              params: { ingredientId: item.id },
                            })
                          }
                        />
                      </View>
                    </View>
                    <View style={styles.btnRow}>
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Mark Sold Out"
                          variant="ghost"
                          compact
                          disabled={busyId === item.id || item.stockStatus === 'Sold Out'}
                          onPress={() => handleMarkSoldOut(item)}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Delete"
                          variant="danger"
                          compact
                          loading={busyId === item.id}
                          onPress={() => handleDeleteListing(item)}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )
        ) : tab === 'enquiries' ? (
          requirements.length === 0 ? (
            <EmptyState
              icon="chatbox-ellipses-outline"
              title="No incoming manufacturer enquiries"
              description="Manufacturer ingredient requirements submitted from Supplier Hub will appear here."
            />
          ) : (
            <View style={styles.list}>
              {requirements.map((req) => {
                const statusTone =
                  req.status === 'confirmed' || req.status === 'fulfilled'
                    ? 'green'
                    : req.status === 'rejected' || req.status === 'cancelled'
                    ? 'red'
                    : 'amber';
                return (
                  <View key={req.id} style={[styles.card, WebGlassStyle.card(20)]}>
                    <FrostedBackdrop intensity={22} variant="default" />
                    <View style={styles.rowBetween}>
                      <Text style={styles.catText}>{req.manufacturerBusinessName}</Text>
                      <StatusBadge label={req.status.toUpperCase()} tone={statusTone} />
                    </View>
                    <Text style={styles.itemTitle}>
                      {req.ingredientName} · {req.requiredQuantityKg} kg
                    </Text>
                    <Text style={styles.metaText}>
                      Grade: {req.requiredQualityGrade} · Purchase: {req.desiredPurchaseDate} · Delivery: {req.desiredDeliveryDate}
                    </Text>
                    <Text style={styles.metaText}>
                      Deliver to: {req.manufacturerDeliveryLocation}
                    </Text>
                    <Text style={styles.metaText}>
                      Godown: {req.godownName} ({req.supplierCity}, {req.supplierState})
                    </Text>
                    {req.additionalRequirements ? (
                      <Text style={styles.noteText}>Specs: {req.additionalRequirements}</Text>
                    ) : null}

                    <View style={styles.btnRow}>
                      {(req.status === 'pending' || req.status === 'in_discussion') && (
                        <>
                          <View style={{ flex: 1 }}>
                            <Button
                              title="Confirm & Reserve"
                              compact
                              loading={busyId === req.id}
                              onPress={() => handleRequirementAction(req, 'confirm')}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Button
                              title="Decline"
                              variant="danger"
                              compact
                              disabled={busyId === req.id}
                              onPress={() => handleRequirementAction(req, 'reject')}
                            />
                          </View>
                        </>
                      )}
                      {req.status === 'confirmed' && (
                        <View style={{ flex: 1 }}>
                          <Button
                            title="Mark Fulfilled"
                            variant="turmeric"
                            compact
                            loading={busyId === req.id}
                            onPress={() => handleRequirementAction(req, 'fulfill')}
                          />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Button
                          title="Contact Manufacturer"
                          variant="chilli"
                          compact
                          leftIcon={<Ionicons name="chatbubble-outline" size={14} color={Burgundy.cream} />}
                          onPress={() => openChatWithManufacturer(req)}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )
        ) : tab === 'godowns' ? (
          <View style={styles.list}>
            <Button
              title="Open Full Godown & Warehouse Manager"
              compact
              onPress={() => router.push('/supplier/newGodowns')}
            />
            {godowns.length === 0 ? (
              <EmptyState
                icon="business-outline"
                title="No godowns registered yet"
                description="Add your warehouse / godown with mandatory City and State."
                actionLabel="Add Godown"
                onAction={() => router.push('/supplier/newGodowns')}
              />
            ) : (
              godowns.map((g) => (
                <Pressable
                  key={g.id}
                  onPress={() => router.push('/supplier/newGodowns')}
                  style={[styles.card, WebGlassStyle.card(20)]}
                >
                  <FrostedBackdrop intensity={22} variant="default" />
                  <View style={styles.rowBetween}>
                    <Text style={styles.itemTitle}>{g.godownName}</Text>
                    <StatusBadge label={`${g.ingredientsCount} ITEMS`} tone="green" />
                  </View>
                  <Text style={styles.metaText}>{g.address}</Text>
                  <Text style={styles.locText}>
                    {g.city}, {g.state} {g.postalCode ? `· ${g.postalCode}` : ''}
                  </Text>
                  <Text style={styles.metaText}>
                    Available: {g.totalAvailableKg} kg · Reserved: {g.totalReservedKg} kg
                  </Text>
                </Pressable>
              ))
            )}
          </View>
        ) : stockLogs.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="No stock audit logs yet"
            description="Every stock creation, adjustment, and reservation is recorded in Supabase."
          />
        ) : (
          <View style={styles.list}>
            {stockLogs.map((log) => {
              const linked = ingredients.find((i) => i.id === log.ingredientId);
              const logUnit = getIngredientUnitMeta(linked?.ingredientCategory).shortUnit;
              return (
                <View key={log.id} style={[styles.card, WebGlassStyle.card(18)]}>
                  <FrostedBackdrop intensity={20} variant="default" />
                  <View style={styles.rowBetween}>
                    <Text style={styles.catText}>{log.changeType}</Text>
                    <Text style={styles.metaText}>
                      {log.deltaKg >= 0 ? `+${log.deltaKg}` : log.deltaKg} {logUnit}
                    </Text>
                  </View>
                  <Text style={styles.metaText}>
                    Available: {log.previousAvailableKg} {logUnit} → {log.newAvailableKg} {logUnit} · Reserved:{' '}
                    {log.newReservedKg} {logUnit}
                  </Text>
                  {log.note ? <Text style={styles.noteText}>{log.note}</Text> : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Stock Adjustment Modal */}
      <Modal
        visible={!!stockTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setStockTarget(null)}
      >
        {(() => {
          const stockUnitMeta = getIngredientUnitMeta(stockTarget?.ingredientCategory);
          return (
            <View style={styles.modalBackdrop}>
              <View style={[styles.modalCard, WebGlassStyle.elevated(24)]}>
                <FrostedBackdrop intensity={32} variant="dark" />
                <Text style={styles.modalTitle}>
                  Adjust Stock: {stockTarget?.ingredientName}
                </Text>
                <Input
                  label={`Available Quantity (${stockUnitMeta.pluralLabel})`}
                  value={stockQtyText}
                  onChangeText={setStockQtyText}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 500"
                />
                <Text style={styles.metaText}>
                  Sold: {stockTarget?.soldQuantityKg ?? 0} {stockUnitMeta.shortUnit} · Stock Left (Available − Sold):{' '}
                  {computeStockLeft(Number(stockQtyText) || 0, stockTarget?.soldQuantityKg ?? 0)} {stockUnitMeta.shortUnit}
                </Text>
                <View style={styles.quickDeltaRow}>
                  {[50, 100, -50, 0].map((val) => (
                    <Pressable
                      key={String(val)}
                      onPress={() => {
                        const cur = Number(stockQtyText) || 0;
                        const next = val === 0 ? 0 : Math.max(0, cur + val);
                        setStockQtyText(String(next));
                        if (next === 0) setStockStatus('Sold Out');
                        else if (stockStatus === 'Sold Out') setStockStatus('Available');
                      }}
                      style={styles.deltaChip}
                    >
                      <Text style={styles.deltaChipText}>
                        {val === 0
                          ? 'Set 0'
                          : val > 0
                          ? `+${val}${stockUnitMeta.shortUnit}`
                          : `${val}${stockUnitMeta.shortUnit}`}
                      </Text>
                    </Pressable>
                  ))}
                </View>

            <Text style={styles.fieldLabel}>Stock Status</Text>
            <FilterChips
              options={STOCK_STATUS_OPTIONS}
              selected={stockStatus}
              onSelect={(v) => setStockStatus(v as SupplierHubStockStatus)}
            />

            <View style={styles.rowBetween}>
              <Text style={styles.fieldLabel}>Listing Visibility</Text>
              <Pressable
                onPress={() => setStockActive((a) => !a)}
                style={styles.toggleBtn}
              >
                <Text style={styles.toggleText}>
                  {stockActive ? 'Active (Visible)' : 'Deactivated (Hidden)'}
                </Text>
              </Pressable>
            </View>

            <Input
              label="Adjustment Note (optional)"
              value={stockNote}
              onChangeText={setStockNote}
              placeholder="e.g. Fresh harvest received"
            />

            <View style={styles.btnRow}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Cancel"
                  variant="secondary"
                  compact
                  onPress={() => setStockTarget(null)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Save Stock"
                  compact
                  loading={savingStock}
                  onPress={handleSaveStock}
                />
              </View>
            </View>
          </View>
        </View>
          );
        })()}
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 960,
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
    ...Shadows.card,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18, marginTop: 3 },
  heroActions: { flexDirection: 'row', gap: 10 },
  noticeCard: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.glassDark,
    overflow: 'hidden',
    position: 'relative',
  },
  noticeTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  noticeBody: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17 },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.redText,
    backgroundColor: 'rgba(140, 20, 20, 0.35)',
  },
  errorText: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    minWidth: 150,
    flexGrow: 1,
    flexBasis: '30%',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 12,
    gap: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.goldLight, letterSpacing: 0.7 },
  kpiValue: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamMuted, textAlign: 'center', padding: 28 },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  cardRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: Burgundy.glassDark },
  thumbPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  catText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight, letterSpacing: 0.5 },
  itemTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  metaText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  noteText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, fontStyle: 'italic' },
  stockStrip: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  stockPill: { flex: 1, alignItems: 'center', gap: 2 },
  stockLabel: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  stockVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  locBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.goldLight },
  btnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(14, 2, 2, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.wineDark,
    padding: 18,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  quickDeltaRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  deltaChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  deltaChipText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  fieldLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.glass,
  },
  toggleText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
});
