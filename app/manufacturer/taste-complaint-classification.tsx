import React, { useState, useMemo } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Pressable,
  Image,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterChips } from '@/components/common/FilterChips';
import { useAppStore } from '@/store/useAppStore';
import { TasteFeedbackSubmission, TasteComplaintCategory, InvestigationStatus } from '@/types';

const CATEGORIES: TasteComplaintCategory[] = [
  'Spice Level',
  'Sourness',
  'Saltiness',
  'Oil Level',
  'Sweetness',
  'Bitterness',
  'Aroma and Smell',
  'Texture',
  'Other Taste Issues',
];

const STATUSES: InvestigationStatus[] = [
  'New',
  'Under Review',
  'Investigation in Progress',
  'Action Required',
  'Investigation Completed',
  'Closed',
];

export default function ManufacturerTasteComplaintClassificationScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const tasteFeedbacks = useAppStore((s) => s.tasteFeedbacks);
  const batches = useAppStore((s) => s.batches);
  const updateTasteInvestigationStatus = useAppStore((s) => s.updateTasteInvestigationStatus);
  const addTasteInternalNote = useAppStore((s) => s.addTasteInternalNote);

  const [activeTab, setActiveTab] = useState<'overview' | 'categories' | 'products' | 'batches'>('overview');
  const [selectedCategory, setSelectedCategory] = useState<TasteComplaintCategory | 'All'>('All');
  const [selectedProductFilter, setSelectedProductFilter] = useState<string>('All');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('All');
  const [selectedBatchFilter, setSelectedBatchFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Investigation Modal State
  const [selectedFeedback, setSelectedFeedback] = useState<TasteFeedbackSubmission | null>(null);
  const [assignee, setAssignee] = useState('');
  const [newStatus, setNewStatus] = useState<InvestigationStatus>('Under Review');
  const [findings, setFindings] = useState('');
  const [contributingFactors, setContributingFactors] = useState('');
  const [correctiveActions, setCorrectiveActions] = useState('');
  const [linkedBatch, setLinkedBatch] = useState('');
  const [internalNoteText, setInternalNoteText] = useState('');

  // Core metrics calculated from actual state
  const totalFeedback = tasteFeedbacks.length;
  const newCount = tasteFeedbacks.filter((f) => f.investigationStatus === 'New').length;
  const underReviewCount = tasteFeedbacks.filter((f) => f.investigationStatus === 'Under Review').length;
  const inProgressCount = tasteFeedbacks.filter((f) => f.investigationStatus === 'Investigation in Progress').length;
  const actionRequiredCount = tasteFeedbacks.filter((f) => f.investigationStatus === 'Action Required').length;
  const completedCount = tasteFeedbacks.filter((f) => f.investigationStatus === 'Investigation Completed' || f.investigationStatus === 'Closed').length;
  const totalConcerns = tasteFeedbacks.reduce((sum, f) => sum + f.categories.length, 0);

  // Category counts and subcategory frequency
  const categoryStats = useMemo(() => {
    const stats: Record<string, { count: number; subcategories: Record<string, number> }> = {};
    CATEGORIES.forEach((cat) => {
      stats[cat] = { count: 0, subcategories: {} };
    });

    tasteFeedbacks.forEach((f) => {
      f.categories.forEach((c) => {
        if (!stats[c.category]) {
          stats[c.category] = { count: 0, subcategories: {} };
        }
        stats[c.category].count += 1;
        stats[c.category].subcategories[c.subcategory] = (stats[c.category].subcategories[c.subcategory] || 0) + 1;
      });
    });
    return stats;
  }, [tasteFeedbacks]);

  // Most frequent reported taste issue
  const mostFrequentIssue = useMemo(() => {
    let top = 'None';
    let max = 0;
    Object.entries(categoryStats).forEach(([cat, data]) => {
      if (data.count > max) {
        max = data.count;
        top = cat;
      }
    });
    return top;
  }, [categoryStats]);

  // Filtered feedback records
  const filteredFeedbacks = useMemo(() => {
    return tasteFeedbacks.filter((f) => {
      const matchCat =
        selectedCategory === 'All' || f.categories.some((c) => c.category === selectedCategory);
      const matchProd =
        selectedProductFilter === 'All' || f.productName.toLowerCase().includes(selectedProductFilter.toLowerCase());
      const matchStatus =
        selectedStatusFilter === 'All' || f.investigationStatus === selectedStatusFilter;
      const matchBatch =
        selectedBatchFilter === 'All' || (f.batchRef ?? 'Batch Not Identified') === selectedBatchFilter;
      const matchSearch =
        searchQuery.trim() === '' ||
        f.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.productName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (f.writtenComment ?? '').toLowerCase().includes(searchQuery.toLowerCase());

      return matchCat && matchProd && matchStatus && matchBatch && matchSearch;
    });
  }, [tasteFeedbacks, selectedCategory, selectedProductFilter, selectedStatusFilter, selectedBatchFilter, searchQuery]);

  // Open investigation modal
  const handleOpenDetail = (f: TasteFeedbackSubmission) => {
    setSelectedFeedback(f);
    setAssignee(f.assignedOwner ?? 'R. Prasad (QA Lead)');
    setNewStatus(f.investigationStatus);
    setFindings(f.findings ?? '');
    setContributingFactors((f.possibleCauses ?? []).join(', '));
    setCorrectiveActions((f.correctiveActions ?? []).join(', '));
    setLinkedBatch(f.batchRef ?? 'BAT-AVA-260610-02');
  };

  const handleSaveInvestigation = () => {
    if (!selectedFeedback) return;
    const causes = contributingFactors
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const actions = correctiveActions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    updateTasteInvestigationStatus(
      selectedFeedback.id,
      newStatus,
      assignee,
      findings,
      causes,
      actions
    );
    showToast(`Investigation for ${selectedFeedback.id} updated to ${newStatus}`);
    setSelectedFeedback(null);
  };

  const handleAddNote = () => {
    if (!selectedFeedback || !internalNoteText.trim()) return;
    addTasteInternalNote(selectedFeedback.id, 'R. Prasad (QA Lead)', internalNoteText.trim());
    setInternalNoteText('');
    const updated = useAppStore.getState().tasteFeedbacks.find((f) => f.id === selectedFeedback.id);
    if (updated) setSelectedFeedback(updated);
  };

  // Unique products for filter chips
  const distinctProducts = useMemo(() => {
    const set = new Set<string>();
    tasteFeedbacks.forEach((f) => set.add(f.productName.split('(')[0].trim()));
    return ['All', ...Array.from(set)];
  }, [tasteFeedbacks]);

  // Distinct batches
  const distinctBatches = useMemo(() => {
    const set = new Set<string>();
    tasteFeedbacks.forEach((f) => set.add(f.batchRef ?? 'Batch Not Identified'));
    return ['All', ...Array.from(set)];
  }, [tasteFeedbacks]);

  return (
    <View style={styles.root}>
      <TopBar title="Taste Complaint Classification" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* HERO SECTION / STATS OVERVIEW */}
        <View style={styles.heroSummaryCard}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroKicker}>QUALITY INTELLIGENCE</Text>
              <Text style={styles.heroTitle}>Sensory Complaint Engine</Text>
            </View>
            <View style={styles.statBadge}>
              <Text style={styles.statBadgeVal}>{totalFeedback}</Text>
              <Text style={styles.statBadgeLbl}>Reports</Text>
            </View>
          </View>
          <Text style={styles.heroSub}>
            Customer sensory complaints auto-classified into root-cause parameters. Linked directly to batch recipe executions and formulation adjustments.
          </Text>
        </View>

        {/* METRICS GRID (ACTUAL CALCULATED DATA) */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <Text style={styles.metricVal}>{totalFeedback}</Text>
            <Text style={styles.metricLbl}>Total Feedback</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={[styles.metricVal, { color: Colors.chiliRed }]}>{totalConcerns}</Text>
            <Text style={styles.metricLbl}>Taste Concerns</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={[styles.metricVal, { color: Colors.chiliRed }]}>{newCount}</Text>
            <Text style={styles.metricLbl}>New</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={[styles.metricVal, { color: Colors.turmericYellow }]}>{inProgressCount}</Text>
            <Text style={styles.metricLbl}>In Progress</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={[styles.metricVal, { color: Colors.darkGreen }]}>{completedCount}</Text>
            <Text style={styles.metricLbl}>Completed</Text>
          </View>
        </View>

        {/* MOST FREQUENT REPORT BANNER */}
        <View style={styles.alertBanner}>
          <Ionicons name="alert-circle" size={18} color={Colors.primaryGreen} />
          <Text style={styles.alertText}>
            Most Frequently Reported Concern:{' '}
            <Text style={{ fontFamily: Fonts.sansBold }}>{mostFrequentIssue}</Text> ({categoryStats[mostFrequentIssue]?.count ?? 0} occurrences)
          </Text>
        </View>

        {/* DASHBOARD NAVIGATION TABS */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {[
            { key: 'overview', label: `All Reports (${filteredFeedbacks.length})` },
            { key: 'categories', label: 'Category Matrix (9)' },
            { key: 'products', label: 'Product-Wise Analysis' },
            { key: 'batches', label: 'Batch Traceability' },
          ].map((tab) => (
            <Pressable
              key={tab.key}
              style={[styles.tabChip, activeTab === tab.key && styles.tabChipActive]}
              onPress={() => setActiveTab(tab.key as any)}
            >
              <Text style={[styles.tabChipText, activeTab === tab.key && styles.tabChipTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* TAB 1: ALL REPORTS / DETAIL LIST */}
        {activeTab === 'overview' && (
          <View style={{ gap: 12 }}>
            {/* FILTERS CARD */}
            <View style={styles.filterCard}>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search customer, product name, ID, or comments..."
                placeholderTextColor={Colors.muted}
                style={styles.searchBox}
              />

              <Text style={styles.filterLabel}>Filter by Complaint Category</Text>
              <FilterChips
                options={['All', ...CATEGORIES]}
                selected={selectedCategory}
                onSelect={(val) => setSelectedCategory(val as any)}
              />

              <Text style={styles.filterLabel}>Filter by Product</Text>
              <FilterChips
                options={distinctProducts}
                selected={selectedProductFilter}
                onSelect={setSelectedProductFilter}
              />

              <Text style={styles.filterLabel}>Filter by Status</Text>
              <FilterChips
                options={['All', ...STATUSES]}
                selected={selectedStatusFilter}
                onSelect={setSelectedStatusFilter}
              />
            </View>

            <Text style={styles.secTitle}>Feedback Records ({filteredFeedbacks.length})</Text>

            {filteredFeedbacks.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="search-outline" size={32} color={Colors.muted} />
                <Text style={styles.emptyTitle}>No matching feedback records</Text>
                <Text style={styles.emptySub}>Try clearing filters or search keywords.</Text>
              </View>
            ) : (
              filteredFeedbacks.map((f) => (
                <Pressable
                  key={f.id}
                  style={styles.feedbackCard}
                  onPress={() => handleOpenDetail(f)}
                >
                  <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.feedbackId}>{f.id}</Text>
                      <Text style={styles.feedbackProduct}>{f.productName}</Text>
                    </View>
                    <StatusBadge
                      label={f.investigationStatus}
                      tone={
                        f.investigationStatus === 'Investigation Completed'
                          ? 'green'
                          : f.investigationStatus === 'Under Review'
                          ? 'amber'
                          : f.investigationStatus === 'Action Required'
                          ? 'red'
                          : 'blue'
                      }
                    />
                  </View>

                  <Text style={styles.feedbackMeta}>
                    Customer: {f.customerName} · Order #{f.orderId} · Batch: {f.batchRef ?? 'Batch Not Identified'} · {f.createdAt}
                  </Text>

                  {/* CATEGORIES PILLS */}
                  <View style={styles.tagWrap}>
                    {f.categories.map((c, i) => (
                      <View key={i} style={styles.catPill}>
                        <Text style={styles.catPillText}>
                          {c.category}: {c.subcategory} ({Math.round(c.confidence * 100)}%)
                        </Text>
                      </View>
                    ))}
                  </View>

                  {f.writtenComment ? (
                    <Text style={styles.commentPreview}>"{f.writtenComment}"</Text>
                  ) : null}

                  <View style={styles.cardFooter}>
                    <Text style={styles.cardRating}>Rating: {f.overallRating}★ · Buy Again: {f.wouldBuyAgain}</Text>
                    <Text style={styles.managePrompt}>Manage investigation →</Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        )}

        {/* TAB 2: CATEGORY MATRIX (INTERACTIVE CARDS) */}
        {activeTab === 'categories' && (
          <View style={{ gap: 12 }}>
            <Text style={styles.secTitle}>Interactive Category-Wise Matrix</Text>
            <Text style={styles.secSub}>
              Tap any category to view all linked feedback records and subcategory distributions.
            </Text>

            <View style={styles.categoryGrid}>
              {CATEGORIES.map((cat) => {
                const data = categoryStats[cat] || { count: 0, subcategories: {} };
                const pct = totalFeedback > 0 ? Math.round((data.count / totalFeedback) * 100) : 0;
                
                // top subcategory
                let topSub = 'None';
                let topSubCount = 0;
                Object.entries(data.subcategories).forEach(([sub, count]) => {
                  if (count > topSubCount) {
                    topSubCount = count;
                    topSub = sub;
                  }
                });

                return (
                  <Pressable
                    key={cat}
                    style={styles.categoryCard}
                    onPress={() => {
                      setSelectedCategory(cat);
                      setActiveTab('overview');
                    }}
                  >
                    <View style={styles.catCardTop}>
                      <Text style={styles.catCardName}>{cat}</Text>
                      <StatusBadge label={`${data.count} reports`} tone={data.count > 0 ? 'amber' : 'grey'} />
                    </View>

                    <View style={styles.progressRow}>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${Math.min(100, pct * 2)}%` }]} />
                      </View>
                      <Text style={styles.pctText}>{pct}%</Text>
                    </View>

                    <Text style={styles.catSubText}>
                      Most common issue: <Text style={{ fontFamily: Fonts.sansBold }}>{topSub}</Text>
                    </Text>

                    <Text style={styles.catDrillLink}>Click to inspect category records →</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* TAB 3: PRODUCT-WISE ANALYSIS */}
        {activeTab === 'products' && (
          <View style={{ gap: 12 }}>
            <Text style={styles.secTitle}>Product-Wise Taste Complaint Distribution</Text>
            <Text style={styles.secSub}>
              Comparison across manufactured products to pinpoint formulations with elevated sensory complaints.
            </Text>

            {[
              { name: 'Andhra Avakaya Mango Pickle', code: 'fg-avakaya-500', count: tasteFeedbacks.filter((f) => f.productName.includes('Avakaya')).length, topConcern: 'Spice Level (Too spicy)' },
              { name: 'Classic Lemon Pickle', code: 'fg-lemon-500', count: tasteFeedbacks.filter((f) => f.productName.includes('Lemon')).length, topConcern: 'Sourness (Too sour)' },
              { name: 'Gongura Pickle', code: 'fg-gongura-250', count: tasteFeedbacks.filter((f) => f.productName.includes('Gongura')).length, topConcern: 'Saltiness (Too salty)' },
              { name: 'Garlic Mango Pickle', code: 'fg-garlic-500', count: tasteFeedbacks.filter((f) => f.productName.includes('Garlic')).length, topConcern: 'Aroma & Garlic intensity' },
              { name: 'Spicy Tomato Pickle', code: 'fg-tomato-500', count: tasteFeedbacks.filter((f) => f.productName.includes('Tomato')).length, topConcern: 'Sweetness balance' },
            ].map((p, i) => (
              <View key={i} style={styles.productAnalysisCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prodTitle}>{p.name}</Text>
                  <Text style={styles.prodMeta}>Reported Concerns: {p.count} | Primary Issue: {p.topConcern}</Text>
                </View>
                <Button
                  title="Filter Reports"
                  compact
                  variant="secondary"
                  onPress={() => {
                    setSelectedProductFilter(p.name.split(' ')[0]);
                    setActiveTab('overview');
                  }}
                />
              </View>
            ))}
          </View>
        )}

        {/* TAB 4: BATCH-WISE TRACEABILITY */}
        {activeTab === 'batches' && (
          <View style={{ gap: 12 }}>
            <Text style={styles.secTitle}>Production Batch Traceability</Text>
            <Text style={styles.secSub}>
              Directly links sensory complaints with production batches, recipe versions, and operator logs.
            </Text>

            {[
              {
                batchId: 'BAT-AVA-260610-02',
                product: 'Andhra Avakaya Mango Pickle',
                productionDate: '10 Jun 2026',
                recipeVersion: 'Recipe v2.4 (Guntur Chilli)',
                complaintsCount: tasteFeedbacks.filter((f) => f.batchRef === 'BAT-AVA-260610-02').length,
                topIssue: 'Spice Level (Capsaicin spike)',
              },
              {
                batchId: 'BAT-LEM-260612-01',
                product: 'Classic Lemon Pickle',
                productionDate: '12 Jun 2026',
                recipeVersion: 'Recipe v2.1 (Citric balance)',
                complaintsCount: tasteFeedbacks.filter((f) => f.batchRef === 'BAT-LEM-260612-01').length,
                topIssue: 'Sourness (Too sour)',
              },
              {
                batchId: 'BAT-GON-260614-01',
                product: 'Gongura Pickle',
                productionDate: '14 Jun 2026',
                recipeVersion: 'Recipe v1.9',
                complaintsCount: tasteFeedbacks.filter((f) => f.batchRef === 'BAT-GON-260614-01').length,
                topIssue: 'Saltiness (Over tolerance)',
              },
              {
                batchId: 'Batch Not Identified',
                product: 'Legacy / Retail Store Stock',
                productionDate: 'N/A',
                recipeVersion: 'Unknown',
                complaintsCount: tasteFeedbacks.filter((f) => !f.batchRef || f.batchRef === 'Batch Not Identified').length,
                topIssue: 'General sensory report',
              },
            ].map((b, i) => (
              <View key={i} style={styles.batchCard}>
                <View style={styles.batchTop}>
                  <Text style={styles.batchCode}>{b.batchId}</Text>
                  <StatusBadge label={`${b.complaintsCount} linked complaints`} tone={b.complaintsCount > 0 ? 'amber' : 'green'} />
                </View>
                <Text style={styles.batchProdText}>{b.product} · {b.recipeVersion}</Text>
                <Text style={styles.batchMetaText}>Production Date: {b.productionDate} · Primary Issue: {b.topIssue}</Text>
              </View>
            ))}
          </View>
        )}

      </ScrollView>

      {/* DETAILED FEEDBACK & INVESTIGATION MODAL */}
      <Modal visible={selectedFeedback !== null} transparent animationType="slide">
        {selectedFeedback && (
          <View style={styles.modalBackdrop}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHead}>
                <Text style={styles.modalHeading}>Investigation: {selectedFeedback.id}</Text>
                <Pressable onPress={() => setSelectedFeedback(null)}>
                  <Ionicons name="close" size={24} color={Colors.ink} />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
                
                {/* CUSTOMER REPORT DETAILS */}
                <View style={styles.modalCard}>
                  <Text style={styles.modalSecTitle}>Customer Submission Details</Text>
                  <Text style={styles.detailRow}>Customer: <Text style={styles.boldText}>{selectedFeedback.customerName}</Text></Text>
                  <Text style={styles.detailRow}>Product: <Text style={styles.boldText}>{selectedFeedback.productName}</Text></Text>
                  <Text style={styles.detailRow}>Order ID: <Text style={styles.boldText}>#{selectedFeedback.orderId}</Text> · Batch: <Text style={styles.boldText}>{selectedFeedback.batchRef ?? 'Batch Not Identified'}</Text></Text>
                  <Text style={styles.detailRow}>Spice: {selectedFeedback.spiceFeedback} | Sour: {selectedFeedback.sournessFeedback} | Salt: {selectedFeedback.saltinessFeedback} | Oil: {selectedFeedback.oilFeedback} | Sweet: {selectedFeedback.sweetnessFeedback}</Text>
                  
                  {selectedFeedback.additionalIssues.length > 0 && (
                    <Text style={styles.detailRow}>Additional Issues: <Text style={styles.boldText}>{selectedFeedback.additionalIssues.join(', ')}</Text></Text>
                  )}

                  <Text style={styles.detailRow}>Rating: {selectedFeedback.overallRating}★ | Buy Again: {selectedFeedback.wouldBuyAgain}</Text>
                  
                  {selectedFeedback.writtenComment ? (
                    <Text style={styles.customerCommentBox}>"{selectedFeedback.writtenComment}"</Text>
                  ) : null}
                </View>

                {/* ATTACHED PHOTO */}
                {selectedFeedback.photoUrl ? (
                  <View style={styles.photoContainer}>
                    <Image source={{ uri: selectedFeedback.photoUrl }} style={styles.photoImg} resizeMode="cover" />
                    <View style={styles.photoTag}>
                      <Text style={styles.photoTagText}>Customer Photo</Text>
                    </View>
                  </View>
                ) : null}

                {/* INVESTIGATION MANAGEMENT */}
                <View style={styles.modalCard}>
                  <Text style={styles.modalSecTitle}>Investigation Management</Text>

                  <Text style={styles.inputLabel}>Investigation Status</Text>
                  <FilterChips
                    options={STATUSES}
                    selected={newStatus}
                    onSelect={(val) => setNewStatus(val as InvestigationStatus)}
                  />

                  <Text style={styles.inputLabel}>Assigned QA Owner</Text>
                  <TextInput
                    value={assignee}
                    onChangeText={setAssignee}
                    style={styles.textInput}
                    placeholder="e.g. R. Prasad (QA Lead)"
                  />

                  <Text style={styles.inputLabel}>Link Production Batch</Text>
                  <TextInput
                    value={linkedBatch}
                    onChangeText={setLinkedBatch}
                    style={styles.textInput}
                    placeholder="e.g. BAT-AVA-260610-02"
                  />

                  <Text style={styles.inputLabel}>Root Cause / Possible Contributing Factors</Text>
                  <TextInput
                    value={contributingFactors}
                    onChangeText={setContributingFactors}
                    style={styles.textInput}
                    placeholder="e.g. Higher capsaicin in Guntur chilli batch, salt calibration variance"
                  />

                  <Text style={styles.inputLabel}>QA Findings & Evaluation</Text>
                  <TextInput
                    value={findings}
                    onChangeText={setFindings}
                    multiline
                    style={[styles.textInput, { height: 64, textAlignVertical: 'top' }]}
                    placeholder="Record QA retention jar test results..."
                  />

                  <Text style={styles.inputLabel}>Corrective Actions</Text>
                  <TextInput
                    value={correctiveActions}
                    onChangeText={setCorrectiveActions}
                    style={styles.textInput}
                    placeholder="e.g. Adjust mixing time, re-verify chilli grade before batching"
                  />

                  <Button
                    title="Save Investigation Record"
                    variant="turmeric"
                    fullWidth
                    onPress={handleSaveInvestigation}
                    style={{ marginTop: 10 }}
                  />
                </View>

                {/* PRIVATE INTERNAL AUDIT NOTES */}
                <View style={styles.modalCard}>
                  <Text style={styles.modalSecTitle}>Private Internal Notes (QA Team Only)</Text>
                  {(selectedFeedback.internalNotes ?? []).map((note) => (
                    <View key={note.id} style={styles.noteBox}>
                      <Text style={styles.noteHead}>{note.author} · {note.createdAt}</Text>
                      <Text style={styles.noteBody}>{note.note}</Text>
                    </View>
                  ))}

                  <TextInput
                    value={internalNoteText}
                    onChangeText={setInternalNoteText}
                    placeholder="Write a private internal note..."
                    placeholderTextColor={Colors.muted}
                    style={[styles.textInput, { marginTop: 6 }]}
                  />
                  <Button
                    title="Add Internal Note"
                    compact
                    variant="secondary"
                    onPress={handleAddNote}
                    style={{ marginTop: 6 }}
                  />
                </View>

              </ScrollView>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { padding: 18, paddingBottom: 40, gap: 14 },
  heroSummaryCard: {
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 8,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.white, marginTop: 2 },
  statBadge: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  statBadgeVal: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.white },
  statBadgeLbl: { fontFamily: Fonts.sans, fontSize: 9, color: Colors.mintText },
  heroSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.mintText, lineHeight: 16 },
  metricsGrid: { flexDirection: 'row', gap: 6 },
  metricCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 10,
    alignItems: 'center',
  },
  metricVal: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.ink },
  metricLbl: { fontFamily: Fonts.sans, fontSize: 9, color: Colors.muted, marginTop: 2, textAlign: 'center' },
  alertBanner: {
    backgroundColor: Colors.paleGreen,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    borderRadius: Radii.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  alertText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.primaryGreen, flex: 1 },
  tabsRow: { gap: 8 },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.white,
  },
  tabChipActive: { backgroundColor: Colors.darkGreen, borderColor: Colors.darkGreen },
  tabChipText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  tabChipTextActive: { color: Colors.white },
  filterCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 14,
    gap: 8,
  },
  searchBox: {
    height: 40,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.ink,
  },
  filterLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted, marginTop: 4 },
  secTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.ink, marginTop: 2 },
  secSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, lineHeight: 16, marginTop: -4 },
  feedbackCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 14,
    gap: 8,
  },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  feedbackId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  feedbackProduct: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink, marginTop: 2 },
  feedbackMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catPill: {
    backgroundColor: Colors.paleGreen,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
  },
  catPillText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.primaryGreen },
  commentPreview: { fontFamily: Fonts.sans, fontStyle: 'italic', fontSize: 12, color: Colors.ink },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Colors.line,
    paddingTop: 8,
    marginTop: 4,
  },
  cardRating: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.muted },
  managePrompt: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  categoryGrid: { gap: 10 },
  categoryCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 14,
    gap: 8,
  },
  catCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catCardName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barTrack: { flex: 1, height: 6, backgroundColor: Colors.creamWarm, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: Colors.turmericYellow, borderRadius: 3 },
  pctText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.muted, width: 36, textAlign: 'right' },
  catSubText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.ink },
  catDrillLink: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  productAnalysisCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  prodTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  prodMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, marginTop: 2 },
  batchCard: {
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 14,
    gap: 6,
  },
  batchTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  batchCode: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.darkGreen },
  batchProdText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.ink },
  batchMetaText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  emptyBox: {
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.line,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 16, color: Colors.ink },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, textAlign: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(23,62,41,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
    gap: 12,
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
    paddingBottom: 8,
  },
  modalHeading: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.ink },
  modalCard: {
    backgroundColor: Colors.creamWarm,
    borderRadius: Radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.line,
    gap: 6,
  },
  modalSecTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.darkGreen, marginBottom: 2 },
  detailRow: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.ink },
  boldText: { fontFamily: Fonts.sansBold },
  customerCommentBox: {
    fontFamily: Fonts.sans,
    fontStyle: 'italic',
    fontSize: 12,
    color: Colors.ink,
    backgroundColor: Colors.white,
    padding: 8,
    borderRadius: Radii.sm,
    marginTop: 4,
  },
  photoContainer: {
    height: 160,
    borderRadius: Radii.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: Colors.creamDark,
  },
  photoImg: { width: '100%', height: '100%' },
  photoTag: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(23,62,41,0.85)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  photoTagText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.white },
  inputLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted, marginTop: 4 },
  textInput: {
    height: 38,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    backgroundColor: Colors.white,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Colors.ink,
  },
  noteBox: {
    backgroundColor: Colors.white,
    borderRadius: Radii.sm,
    padding: 8,
    borderWidth: 1,
    borderColor: Colors.line,
    gap: 2,
  },
  noteHead: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.muted },
  noteBody: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.ink },
});
