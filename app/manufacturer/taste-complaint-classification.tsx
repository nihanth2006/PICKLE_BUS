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
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterChips } from '@/components/common/FilterChips';
import { useAppStore } from '@/store/useAppStore';
import { TasteFeedbackSubmission, TasteComplaintCategory, InvestigationStatus } from '@/types';
import { translateStatus, useTranslation } from '@/lib/i18n';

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
  const { t } = useTranslation();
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
    showToast(t('toasts.investigationUpdated', { id: selectedFeedback.id, status: translateStatus(newStatus) }));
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
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.tasteComplaintClassification')} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* HERO SECTION / STATS OVERVIEW */}
        <View style={styles.heroSummaryCard}>
          <FrostedBackdrop variant="elevated" intensity={30} />
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>{t('manufacturer.complaints.tasteIntelHero')}</Text>
              <Text style={styles.heroTitle}>{t('manufacturer.complaints.tasteIntelTitle')}</Text>
            </View>
            <View style={styles.statBadge}>
              <Text style={styles.statBadgeVal}>{totalFeedback}</Text>
              <Text style={styles.statBadgeLbl}>{t('manufacturer.complaints.totalFeedbackKicker')}</Text>
            </View>
          </View>
          <Text style={styles.heroSub}>
            {t('manufacturer.complaints.tasteIntelSub')}
          </Text>
        </View>

        {/* METRICS GRID (ACTUAL CALCULATED DATA) */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <FrostedBackdrop />
            <Text style={styles.metricVal}>{totalFeedback}</Text>
            <Text style={styles.metricLbl}>{t('manufacturer.complaints.totalFeedbackKicker')}</Text>
          </View>
          <View style={styles.metricCard}>
            <FrostedBackdrop />
            <Text style={[styles.metricVal, { color: Burgundy.redText }]}>{totalConcerns}</Text>
            <Text style={styles.metricLbl}>{t('manufacturer.complaints.openCasesKicker')}</Text>
          </View>
          <View style={styles.metricCard}>
            <FrostedBackdrop />
            <Text style={[styles.metricVal, { color: Burgundy.redText }]}>{newCount}</Text>
            <Text style={styles.metricLbl}>{t('statuses.NEW')}</Text>
          </View>
          <View style={styles.metricCard}>
            <FrostedBackdrop />
            <Text style={[styles.metricVal, { color: Burgundy.goldLight }]}>{inProgressCount}</Text>
            <Text style={styles.metricLbl}>{t('statuses.IN PROGRESS')}</Text>
          </View>
          <View style={styles.metricCard}>
            <FrostedBackdrop />
            <Text style={[styles.metricVal, { color: Burgundy.mintText }]}>{completedCount}</Text>
            <Text style={styles.metricLbl}>{t('statuses.COMPLETED')}</Text>
          </View>
        </View>

        {/* MOST FREQUENT REPORT BANNER */}
        <View style={styles.alertBanner}>
          <FrostedBackdrop variant="pill" intensity={22} />
          <Ionicons name="alert-circle" size={18} color={Burgundy.goldLight} />
          <Text style={styles.alertText}>
            {t('manufacturer.complaints.categoryBreakdown')}:{' '}
            <Text style={{ fontFamily: Fonts.sansBold }}>{mostFrequentIssue}</Text> ({categoryStats[mostFrequentIssue]?.count ?? 0})
          </Text>
        </View>

        {/* DASHBOARD NAVIGATION TABS */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {[
            { key: 'overview', label: `${t('manufacturer.complaints.allStatuses')} (${filteredFeedbacks.length})` },
            { key: 'categories', label: `${t('manufacturer.complaints.categoryBreakdown')} (9)` },
            { key: 'products', label: t('manufacturer.catalog.productsHeroTitle') },
            { key: 'batches', label: t('manufacturer.complaints.batchHotspots') },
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
              <FrostedBackdrop />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={t('actions.search')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.searchBox}
              />

              <Text style={styles.filterLabel}>{t('manufacturer.complaints.allCategories')}</Text>
              <FilterChips
                options={['All', ...CATEGORIES]}
                selected={selectedCategory}
                onSelect={(val) => setSelectedCategory(val as any)}
                getLabel={(opt) => (opt === 'All' ? t('manufacturer.complaints.filterAll') : opt)}
              />

              <Text style={styles.filterLabel}>{t('actions.filter')}</Text>
              <FilterChips
                options={distinctProducts}
                selected={selectedProductFilter}
                onSelect={setSelectedProductFilter}
                getLabel={(opt) => (opt === 'All' ? t('manufacturer.complaints.filterAll') : opt)}
              />

              <Text style={styles.filterLabel}>{t('manufacturer.complaints.allStatuses')}</Text>
              <FilterChips
                options={['All', ...STATUSES]}
                selected={selectedStatusFilter}
                onSelect={setSelectedStatusFilter}
                getLabel={(opt) =>
                  opt === 'All' ? t('manufacturer.complaints.filterAll') : translateStatus(opt)
                }
              />
            </View>

            <Text style={styles.secTitle}>
              {t('manufacturer.complaints.totalFeedbackKicker')} ({filteredFeedbacks.length})
            </Text>

            {filteredFeedbacks.length === 0 ? (
              <View style={styles.emptyBox}>
                <FrostedBackdrop />
                <Ionicons name="search-outline" size={32} color={Burgundy.creamMuted} />
                <Text style={styles.emptyTitle}>{t('nav.noNotifications')}</Text>
                <Text style={styles.emptySub}>{t('actions.reset')}</Text>
              </View>
            ) : (
              filteredFeedbacks.map((f) => (
                <Pressable
                  key={f.id}
                  style={styles.feedbackCard}
                  onPress={() => handleOpenDetail(f)}
                >
                  <FrostedBackdrop />
                  <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.feedbackId}>{f.id}</Text>
                      <Text style={styles.feedbackProduct}>{f.productName}</Text>
                    </View>
                    <StatusBadge
                      label={translateStatus(f.investigationStatus)}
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
                    {f.customerName} · #{f.orderId} · {f.batchRef ?? '—'} · {f.createdAt}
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
                    <Text style={styles.cardRating}>
                      {f.overallRating}★ · {f.wouldBuyAgain}
                    </Text>
                    <Text style={styles.managePrompt}>{t('manufacturer.complaints.inspectCaseBtn')} →</Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        )}

        {/* TAB 2: CATEGORY MATRIX (INTERACTIVE CARDS) */}
        {activeTab === 'categories' && (
          <View style={{ gap: 12 }}>
            <Text style={styles.secTitle}>{t('manufacturer.complaints.categoryBreakdown')}</Text>
            <Text style={styles.secSub}>
              {t('manufacturer.complaints.tasteIntelSub')}
            </Text>

            <View style={styles.categoryGrid}>
              {CATEGORIES.map((cat) => {
                const data = categoryStats[cat] || { count: 0, subcategories: {} };
                const pct = totalFeedback > 0 ? Math.round((data.count / totalFeedback) * 100) : 0;
                
                // top subcategory
                let topSub = t('actions.none');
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
                    <FrostedBackdrop />
                    <View style={styles.catCardTop}>
                      <Text style={styles.catCardName}>{cat}</Text>
                      <StatusBadge label={`${data.count}`} tone={data.count > 0 ? 'amber' : 'grey'} />
                    </View>

                    <View style={styles.progressRow}>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${Math.min(100, pct * 2)}%` }]} />
                      </View>
                      <Text style={styles.pctText}>{pct}%</Text>
                    </View>

                    <Text style={styles.catSubText}>
                      <Text style={{ fontFamily: Fonts.sansBold }}>{topSub}</Text>
                    </Text>

                    <Text style={styles.catDrillLink}>{t('manufacturer.complaints.inspectCaseBtn')} →</Text>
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
                <FrostedBackdrop />
                <View style={{ flex: 1 }}>
                  <Text style={styles.prodTitle}>{p.name}</Text>
                  <Text style={styles.prodMeta}>Reported Concerns: {p.count} | Primary Issue: {p.topConcern}</Text>
                </View>
                <Button
                  title={t('actions.filter')}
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
            <Text style={styles.secTitle}>{t('manufacturer.complaints.batchHotspots')}</Text>
            <Text style={styles.secSub}>
              {t('manufacturer.dashboard.linkedToBatchesSub')}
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
                <FrostedBackdrop />
                <View style={styles.batchTop}>
                  <Text style={styles.batchCode}>{b.batchId}</Text>
                  <StatusBadge label={`${b.complaintsCount}`} tone={b.complaintsCount > 0 ? 'amber' : 'green'} />
                </View>
                <Text style={styles.batchProdText}>{b.product} · {b.recipeVersion}</Text>
                <Text style={styles.batchMetaText}>{b.productionDate} · {b.topIssue}</Text>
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
              <FrostedBackdrop variant="elevated" intensity={38} />
              <View style={styles.modalHead}>
                <Text style={styles.modalHeading}>
                  {t('manufacturer.complaints.investigationModalTitle')}: {selectedFeedback.id}
                </Text>
                <Pressable onPress={() => setSelectedFeedback(null)}>
                  <Ionicons name="close" size={24} color={Burgundy.cream} />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
                
                {/* CUSTOMER REPORT DETAILS */}
                <View style={styles.modalCard}>
                  <FrostedBackdrop />
                  <Text style={styles.modalSecTitle}>{t('manufacturer.complaints.customerAnswersHeading')}</Text>
                  <Text style={styles.detailRow}>
                    <Text style={styles.boldText}>{selectedFeedback.customerName}</Text> · <Text style={styles.boldText}>{selectedFeedback.productName}</Text>
                  </Text>
                  <Text style={styles.detailRow}>
                    #{selectedFeedback.orderId} · {selectedFeedback.batchRef ?? '—'}
                  </Text>
                  <Text style={styles.detailRow}>
                    {t('manufacturer.complaints.spice')}: {selectedFeedback.spiceFeedback} | {t('manufacturer.complaints.sourness')}: {selectedFeedback.sournessFeedback} | {t('manufacturer.complaints.saltiness')}: {selectedFeedback.saltinessFeedback} | {t('manufacturer.complaints.oilLevel')}: {selectedFeedback.oilFeedback} | {t('manufacturer.complaints.sweetness')}: {selectedFeedback.sweetnessFeedback}
                  </Text>
                  
                  {selectedFeedback.additionalIssues.length > 0 && (
                    <Text style={styles.detailRow}>
                      {t('manufacturer.complaints.issuesSelected')}: <Text style={styles.boldText}>{selectedFeedback.additionalIssues.join(', ')}</Text>
                    </Text>
                  )}

                  <Text style={styles.detailRow}>{selectedFeedback.overallRating}★ | {selectedFeedback.wouldBuyAgain}</Text>
                  
                  {selectedFeedback.writtenComment ? (
                    <Text style={styles.customerCommentBox}>"{selectedFeedback.writtenComment}"</Text>
                  ) : null}
                </View>

                {/* ATTACHED PHOTO */}
                {selectedFeedback.photoUrl ? (
                  <View style={styles.photoContainer}>
                    <Image source={{ uri: selectedFeedback.photoUrl }} style={styles.photoImg} resizeMode="cover" />
                    <View style={styles.photoTag}>
                      <FrostedBackdrop variant="pill" intensity={24} />
                      <Text style={styles.photoTagText}>{t('chat.types.Ingredient photos')}</Text>
                    </View>
                  </View>
                ) : null}

                {/* INVESTIGATION MANAGEMENT */}
                <View style={styles.modalCard}>
                  <FrostedBackdrop />
                  <Text style={styles.modalSecTitle}>{t('manufacturer.complaints.updateStatusLabel')}</Text>

                  <Text style={styles.inputLabel}>{t('manufacturer.complaints.updateStatusLabel')}</Text>
                  <FilterChips
                    options={STATUSES}
                    selected={newStatus}
                    onSelect={(val) => setNewStatus(val as InvestigationStatus)}
                    getLabel={(opt) => translateStatus(opt)}
                  />

                  <Text style={styles.inputLabel}>{t('manufacturer.createBatch.supervisorLabel')}</Text>
                  <TextInput
                    value={assignee}
                    onChangeText={setAssignee}
                    style={styles.textInput}
                    placeholder="e.g. R. Prasad (QA Lead)"
                    placeholderTextColor={Burgundy.creamMuted}
                  />

                  <Text style={styles.inputLabel}>{t('manufacturer.complaints.batchIdPrefix', { id: '' })}</Text>
                  <TextInput
                    value={linkedBatch}
                    onChangeText={setLinkedBatch}
                    style={styles.textInput}
                    placeholder="e.g. BAT-AVA-260610-02"
                    placeholderTextColor={Burgundy.creamMuted}
                  />

                  <Text style={styles.inputLabel}>{t('manufacturer.batchDetails.varianceReasonField')}</Text>
                  <TextInput
                    value={contributingFactors}
                    onChangeText={setContributingFactors}
                    style={styles.textInput}
                    placeholder={t('manufacturer.complaints.notePlaceholder')}
                    placeholderTextColor={Burgundy.creamMuted}
                  />

                  <Text style={styles.inputLabel}>{t('manufacturer.batchDetails.observationsField')}</Text>
                  <TextInput
                    value={findings}
                    onChangeText={setFindings}
                    multiline
                    style={[styles.textInput, { height: 64, textAlignVertical: 'top' }]}
                    placeholder={t('manufacturer.complaints.notePlaceholder')}
                    placeholderTextColor={Burgundy.creamMuted}
                  />

                  <Text style={styles.inputLabel}>{t('manufacturer.batchDetails.correctiveTakenField')}</Text>
                  <TextInput
                    value={correctiveActions}
                    onChangeText={setCorrectiveActions}
                    style={styles.textInput}
                    placeholder={t('manufacturer.batchDetails.correctivePlaceholder')}
                    placeholderTextColor={Burgundy.creamMuted}
                  />

                  <Button
                    title={t('actions.save')}
                    variant="turmeric"
                    fullWidth
                    onPress={handleSaveInvestigation}
                    style={{ marginTop: 10 }}
                  />
                </View>

                {/* PRIVATE INTERNAL AUDIT NOTES */}
                <View style={styles.modalCard}>
                  <FrostedBackdrop />
                  <Text style={styles.modalSecTitle}>{t('manufacturer.complaints.addInternalNote')}</Text>
                  {(selectedFeedback.internalNotes ?? []).map((note) => (
                    <View key={note.id} style={styles.noteBox}>
                      <Text style={styles.noteHead}>{note.author} · {note.createdAt}</Text>
                      <Text style={styles.noteBody}>{note.note}</Text>
                    </View>
                  ))}

                  <TextInput
                    value={internalNoteText}
                    onChangeText={setInternalNoteText}
                    placeholder={t('manufacturer.complaints.notePlaceholder')}
                    placeholderTextColor={Burgundy.creamMuted}
                    style={[styles.textInput, { marginTop: 6 }]}
                  />
                  <Button
                    title={t('manufacturer.complaints.saveNoteBtn')}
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
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    padding: 18,
    paddingBottom: 40,
    gap: 14,
  },
  heroSummaryCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(24),
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream, marginTop: 2 },
  statBadge: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  statBadgeVal: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.goldLight },
  statBadgeLbl: { fontFamily: Fonts.sans, fontSize: 9, color: Burgundy.creamSoft },
  heroSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  metricsGrid: { flexDirection: 'row', gap: 6 },
  metricCard: {
    flex: 1,
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  metricVal: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  metricLbl: { fontFamily: Fonts.sans, fontSize: 9, color: Burgundy.creamMuted, marginTop: 2, textAlign: 'center' },
  alertBanner: {
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.input(16),
  },
  alertText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.goldLight, flex: 1 },
  tabsRow: { gap: 8 },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
  },
  tabChipActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  tabChipText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamSoft },
  tabChipTextActive: { color: Burgundy.cream },
  filterCard: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  searchBox: {
    height: 40,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  filterLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamMuted, marginTop: 4 },
  secTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 2 },
  secSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, lineHeight: 16, marginTop: -4 },
  feedbackCard: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  feedbackId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  feedbackProduct: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream, marginTop: 2 },
  feedbackMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catPill: {
    backgroundColor: Burgundy.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  catPillText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  commentPreview: { fontFamily: Fonts.sans, fontStyle: 'italic', fontSize: 12, color: Burgundy.creamSoft },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorder,
    paddingTop: 8,
    marginTop: 4,
  },
  cardRating: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamMuted },
  managePrompt: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  categoryGrid: { gap: 10 },
  categoryCard: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  catCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catCardName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barTrack: { flex: 1, height: 6, backgroundColor: Burgundy.glassDark, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: Burgundy.gold, borderRadius: 3 },
  pctText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamMuted, width: 36, textAlign: 'right' },
  catSubText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  catDrillLink: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  productAnalysisCard: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  prodTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  prodMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  batchCard: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 14,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  batchTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  batchCode: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  batchProdText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  batchMetaText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  emptyBox: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 3, 3, 0.72)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(28),
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
    paddingBottom: 8,
  },
  modalHeading: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  modalCard: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  modalSecTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight, marginBottom: 2 },
  detailRow: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  boldText: { fontFamily: Fonts.sansBold, color: Burgundy.cream },
  customerCommentBox: {
    fontFamily: Fonts.sans,
    fontStyle: 'italic',
    fontSize: 12,
    color: Burgundy.creamSoft,
    backgroundColor: Burgundy.glassInput,
    padding: 8,
    borderRadius: Radii.sm,
    marginTop: 4,
  },
  photoContainer: {
    height: 160,
    borderRadius: Radii.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: Burgundy.glassDark,
  },
  photoImg: { width: '100%', height: '100%' },
  photoTag: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: Burgundy.glassCapsule,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    ...WebGlassStyle.capsule(16),
  },
  photoTagText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.cream },
  inputLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamMuted, marginTop: 4 },
  textInput: {
    height: 38,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  noteBox: {
    backgroundColor: Burgundy.glassInput,
    borderRadius: Radii.sm,
    padding: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    gap: 2,
  },
  noteHead: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.creamMuted },
  noteBody: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
});
