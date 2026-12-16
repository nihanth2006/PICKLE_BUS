import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import {
  NewWorkflowStepFooter,
  NewWorkflowStepTopBanner,
} from '@/components/manufacturer/newWorkflowStepChrome';
import { NewPreservationBatchCard } from '@/components/manufacturer/newPreservationBatchCard';
import { NewBatchAllocationHistory } from '@/components/manufacturer/newBatchAllocationHistory';
import { useAppStore } from '@/store/useAppStore';
import { formatWeight } from '@/utils/format';
import {
  filterPreservationBatches,
  normalizeIsoDate,
  type BatchAllocationRecord,
  type PreservationDashboardSummary,
  type PreservationFifoStatus,
  type PreservationStatusFilter,
} from '@/services/newFifoBatchAllocationRules';
import {
  createPreservationBatchApi,
  fetchPreservationDashboardApi,
  updatePreservationBatchStatusApi,
  type EnrichedPreservationBatch,
} from '@/services/newFifoBatchAllocationService';

const STATUS_FILTERS: Array<{ key: PreservationStatusFilter; label: string }> = [
  { key: 'ALL', label: 'All Batches' },
  { key: 'PRESERVING', label: 'Preserving' },
  { key: 'READY_FOR_RELEASE', label: 'Ready for Release' },
  { key: 'RELEASED', label: 'Released' },
  { key: 'EXHAUSTED', label: 'Exhausted' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'ON_HOLD', label: 'On Hold' },
];

export default function NewPreservationManagementScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);

  const [preservationBatches, setPreservationBatches] = useState<EnrichedPreservationBatch[]>([]);
  const [pendingProdBatches, setPendingProdBatches] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<BatchAllocationRecord[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<Array<{ id: string; name: string }>>([]);
  const [summary, setSummary] = useState<PreservationDashboardSummary>({
    totalBatches: 0,
    currentlyPreserving: 0,
    awaitingRelease: 0,
    releasedAndAvailable: 0,
    exhaustedBatches: 0,
    cancelledOrOnHold: 0,
    totalAvailableReleasedKg: 0,
    totalAllocatedKg: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & search
  const [statusFilter, setStatusFilter] = useState<PreservationStatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Existing production-batch preservation form state
  const [activeProdBatchId, setActiveProdBatchId] = useState<string | null>(null);
  const [storageLoc, setStorageLoc] = useState('Traditional Oil Seal Vat #3');
  const [processDetails, setProcessDetails] = useState('Ceramic Barni Oil Immersion Curing');
  const [durationDaysInput, setDurationDaysInput] = useState('14');
  const [startDateInput, setStartDateInput] = useState(() => normalizeIsoDate(new Date()));
  const [remarks, setRemarks] = useState('Optimal oil seal and temperature maintained');

  // Direct standalone preservation batch form
  const [standaloneOpen, setStandaloneOpen] = useState(false);
  const [standaloneProductName, setStandaloneProductName] = useState('Avakaya Mango Pickle');
  const [standaloneProductId, setStandaloneProductId] = useState('');
  const [standaloneQtyInput, setStandaloneQtyInput] = useState('50');
  const [standaloneDurationInput, setStandaloneDurationInput] = useState('10');
  const [standaloneStartDate, setStandaloneStartDate] = useState(() => normalizeIsoDate(new Date()));
  const [submittingForm, setSubmittingForm] = useState(false);

  const [workflowTick, setWorkflowTick] = useState(0);

  const loadData = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchPreservationDashboardApi();
      setPreservationBatches(res.batches ?? []);
      setPendingProdBatches(res.pendingProductionBatches ?? []);
      setAllocations(res.allocations ?? []);
      setSummary(res.summary);
      setCatalogProducts(res.catalogProducts ?? []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load preservation batches.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData(false);
    }, [loadData])
  );

  const filteredBatches = useMemo(() => {
    const filtered = filterPreservationBatches(preservationBatches, {
      status: statusFilter,
      query: searchQuery,
    });
    const byId = new Map(preservationBatches.map((b) => [b.id, b]));
    return filtered.map((b) => byId.get(b.id) ?? (b as EnrichedPreservationBatch));
  }, [preservationBatches, statusFilter, searchQuery]);

  const handleStartProductionPreservation = async (prodBatch: any) => {
    if (submittingForm) return;
    const qtyKg = Number(prodBatch.actual_kg || prodBatch.target_kg || 50);
    const durDays = Math.max(1, Math.round(Number(durationDaysInput) || 14));
    setSubmittingForm(true);
    try {
      const res = await createPreservationBatchApi({
        productionBatchId: String(prodBatch.id),
        productId: prodBatch.product_id ? String(prodBatch.product_id) : undefined,
        productName: String(prodBatch.product_name || prodBatch.raw_material || 'Pickle Batch'),
        recipeVersion: String(prodBatch.recipe_version || '1.0'),
        quantityKg: qtyKg,
        preservationStartDate: startDateInput.trim() || normalizeIsoDate(new Date()),
        durationDays: durDays,
        storageLocation: storageLoc.trim() || 'Traditional Oil Seal Vat #3',
        processDetails: processDetails.trim() || `Ceramic Barni Oil Immersion Curing (${durDays} days)`,
        remarks: remarks.trim(),
      });
      showToast(`Preservation started — Unique Batch ID ${res.batch.batchCode} created!`);
      setActiveProdBatchId(null);
      setWorkflowTick((t) => t + 1);
      await loadData(false);
    } catch (err: any) {
      showToast(err?.message || 'Failed to start preservation.');
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleCreateStandaloneBatch = async () => {
    if (submittingForm) return;
    const qtyKg = Number(standaloneQtyInput);
    const durDays = Math.max(1, Math.round(Number(standaloneDurationInput) || 10));
    if (!standaloneProductName.trim()) {
      showToast('Enter or choose a pickle product name.');
      return;
    }
    if (!Number.isFinite(qtyKg) || qtyKg <= 0) {
      showToast('Enter a valid quantity in kg.');
      return;
    }

    setSubmittingForm(true);
    try {
      const matchedCatalog = catalogProducts.find(
        (p) => p.name.toLowerCase() === standaloneProductName.trim().toLowerCase()
      );
      const res = await createPreservationBatchApi({
        productId: standaloneProductId || matchedCatalog?.id || undefined,
        productName: standaloneProductName.trim(),
        quantityKg: qtyKg,
        preservationStartDate: standaloneStartDate.trim() || normalizeIsoDate(new Date()),
        durationDays: durDays,
        storageLocation: storageLoc.trim() || 'Traditional Oil Seal Vat #3',
        processDetails: processDetails.trim() || `Ceramic Barni Oil Immersion Curing (${durDays} days)`,
        remarks: remarks.trim(),
      });
      showToast(`Batch ${res.batch.batchCode} added to Preservation & Maturation!`);
      setStandaloneOpen(false);
      setWorkflowTick((t) => t + 1);
      await loadData(false);
    } catch (err: any) {
      showToast(err?.message || 'Unable to add preservation batch.');
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleUpdateBatchStatus = async (
    recordId: string,
    nextStatus: PreservationFifoStatus,
    reason?: string
  ) => {
    if (busyRecordId) return;
    setBusyRecordId(recordId);
    try {
      const res = await updatePreservationBatchStatusApi(recordId, {
        fifoStatus: nextStatus,
        reason,
      });
      const statusMessages: Record<PreservationFifoStatus, string> = {
        PRESERVING: `Batch ${res.batch.batchCode} resumed in Preserving.`,
        MATURATION_IN_PROGRESS: `Batch ${res.batch.batchCode} marked Maturation In Progress.`,
        READY_FOR_RELEASE: `Batch ${res.batch.batchCode} marked Ready for Release & Step 7 QA.`,
        RELEASED: `Batch ${res.batch.batchCode} confirmed RELEASED and queued for automatic FIFO allocation!`,
        EXHAUSTED: `Batch ${res.batch.batchCode} marked Exhausted.`,
        ON_HOLD: `Batch ${res.batch.batchCode} placed On Hold (blocked from FIFO allocation).`,
        CANCELLED: `Batch ${res.batch.batchCode} cancelled (permanently blocked from FIFO allocation).`,
      };
      showToast(statusMessages[nextStatus] || `Batch ${res.batch.batchCode} updated.`);
      setWorkflowTick((t) => t + 1);
      await loadData(false);
    } catch (err: any) {
      showToast(err?.message || 'Unable to update batch status.');
    } finally {
      setBusyRecordId(null);
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar
        title="6. Preservation & Maturation"
        showBack
        rightAction={
          <Pressable
            onPress={() => loadData(true)}
            accessibilityRole="button"
            accessibilityLabel="Refresh preservation batches"
            style={styles.refreshBtn}
          >
            <Ionicons name="refresh" size={18} color="#FFFFFF" />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor={Burgundy.goldLight}
          />
        }
      >
        <NewWorkflowStepTopBanner stepNumber={6} refreshKey={workflowTick} />

        {/* Hero Card */}
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.heroHeadRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>FIFO MATURATION & ALLOCATION · STEP 6</Text>
              <Text style={styles.heroTitle}>Preservation & Maturation</Text>
            </View>
            <Pressable
              onPress={() => setStandaloneOpen((v) => !v)}
              accessibilityRole="button"
              testID="toggle-add-preservation-batch-btn"
              style={styles.addBatchBtn}
            >
              <Ionicons name={standaloneOpen ? 'close' : 'add'} size={16} color="#FFFFFF" />
              <Text style={styles.addBatchBtnText}>
                {standaloneOpen ? 'Close' : 'Add Batch'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.heroSub}>
            Every batch gets a unique non-reusable ID. Confirmed Released batches are automatically allocated oldest-first (FIFO) to incoming customer orders.
          </Text>
        </View>

        {/* Standalone Preservation Batch Creation Form */}
        {standaloneOpen && (
          <View style={[styles.formCard, WebGlassStyle.elevated(20)]}>
            <FrostedBackdrop intensity={26} variant="elevated" highlightOpacity={0.22} />
            <Text style={styles.sectionTitle}>Add Preservation Batch (Auto Unique Batch ID)</Text>

            {catalogProducts.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickPickRow}
              >
                {catalogProducts.slice(0, 12).map((p) => {
                  const selected =
                    standaloneProductName.trim().toLowerCase() === p.name.toLowerCase();
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setStandaloneProductName(p.name);
                        setStandaloneProductId(p.id);
                      }}
                      style={[styles.quickChip, selected && styles.quickChipActive]}
                    >
                      <Text
                        style={[styles.quickChipText, selected && styles.quickChipTextActive]}
                      >
                        {p.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Product / Pickle Name</Text>
              <TextInput
                style={styles.input}
                value={standaloneProductName}
                onChangeText={(txt) => {
                  setStandaloneProductName(txt);
                  setStandaloneProductId('');
                }}
                placeholder="e.g., Avakaya Mango Pickle"
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <View style={styles.dualRow}>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.inputLabel}>Quantity (kg)</Text>
                <TextInput
                  style={styles.input}
                  value={standaloneQtyInput}
                  onChangeText={setStandaloneQtyInput}
                  keyboardType="numeric"
                  placeholder="50"
                  placeholderTextColor="#9CA3AF"
                />
              </View>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.inputLabel}>Duration (days)</Text>
                <TextInput
                  style={styles.input}
                  value={standaloneDurationInput}
                  onChangeText={setStandaloneDurationInput}
                  keyboardType="numeric"
                  placeholder="10"
                  placeholderTextColor="#9CA3AF"
                />
              </View>
            </View>

            <View style={styles.dualRow}>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.inputLabel}>Start Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={standaloneStartDate}
                  onChangeText={setStandaloneStartDate}
                  placeholder="2026-12-01"
                  placeholderTextColor="#9CA3AF"
                />
              </View>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={styles.inputLabel}>Storage Vat / Container</Text>
                <TextInput
                  style={styles.input}
                  value={storageLoc}
                  onChangeText={setStorageLoc}
                  placeholder="Traditional Oil Seal Vat #3"
                  placeholderTextColor="#9CA3AF"
                />
              </View>
            </View>

            <View style={styles.btnRow}>
              <Button
                title="Cancel"
                variant="secondary"
                compact
                onPress={() => setStandaloneOpen(false)}
              />
              <Button
                title={submittingForm ? 'Creating...' : 'Create Preservation Batch'}
                compact
                disabled={submittingForm}
                onPress={handleCreateStandaloneBatch}
              />
            </View>
          </View>
        )}

        {/* Batch Overview KPI Grid */}
        <View style={styles.overviewGrid}>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <Text style={styles.kpiVal}>{summary.totalBatches}</Text>
            <Text style={styles.kpiLabel}>Total Batches</Text>
          </View>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <Text style={[styles.kpiVal, { color: '#FBBF24' }]}>{summary.currentlyPreserving}</Text>
            <Text style={styles.kpiLabel}>Preserving</Text>
          </View>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <Text style={[styles.kpiVal, { color: '#60A5FA' }]}>{summary.awaitingRelease}</Text>
            <Text style={styles.kpiLabel}>Awaiting Release</Text>
          </View>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <Text style={[styles.kpiVal, { color: '#34D399' }]}>{summary.releasedAndAvailable}</Text>
            <Text style={styles.kpiLabel}>Released & Ready</Text>
          </View>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <Text style={[styles.kpiVal, { color: '#C4B5FD' }]}>{summary.exhaustedBatches}</Text>
            <Text style={styles.kpiLabel}>Exhausted</Text>
          </View>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <Text style={[styles.kpiVal, { color: '#F87171' }]}>{summary.cancelledOrOnHold}</Text>
            <Text style={styles.kpiLabel}>Hold / Cancelled</Text>
          </View>
        </View>

        {/* Live FIFO Stock Summary Strip */}
        <View style={styles.fifoSummaryStrip}>
          <View style={styles.fifoSummaryItem}>
            <Text style={styles.fifoSummaryLabel}>FIFO Available Stock</Text>
            <Text style={styles.fifoSummaryValue}>{summary.totalAvailableReleasedKg} kg</Text>
          </View>
          <View style={styles.fifoDivider} />
          <View style={styles.fifoSummaryItem}>
            <Text style={styles.fifoSummaryLabel}>Total Allocated to Orders</Text>
            <Text style={[styles.fifoSummaryValue, { color: '#FBBF24' }]}>
              {summary.totalAllocatedKg} kg
            </Text>
          </View>
        </View>

        {/* Search & Status Filters */}
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color={Burgundy.creamMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by Batch ID (AVK-...), Product name, or Date..."
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.searchInput}
            testID="preservation-search-input"
          />
          {Boolean(searchQuery) && (
            <Pressable
              onPress={() => setSearchQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={17} color={Burgundy.creamMuted} />
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setStatusFilter(f.key)}
                accessibilityRole="button"
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {errorMsg && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={17} color="#FCA5A5" />
            <Text style={styles.errorBannerText}>{errorMsg}</Text>
          </View>
        )}

        {/* Pending Production Batches Ready to Start Preservation (Preserves Step 5 -> Step 6 Flow) */}
        {pendingProdBatches.length > 0 && statusFilter === 'ALL' && !searchQuery.trim() && (
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionHeading}>
              Production Batches Awaiting Preservation ({pendingProdBatches.length})
            </Text>
            <View style={styles.list}>
              {pendingProdBatches.map((b) => {
                const actualQty = Number(b.actual_kg || b.target_kg || 50);
                return (
                  <View key={b.id} style={[styles.pendingCard, WebGlassStyle.card(20)]}>
                    <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                    <View style={styles.topRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.batchId}>Production Batch #{b.id}</Text>
                        <Text style={styles.pickleName}>
                          {b.product_name || b.raw_material || 'Pickle Batch'}
                        </Text>
                        <Text style={styles.meta}>
                          Output: {formatWeight(actualQty)} · v{b.recipe_version || '1.0'}
                        </Text>
                      </View>
                      <StatusBadge label="Not Started" tone="blue" />
                    </View>

                    {activeProdBatchId === b.id ? (
                      <View style={styles.formSection}>
                        <Text style={styles.formTitle}>Start Preservation & Assign Unique Batch ID</Text>
                        <View style={styles.dualRow}>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={styles.inputLabel}>Start Date (YYYY-MM-DD)</Text>
                            <TextInput
                              style={styles.input}
                              value={startDateInput}
                              onChangeText={setStartDateInput}
                              placeholderTextColor="#6B7280"
                            />
                          </View>
                          <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={styles.inputLabel}>Maturation Days</Text>
                            <TextInput
                              style={styles.input}
                              value={durationDaysInput}
                              onChangeText={setDurationDaysInput}
                              keyboardType="numeric"
                              placeholderTextColor="#6B7280"
                            />
                          </View>
                        </View>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Storage Location / Container</Text>
                          <TextInput
                            style={styles.input}
                            value={storageLoc}
                            onChangeText={setStorageLoc}
                            placeholderTextColor="#6B7280"
                          />
                        </View>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Process Details</Text>
                          <TextInput
                            style={styles.input}
                            value={processDetails}
                            onChangeText={setProcessDetails}
                            placeholderTextColor="#6B7280"
                          />
                        </View>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Remarks</Text>
                          <TextInput
                            style={styles.input}
                            value={remarks}
                            onChangeText={setRemarks}
                            placeholderTextColor="#6B7280"
                          />
                        </View>
                        <View style={styles.btnRow}>
                          <Button
                            title="Cancel"
                            variant="secondary"
                            compact
                            onPress={() => setActiveProdBatchId(null)}
                          />
                          <Button
                            title={submittingForm ? 'Starting...' : 'START PRESERVATION'}
                            compact
                            disabled={submittingForm}
                            onPress={() => handleStartProductionPreservation(b)}
                          />
                        </View>
                      </View>
                    ) : (
                      <View style={styles.footerRow}>
                        <View>
                          <Text style={styles.valLabel}>Next Action</Text>
                          <Text style={styles.valText}>Ready to Begin Preservation</Text>
                        </View>
                        <Button
                          title="Open Preservation Form"
                          compact
                          onPress={() => setActiveProdBatchId(b.id)}
                        />
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Active & Historical Preservation Batches (Sorted in FIFO Oldest-First Order) */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionHeading}>
            Preservation Batches — Oldest First (FIFO) ({filteredBatches.length})
          </Text>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={Burgundy.goldLight} size="large" />
              <Text style={styles.centerText}>Loading preservation batches & FIFO queue...</Text>
            </View>
          ) : filteredBatches.length === 0 ? (
            <EmptyState
              icon="flask-outline"
              title={
                preservationBatches.length === 0
                  ? 'No preservation batches yet'
                  : 'No batches match your filter'
              }
              description={
                preservationBatches.length === 0
                  ? 'Start preservation from a completed production batch or tap Add Batch above to generate a unique FIFO batch ID.'
                  : 'Try clearing your search query or switching to All Batches.'
              }
              actionLabel={preservationBatches.length === 0 ? 'Add Batch' : 'Reset Filters'}
              onAction={() => {
                if (preservationBatches.length === 0) {
                  setStandaloneOpen(true);
                } else {
                  setStatusFilter('ALL');
                  setSearchQuery('');
                }
              }}
            />
          ) : (
            <View style={styles.list}>
              {filteredBatches.map((batch) => (
                <NewPreservationBatchCard
                  key={batch.id}
                  batch={batch}
                  busy={busyRecordId === batch.id}
                  onUpdateStatus={handleUpdateBatchStatus}
                  onProceedToStep7={() => router.push('/manufacturer/newQualityFinishedStock')}
                />
              ))}
            </View>
          )}
        </View>

        {/* Global Batch Allocation Traceability Ledger */}
        <View style={[styles.traceCard, WebGlassStyle.card(20)]}>
          <Text style={styles.traceTitle}>FIFO Batch Allocation Traceability Ledger</Text>
          <Text style={styles.traceSub}>
            Complete history of which preserved pickle batches were automatically allocated to customer orders (preserved even after batches are exhausted).
          </Text>
          <NewBatchAllocationHistory
            allocations={allocations}
            mode="global"
            emptyMessage="When customers order pickles with Released preservation batches, FIFO allocations appear here automatically."
          />
        </View>

        <NewWorkflowStepFooter stepNumber={6} continueLabel="Next: Quality Check & Stock" />
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 110, gap: 14 },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  addBatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: '#059669',
    borderWidth: 1,
    borderColor: '#34D399',
  },
  addBatchBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  formCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    overflow: 'hidden',
    position: 'relative',
  },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  quickPickRow: { gap: 6, paddingVertical: 2 },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  quickChipActive: {
    backgroundColor: '#059669',
    borderColor: '#34D399',
  },
  quickChipText: { fontFamily: Fonts.sansMedium, fontSize: 11.5, color: Burgundy.creamSoft },
  quickChipTextActive: { fontFamily: Fonts.sansBold, color: '#FFFFFF' },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiCard: {
    width: '31.5%',
    flexGrow: 1,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  kpiVal: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: Burgundy.cream,
  },
  kpiLabel: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10.5,
    color: Burgundy.creamMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  fifoSummaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  fifoSummaryItem: { flex: 1, alignItems: 'center', gap: 2 },
  fifoSummaryLabel: { fontFamily: Fonts.sans, fontSize: 10.5, color: Burgundy.creamMuted },
  fifoSummaryValue: { fontFamily: Fonts.sansBold, fontSize: 15, color: '#34D399' },
  fifoDivider: { width: 1, height: 28, backgroundColor: 'rgba(255, 255, 255, 0.14)' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
  filterRow: { gap: 7, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  filterChipActive: {
    backgroundColor: '#059669',
    borderColor: '#34D399',
  },
  filterChipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  filterChipTextActive: { fontFamily: Fonts.sansBold, color: '#FFFFFF' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(220, 38, 38, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.45)',
  },
  errorBannerText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 12, color: '#FECACA' },
  sectionBlock: { gap: 10 },
  sectionHeading: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.goldLight,
    letterSpacing: 0.4,
  },
  list: { gap: 12 },
  pendingCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: Burgundy.goldLight },
  pickleName: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream, marginTop: 2 },
  meta: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft, marginTop: 2 },
  formSection: { backgroundColor: Burgundy.glassDark, padding: 12, borderRadius: Radii.lg, gap: 8 },
  formTitle: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: Burgundy.cream },
  dualRow: { flexDirection: 'row', gap: 8 },
  inputGroup: { gap: 3 },
  inputLabel: { fontFamily: Fonts.sans, fontSize: 10.5, color: Burgundy.creamMuted },
  input: {
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: Burgundy.cream,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
  },
  btnRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 224, 190, 0.15)',
    paddingTop: 10,
  },
  valLabel: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  valText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: Burgundy.goldLight },
  centerBox: { padding: 32, alignItems: 'center', gap: 10 },
  centerText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamSoft },
  traceCard: {
    backgroundColor: BrandPalette.white,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
  },
  traceTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  traceSub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, lineHeight: 17 },
});
