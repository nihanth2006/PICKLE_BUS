import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  SafeAreaView,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '@/store/useAppStore';
import { Burgundy, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import {
  calculateBatchStockAssessments,
  calculatePacketConversion,
  matchShopsToProduct,
} from '@/services/slowMovingStockEngine';
import { roundQty, parseJarGrams } from '@/services/productionBatchEngine';
import { WholesaleShopProspect, RepackagingJob, WholesaleOffer, WholesaleOrder } from '@/types';
import { translateCategory, translateStatus, useTranslation } from '@/lib/i18n';

export default function SlowMovingStockScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const batches = useAppStore((s) => s.batches);
  const customerOrders = useAppStore((s) => s.customerOrders);
  const customerProducts = useAppStore((s) => s.customerProducts);
  const pickleRecipes = useAppStore((s) => s.pickleRecipes);
  const wholesaleShops = useAppStore((s) => s.wholesaleShops);
  const repackagingJobs = useAppStore((s) => s.repackagingJobs);
  const wholesaleOffers = useAppStore((s) => s.wholesaleOffers);
  const wholesaleOrders = useAppStore((s) => s.wholesaleOrders);

  const addWholesaleShop = useAppStore((s) => s.addWholesaleShop);
  const executeRepackagingJob = useAppStore((s) => s.executeRepackagingJob);
  const createWholesaleOffer = useAppStore((s) => s.createWholesaleOffer);
  const createWholesaleOrderFromOffer = useAppStore((s) => s.createWholesaleOrderFromOffer);
  const updateWholesaleOrderStatus = useAppStore((s) => s.updateWholesaleOrderStatus);

  const [activeTab, setActiveTab] = useState<'dashboard' | 'calculator' | 'shops' | 'matching' | 'orders'>('dashboard');
  const [searchFilter, setSearchFilter] = useState('');
  const [classificationFilter, setClassificationFilter] = useState<string>('ALL');

  // Calculator State
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [selectedPacketGrams, setSelectedPacketGrams] = useState<number>(50);
  const [materialLot, setMaterialLot] = useState('PKG-MAT-2026-Dec');
  const [labelVersion, setLabelVersion] = useState('v2.1-retail');
  const [operatorName, setOperatorName] = useState('Siva Kumar');
  const [supervisorName, setSupervisorName] = useState('Anand Rao (QA)');

  // Shop Add Modal State
  const [showAddShopModal, setShowAddShopModal] = useState(false);
  const [newShopName, setNewShopName] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newCategory, setNewCategory] = useState<WholesaleShopProspect['category']>('Kirana Store');
  const [newPaymentTerms, setNewPaymentTerms] = useState('7 Days Credit');

  // Offer Modal State
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerShopId, setOfferShopId] = useState('');
  const [offerBatchId, setOfferBatchId] = useState('');
  const [offerPacketSize, setOfferPacketSize] = useState('50 g');
  const [offerCount, setOfferCount] = useState(50);
  const [offerPrice, setOfferPrice] = useState(25);
  const [offerNotes, setOfferNotes] = useState('');

  const assessments = calculateBatchStockAssessments({
    batches,
    customerOrders,
    customerProducts,
    pickleRecipes,
  });

  const filteredAssessments = assessments.filter((a) => {
    const matchesSearch =
      a.productName.toLowerCase().includes(searchFilter.toLowerCase()) ||
      a.batchId.toLowerCase().includes(searchFilter.toLowerCase());
    const matchesClass = classificationFilter === 'ALL' || a.classification === classificationFilter;
    return matchesSearch && matchesClass;
  });

  const totalUnsoldKg = assessments.reduce((sum, a) => sum + a.availableUnsoldKg, 0);
  const slowMovingKg = assessments
    .filter((a) => a.classification === 'Slow Moving' || a.classification === 'Very Slow Moving' || a.classification === 'No Recent Sales')
    .reduce((sum, a) => sum + a.availableUnsoldKg, 0);
  const affectedCount = assessments.filter((a) => a.classification !== 'Normal Moving').length;
  const valueAtRisk = assessments
    .filter((a) => a.classification !== 'Normal Moving')
    .reduce((sum, a) => sum + a.estimatedStockValueInr, 0);
  const nearingExpiryCount = assessments.filter((a) => a.classification === 'Nearing Expiry').length;

  const selectedAssessment = assessments.find((a) => a.batchId === selectedBatchId) || assessments[0];
  const calcResult = selectedAssessment
    ? calculatePacketConversion(selectedAssessment.availableUnsoldKg, selectedPacketGrams)
    : { completePackets: 0, unpackedRemainderGrams: 0, totalPickleUsedKg: 0, estimatedPackagingLossKg: 0 };

  const handleRunRepackaging = () => {
    if (!selectedAssessment) return;
    executeRepackagingJob({
      batchId: selectedAssessment.batchId,
      productId: selectedAssessment.productId,
      productName: selectedAssessment.productName,
      bulkQtyUsedKg: calcResult.totalPickleUsedKg,
      packetSizeGrams: selectedPacketGrams,
      plannedPackets: calcResult.completePackets,
      actualPackets: calcResult.completePackets - 2, // minor QA drop
      rejectedPackets: 2,
      packagingWastageKg: calcResult.estimatedPackagingLossKg,
      remainingBulkKg: roundQty(selectedAssessment.availableUnsoldKg - calcResult.totalPickleUsedKg),
      packagingMaterialLot: materialLot,
      labelVersion,
      batchCode: `${selectedAssessment.batchId}-R${selectedPacketGrams}`,
      startDate: new Date().toISOString().slice(0, 10),
      completionDate: new Date().toISOString().slice(0, 10),
      operator: operatorName,
      supervisor: supervisorName,
      status: 'Completed',
    });
  };

  const handleSaveNewShop = () => {
    if (!newShopName.trim()) return;
    addWholesaleShop({
      shopName: newShopName,
      ownerName: newOwnerName || 'Store Manager',
      phone: newPhone || '+91 98000 00000',
      address: newAddress || 'Local Market Area',
      city: 'Vijayawada',
      district: 'NTR District',
      state: 'Andhra Pradesh',
      pinCode: '520001',
      lat: 16.5062,
      lng: 80.6480,
      category: newCategory,
      preferredPacketSizes: ['50 g', '100 g'],
      preferredProducts: ['Avakaya Mango Pickle', 'Magaya Pickle'],
      expectedOrderQty: 50,
      paymentTerms: newPaymentTerms,
      notes: 'Added via Small Shop Discovery portal.',
      lastContactDate: new Date().toISOString().slice(0, 10),
      relationshipStatus: 'New Prospect',
    });
    setNewShopName('');
    setNewOwnerName('');
    setNewPhone('');
    setNewAddress('');
    setShowAddShopModal(false);
  };

  const handleCreateOffer = () => {
    const shop = wholesaleShops.find((s) => s.id === offerShopId);
    const batch = assessments.find((a) => a.batchId === offerBatchId);
    if (!shop || !batch) return;

    createWholesaleOffer({
      shopId: shop.id,
      shopName: shop.shopName,
      productId: batch.productId,
      productName: batch.productName,
      batchId: batch.batchId,
      packetSize: offerPacketSize,
      packetCount: offerCount,
      totalQuantityKg: roundQty((offerCount * parseJarGrams(offerPacketSize)) / 1000),
      wholesalePricePerPacket: offerPrice,
      totalOfferValueInr: roundQty(offerCount * offerPrice),
      minOrderQuantity: 20,
      validityDate: '2026-12-25',
      deliveryEstimate: '2 Days',
      notes: offerNotes || 'Redistribution offer for high quality batch surplus.',
      status: 'Offer Sent',
    });
    setShowOfferModal(false);
    setOfferNotes('');
  };

  return (
    <BurgundyCanvas>
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <FrostedBackdrop variant="capsule" intensity={30} />
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={22} color={Burgundy.cream} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>{t('manufacturer.forecast.slowStockHeroTitle')}</Text>
            <Text style={styles.headerSubtitle}>{t('manufacturer.forecast.slowStockHeroSub')}</Text>
          </View>
        </View>

        {/* Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabScroll}
          contentContainerStyle={styles.tabScrollContent}
        >
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'dashboard' && styles.activeTabButton]}
            onPress={() => setActiveTab('dashboard')}
          >
            <Ionicons name="stats-chart" size={16} color={activeTab === 'dashboard' ? Burgundy.cream : Burgundy.goldLight} />
            <Text style={[styles.tabText, activeTab === 'dashboard' && styles.activeTabText]}>{t('manufacturer.forecast.tabOverview')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'calculator' && styles.activeTabButton]}
            onPress={() => setActiveTab('calculator')}
          >
            <Ionicons name="cube" size={16} color={activeTab === 'calculator' ? Burgundy.cream : Burgundy.goldLight} />
            <Text style={[styles.tabText, activeTab === 'calculator' && styles.activeTabText]}>{t('manufacturer.forecast.tabRepackage')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'shops' && styles.activeTabButton]}
            onPress={() => setActiveTab('shops')}
          >
            <Ionicons name="storefront" size={16} color={activeTab === 'shops' ? Burgundy.cream : Burgundy.goldLight} />
            <Text style={[styles.tabText, activeTab === 'shops' && styles.activeTabText]}>{t('manufacturer.forecast.tabShops')} ({wholesaleShops.length})</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'matching' && styles.activeTabButton]}
            onPress={() => setActiveTab('matching')}
          >
            <Ionicons name="git-compare" size={16} color={activeTab === 'matching' ? Burgundy.cream : Burgundy.goldLight} />
            <Text style={[styles.tabText, activeTab === 'matching' && styles.activeTabText]}>{t('manufacturer.forecast.smallShopsCount')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'orders' && styles.activeTabButton]}
            onPress={() => setActiveTab('orders')}
          >
            <Ionicons name="receipt" size={16} color={activeTab === 'orders' ? Burgundy.cream : Burgundy.goldLight} />
            <Text style={[styles.tabText, activeTab === 'orders' && styles.activeTabText]}>{t('manufacturer.forecast.tabOffers')} ({wholesaleOrders.length})</Text>
          </TouchableOpacity>
        </ScrollView>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* TAB 1: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <View style={styles.section}>
              {/* KPI Cards */}
              <View style={styles.kpiGrid}>
                <View style={styles.kpiCard}>
                  <FrostedBackdrop />
                  <Text style={styles.kpiLabel}>{t('manufacturer.forecast.totalSurplusKg')}</Text>
                  <Text style={styles.kpiValue}>{totalUnsoldKg} {t('units.kg')}</Text>
                  <Text style={styles.kpiSub}>{t('manufacturer.forecast.slowStockHeroKicker')}</Text>
                </View>
                <View style={[styles.kpiCard, { borderLeftColor: Burgundy.redText }]}>
                  <FrostedBackdrop />
                  <Text style={styles.kpiLabel}>{t('manufacturer.forecast.atRiskLots')}</Text>
                  <Text style={[styles.kpiValue, { color: Burgundy.redText }]}>{slowMovingKg} {t('units.kg')}</Text>
                  <Text style={styles.kpiSub}>{affectedCount} SKUs</Text>
                </View>
                <View style={styles.kpiCard}>
                  <FrostedBackdrop />
                  <Text style={styles.kpiLabel}>{t('manufacturer.forecast.recoveredRev')}</Text>
                  <Text style={styles.kpiValue}>₹{valueAtRisk.toLocaleString('en-IN')}</Text>
                  <Text style={styles.kpiSub}>{t('manufacturer.forecast.tabOffers')}</Text>
                </View>
                <View style={styles.kpiCard}>
                  <FrostedBackdrop />
                  <Text style={styles.kpiLabel}>{t('manufacturer.forecast.smallShopsCount')}</Text>
                  <Text style={[styles.kpiValue, { color: Burgundy.goldLight }]}>{nearingExpiryCount}</Text>
                  <Text style={styles.kpiSub}>{t('manufacturer.forecast.tabOverview')}</Text>
                </View>
              </View>

              {/* Filters */}
              <View style={styles.filterRow}>
                <TextInput
                  style={styles.searchInput}
                  placeholder={t('actions.search')}
                  placeholderTextColor={Burgundy.creamMuted}
                  value={searchFilter}
                  onChangeText={setSearchFilter}
                />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                {['ALL', 'Normal Moving', 'Slow Moving', 'Very Slow Moving', 'Nearing Expiry'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.filterChip, classificationFilter === cat && styles.activeFilterChip]}
                    onPress={() => setClassificationFilter(cat)}
                  >
                    <Text style={[styles.filterChipText, classificationFilter === cat && styles.activeFilterChipText]}>
                      {cat === 'ALL' ? translateCategory('All') : cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Batch Stock Analysis Table */}
            <Text style={styles.sectionTitle}>{t('manufacturer.forecast.tabOverview')}</Text>
            {filteredAssessments.map((item) => (
                <View key={item.batchId} style={styles.batchCard}>
                  <FrostedBackdrop />
                  <View style={styles.batchCardHeader}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.batchProduct}>{item.productName}</Text>
                      <Text style={styles.batchIdText}>{item.batchId} · Mfg: {item.manufacturingDate}</Text>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            item.classification === 'Normal Moving'
                              ? Burgundy.mintBg
                              : item.classification === 'Nearing Expiry'
                              ? Burgundy.goldSoft
                              : Burgundy.redBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusBadgeText,
                          {
                            color:
                              item.classification === 'Normal Moving'
                                ? Burgundy.mintText
                                : item.classification === 'Nearing Expiry'
                                ? Burgundy.goldLight
                                : Burgundy.redText,
                          },
                        ]}
                      >
                        {item.classification}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.batchMetricsGrid}>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>Released Qty</Text>
                      <Text style={styles.metricVal}>{item.releasedQuantityKg} kg</Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>Available Unsold</Text>
                      <Text style={[styles.metricVal, { color: Burgundy.redText }]}>{item.availableUnsoldKg} kg</Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>Stock Age</Text>
                      <Text style={styles.metricVal}>{item.stockAgeDays} days</Text>
                    </View>
                    <View style={styles.metricItem}>
                      <Text style={styles.metricLabel}>Valuation</Text>
                      <Text style={styles.metricVal}>₹{item.estimatedStockValueInr.toLocaleString('en-IN')}</Text>
                    </View>
                  </View>

                  <View style={styles.reasonBox}>
                    <Ionicons name="information-circle-outline" size={16} color={Burgundy.goldLight} />
                    <Text style={styles.reasonText}>{item.classificationReason}</Text>
                  </View>

                  {item.isEligibleForRedistribution && (
                    <TouchableOpacity
                      style={styles.redistributeButton}
                      onPress={() => {
                        setSelectedBatchId(item.batchId);
                        setActiveTab('calculator');
                      }}
                    >
                      <Ionicons name="cube-outline" size={16} color={Burgundy.cream} />
                      <Text style={styles.redistributeButtonText}>{t('manufacturer.forecast.calculatePacketsBtn')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
            ))}
          </View>
        )}

        {/* TAB 2: PACKET CALCULATOR */}
        {activeTab === 'calculator' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('manufacturer.forecast.repackageTitle')}</Text>
            <Text style={styles.sectionDesc}>
              {t('manufacturer.forecast.slowStockHeroSub')}
            </Text>

            <View style={styles.card}>
              <FrostedBackdrop />
              <Text style={styles.label}>{t('manufacturer.forecast.sourceLotLabel')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
                {assessments.filter((a) => a.isEligibleForRedistribution).map((a) => (
                  <TouchableOpacity
                    key={a.batchId}
                    style={[styles.batchSelectChip, selectedBatchId === a.batchId && styles.activeBatchSelectChip]}
                    onPress={() => setSelectedBatchId(a.batchId)}
                  >
                    <Text style={[styles.batchSelectText, selectedBatchId === a.batchId && styles.activeBatchSelectText]}>
                      {a.productName} ({a.availableUnsoldKg} {t('units.kg')})
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {selectedAssessment && (
                <View style={styles.selectedBatchSummary}>
                  <Text style={styles.summaryTitle}>{selectedAssessment.productName} ({selectedAssessment.batchId})</Text>
                  <Text style={styles.summaryInfo}>{t('manufacturer.forecast.totalSurplusKg')}: <Text style={{ fontWeight: 'bold' }}>{selectedAssessment.availableUnsoldKg} {t('units.kg')}</Text></Text>
                  <Text style={styles.summaryInfo}>{selectedAssessment.expiryDate}</Text>
                </View>
              )}

              <Text style={[styles.label, { marginTop: 16 }]}>{t('manufacturer.forecast.packetSizeLabel')}</Text>
              <View style={styles.packetSizeGrid}>
                {[20, 30, 40, 50, 60, 70, 100].map((size) => (
                  <TouchableOpacity
                    key={size}
                    style={[styles.sizeButton, selectedPacketGrams === size && styles.activeSizeButton]}
                    onPress={() => setSelectedPacketGrams(size)}
                  >
                    <Text style={[styles.sizeButtonText, selectedPacketGrams === size && styles.activeSizeButtonText]}>
                      {size} {t('units.grams')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Conversion Output */}
              <View style={styles.conversionResultBox}>
                <View style={styles.resultRow}>
                  <Text style={styles.resultLabel}>Complete Packets to Produce:</Text>
                  <Text style={styles.resultValue}>{calcResult.completePackets} packets ({selectedPacketGrams}g)</Text>
                </View>
                <View style={styles.resultRow}>
                  <Text style={styles.resultLabel}>Total Pickle Quantity Used:</Text>
                  <Text style={styles.resultValue}>{calcResult.totalPickleUsedKg} kg</Text>
                </View>
                <View style={styles.resultRow}>
                  <Text style={styles.resultLabel}>Estimated Packaging Loss (0.5%):</Text>
                  <Text style={styles.resultValue}>{calcResult.estimatedPackagingLossKg} kg</Text>
                </View>
                <View style={styles.resultRow}>
                  <Text style={styles.resultLabel}>Unpacked Bulk Remainder:</Text>
                  <Text style={styles.resultValue}>{calcResult.unpackedRemainderGrams} g</Text>
                </View>
              </View>

              <Text style={[styles.label, { marginTop: 16 }]}>Repackaging Control & Traceability</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  placeholder="Packaging Material Lot"
                  placeholderTextColor={Burgundy.creamMuted}
                  value={materialLot}
                  onChangeText={setMaterialLot}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Label Version"
                  placeholderTextColor={Burgundy.creamMuted}
                  value={labelVersion}
                  onChangeText={setLabelVersion}
                />
              </View>

              <TouchableOpacity style={styles.executeButton} onPress={handleRunRepackaging}>
                <Ionicons name="checkmark-circle" size={20} color={Burgundy.cream} />
                <Text style={styles.executeButtonText}>{t('manufacturer.forecast.calculatePacketsBtn')}</Text>
              </TouchableOpacity>
            </View>

            {/* Completed Repackaging Jobs */}
            <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Recent Repackaging Jobs</Text>
            {repackagingJobs.map((job) => (
              <View key={job.id} style={styles.jobCard}>
                <FrostedBackdrop />
                <View style={styles.jobHeader}>
                  <Text style={styles.jobTitle}>{job.productName} ({job.packetSizeGrams}g packets)</Text>
                  <Text style={styles.jobBadge}>{job.status}</Text>
                </View>
                <Text style={styles.jobMeta}>Batch: {job.batchId} | Packets Packed: {job.actualPackets} | Bulk Used: {job.bulkQtyUsedKg} kg</Text>
                <Text style={styles.jobMeta}>Operator: {job.operator} | Supervisor: {job.supervisor} | Date: {job.completionDate}</Text>
              </View>
            ))}
          </View>
        )}

        {/* TAB 3: SMALL SHOPS */}
        {activeTab === 'shops' && (
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>{t('manufacturer.forecast.tabShops')}</Text>
              <TouchableOpacity style={styles.primaryButton} onPress={() => setShowAddShopModal(true)}>
                <Ionicons name="add" size={16} color={Burgundy.cream} />
                <Text style={styles.primaryButtonText}>{t('manufacturer.forecast.addShopBtn')}</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.sectionDesc}>
              {t('manufacturer.forecast.slowStockHeroSub')}
            </Text>

            {wholesaleShops.map((shop) => (
              <View key={shop.id} style={styles.shopCard}>
                <FrostedBackdrop />
                <View style={styles.shopHeader}>
                  <View>
                    <Text style={styles.shopName}>{shop.shopName}</Text>
                    <Text style={styles.shopOwner}>{shop.ownerName} · {shop.phone}</Text>
                  </View>
                  <View style={styles.shopCategoryBadge}>
                    <Text style={styles.shopCategoryText}>{shop.category}</Text>
                  </View>
                </View>

                <Text style={styles.shopAddress}>{shop.address}, {shop.city}</Text>
                <Text style={styles.shopPrefs}>{shop.preferredPacketSizes.join(', ')}</Text>

                <View style={styles.shopFooter}>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusPillText}>{shop.relationshipStatus}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.offerLaunchButton}
                    onPress={() => {
                      setOfferShopId(shop.id);
                      setShowOfferModal(true);
                    }}
                  >
                    <Text style={styles.offerLaunchText}>{t('manufacturer.forecast.sendOfferBtn')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* TAB 4: SMART MATCHING */}
        {activeTab === 'matching' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Smart Product & Shop Matching</Text>
            <Text style={styles.sectionDesc}>
              AI recommendation engine matching surplus pickle batches with nearby retailers based on preferred packet sizes and historical demand.
            </Text>

            {assessments.filter((a) => a.isEligibleForRedistribution).slice(0, 2).map((batch) => {
              const matched = matchShopsToProduct(wholesaleShops, batch.productName, '50 g');
              return (
                <View key={batch.batchId} style={styles.matchCard}>
                  <FrostedBackdrop />
                  <Text style={styles.matchBatchTitle}>Surplus Batch: {batch.productName} ({batch.availableUnsoldKg} kg available)</Text>
                  {matched.slice(0, 3).map((m, idx) => (
                    <View key={idx} style={styles.matchShopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.matchShopName}>{m.shop.shopName}</Text>
                        <Text style={styles.matchReasonText}>{m.matchReason}</Text>
                      </View>
                      <View style={styles.matchScoreBadge}>
                        <Text style={styles.matchScoreText}>{m.matchScore}% Match</Text>
                      </View>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        )}

        {/* TAB 5: OFFERS & ORDERS */}
        {activeTab === 'orders' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('manufacturer.forecast.tabOffers')}</Text>
            <Text style={styles.sectionDesc}>{t('manufacturer.forecast.slowStockHeroSub')}</Text>

            {wholesaleOffers.map((offer) => (
              <View key={offer.id} style={styles.offerCard}>
                <FrostedBackdrop />
                <View style={styles.rowBetween}>
                  <Text style={styles.offerShopName}>{offer.shopName}</Text>
                  <Text style={styles.offerStatusBadge}>{translateStatus(offer.status)}</Text>
                </View>
                <Text style={styles.offerDetail}>{offer.productName} ({offer.packetSize})</Text>
                <Text style={styles.offerDetail}>{offer.packetCount} · ₹{offer.totalOfferValueInr.toLocaleString('en-IN')}</Text>

                {offer.status === 'Offer Sent' && (
                  <TouchableOpacity
                    style={styles.convertButton}
                    onPress={() => createWholesaleOrderFromOffer(offer.id, offer.wholesalePricePerPacket, '7 Days Credit')}
                  >
                    <Text style={styles.convertButtonText}>{t('manufacturer.forecast.createOrderBtn')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}

            <Text style={[styles.sectionTitle, { marginTop: 24 }]}>{t('manufacturer.forecast.tabOffers')}</Text>
            {wholesaleOrders.map((ord) => (
              <View key={ord.id} style={styles.orderCard}>
                <FrostedBackdrop />
                <View style={styles.rowBetween}>
                  <Text style={styles.orderIdText}>{ord.id} - {ord.shopName}</Text>
                  <Text style={styles.orderStatusBadge}>{translateStatus(ord.status)}</Text>
                </View>
                <Text style={styles.orderDetail}>{ord.productName} ({ord.packetSize} × {ord.packetCount})</Text>
                <Text style={styles.orderDetail}>₹{ord.totalValueInr.toLocaleString('en-IN')} · {ord.paymentTerms}</Text>

                <View style={styles.orderActionRow}>
                  <TouchableOpacity
                    style={styles.statusActionBtn}
                    onPress={() => updateWholesaleOrderStatus(ord.id, 'Dispatched')}
                  >
                    <Text style={styles.statusActionText}>{translateStatus('DISPATCHED')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.statusActionBtn}
                    onPress={() => updateWholesaleOrderStatus(ord.id, 'Delivered')}
                  >
                    <Text style={styles.statusActionText}>{translateStatus('DELIVERED')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Add Shop Modal */}
      <Modal visible={showAddShopModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>{t('manufacturer.forecast.addShopBtn')}</Text>
            <TextInput
              style={styles.input}
              placeholder="Shop Name (e.g. Sri Balaji Kirana)"
              placeholderTextColor={Burgundy.creamMuted}
              value={newShopName}
              onChangeText={setNewShopName}
            />
            <TextInput
              style={styles.input}
              placeholder={t('auth.fullName')}
              placeholderTextColor={Burgundy.creamMuted}
              value={newOwnerName}
              onChangeText={setNewOwnerName}
            />
            <TextInput
              style={styles.input}
              placeholder={t('auth.mobileNumber')}
              placeholderTextColor={Burgundy.creamMuted}
              value={newPhone}
              onChangeText={setNewPhone}
            />
            <TextInput
              style={styles.input}
              placeholder={t('manufacturer.procurement.fpoModals.deliveryAddressField')}
              placeholderTextColor={Burgundy.creamMuted}
              value={newAddress}
              onChangeText={setNewAddress}
            />
            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowAddShopModal(false)}>
                <Text style={styles.modalCancelText}>{t('actions.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSaveNewShop}>
                <Text style={styles.modalSaveText}>{t('actions.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Create Offer Modal */}
      <Modal visible={showOfferModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>{t('manufacturer.forecast.sendOfferBtn')}</Text>
            <Text style={styles.label}>{t('manufacturer.forecast.sourceLotLabel')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
              {assessments.filter((a) => a.isEligibleForRedistribution).map((a) => (
                <TouchableOpacity
                  key={a.batchId}
                  style={[styles.batchSelectChip, offerBatchId === a.batchId && styles.activeBatchSelectChip]}
                  onPress={() => setOfferBatchId(a.batchId)}
                >
                  <Text style={[styles.batchSelectText, offerBatchId === a.batchId && styles.activeBatchSelectText]}>
                    {a.productName} ({a.availableUnsoldKg} {t('units.kg')})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TextInput
              style={styles.input}
              placeholder="Packet Count (e.g. 50)"
              placeholderTextColor={Burgundy.creamMuted}
              keyboardType="numeric"
              value={String(offerCount)}
              onChangeText={(v) => setOfferCount(Number(v) || 50)}
            />
            <TextInput
              style={styles.input}
              placeholder="Wholesale Price per Packet (₹)"
              placeholderTextColor={Burgundy.creamMuted}
              keyboardType="numeric"
              value={String(offerPrice)}
              onChangeText={(v) => setOfferPrice(Number(v) || 25)}
            />
            <TextInput
              style={styles.input}
              placeholder={t('manufacturer.procurement.fpoModals.notesField')}
              placeholderTextColor={Burgundy.creamMuted}
              value={offerNotes}
              onChangeText={setOfferNotes}
            />

            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowOfferModal(false)}>
                <Text style={styles.modalCancelText}>{t('actions.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleCreateOffer}>
                <Text style={styles.modalSaveText}>{t('actions.submit')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: Burgundy.glassCapsule,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.capsule(22),
  },
  backButton: { marginRight: 12 },
  headerTitle: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 18, color: Burgundy.cream },
  headerSubtitle: { fontFamily: 'Inter_400Regular', fontSize: 12, color: Burgundy.creamMuted },
  tabScroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    flexGrow: 0,
    backgroundColor: Burgundy.glassCapsule,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
    ...WebGlassStyle.capsule(18),
  },
  tabScrollContent: { paddingHorizontal: 12, paddingVertical: 8 },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginRight: 8,
    ...WebGlassStyle.input(14),
  },
  activeTabButton: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  tabText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: Burgundy.creamSoft, marginLeft: 6 },
  activeTabText: { color: Burgundy.cream },
  content: { width: '100%', maxWidth: 460, alignSelf: 'center', padding: 16, paddingBottom: 40 },
  section: { marginBottom: 24 },
  sectionTitle: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 18, color: Burgundy.cream, marginBottom: 4 },
  sectionDesc: { fontFamily: 'Inter_400Regular', fontSize: 13, color: Burgundy.creamMuted, marginBottom: 16 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 20 },
  kpiCard: {
    width: '48%',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: Burgundy.gold,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  kpiLabel: { fontFamily: 'Inter_500Medium', fontSize: 11, color: Burgundy.creamSoft, marginBottom: 4 },
  kpiValue: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 20, color: Burgundy.cream, marginBottom: 2 },
  kpiSub: { fontFamily: 'Inter_400Regular', fontSize: 10, color: Burgundy.creamMuted },
  filterRow: { marginBottom: 16 },
  searchInput: {
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderRadius: 8,
    borderColor: Burgundy.glassBorder,
    paddingHorizontal: 12,
    height: 40,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginRight: 8,
  },
  activeFilterChip: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  filterChipText: { fontFamily: 'Inter_500Medium', fontSize: 12, color: Burgundy.creamSoft },
  activeFilterChipText: { color: Burgundy.cream },
  batchCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  batchCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  batchProduct: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 16, color: Burgundy.cream },
  batchIdText: { fontFamily: 'Inter_400Regular', fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusBadgeText: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  batchMetricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  metricItem: { alignItems: 'center' },
  metricLabel: { fontFamily: 'Inter_400Regular', fontSize: 10, color: Burgundy.creamMuted },
  metricVal: { fontFamily: 'Inter_700Bold', fontSize: 13, color: Burgundy.cream, marginTop: 2 },
  reasonBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    padding: 8,
    borderRadius: 6,
    marginBottom: 12,
  },
  reasonText: { fontFamily: 'Inter_400Regular', fontSize: 12, color: Burgundy.goldLight, marginLeft: 6, flex: 1 },
  redistributeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingVertical: 10,
    borderRadius: 8,
  },
  redistributeButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: Burgundy.cream, marginLeft: 6 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 12,
    padding: 16,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: Burgundy.creamSoft, marginBottom: 6 },
  batchSelectChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Burgundy.glassDark,
    marginRight: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  activeBatchSelectChip: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  batchSelectText: { fontFamily: 'Inter_500Medium', fontSize: 12, color: Burgundy.creamSoft },
  activeBatchSelectText: { color: Burgundy.cream },
  selectedBatchSummary: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  summaryTitle: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 14, color: Burgundy.cream, marginBottom: 4 },
  summaryInfo: { fontFamily: 'Inter_400Regular', fontSize: 12, color: Burgundy.creamSoft, marginBottom: 2 },
  packetSizeGrid: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 8 },
  sizeButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Burgundy.glassDark,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  activeSizeButton: { backgroundColor: Burgundy.gold, borderColor: Burgundy.gold },
  sizeButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: Burgundy.creamSoft },
  activeSizeButtonText: { color: Burgundy.creamBtnText },
  conversionResultBox: {
    backgroundColor: Burgundy.mintBg,
    borderRadius: 8,
    padding: 12,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  resultLabel: { fontFamily: 'Inter_500Medium', fontSize: 12, color: Burgundy.creamSoft },
  resultValue: { fontFamily: 'Inter_700Bold', fontSize: 12, color: Burgundy.mintText },
  inputRow: { flexDirection: 'row', gap: 10, marginVertical: 8 },
  input: {
    flex: 1,
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 42,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: Burgundy.cream,
    marginBottom: 12,
    ...WebGlassStyle.input(14),
  },
  executeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 12,
  },
  executeButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: Burgundy.cream, marginLeft: 8 },
  jobCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: Burgundy.mintText,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  jobHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  jobTitle: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 14, color: Burgundy.cream },
  jobBadge: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    color: Burgundy.mintText,
    backgroundColor: Burgundy.mintBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  jobMeta: { fontFamily: 'Inter_400Regular', fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  primaryButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: Burgundy.cream, marginLeft: 4 },
  shopCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  shopHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  shopName: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 15, color: Burgundy.cream },
  shopOwner: { fontFamily: 'Inter_400Regular', fontSize: 12, color: Burgundy.creamMuted, marginTop: 2 },
  shopCategoryBadge: { backgroundColor: Burgundy.goldSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  shopCategoryText: { fontFamily: 'Inter_600SemiBold', fontSize: 10, color: Burgundy.goldLight },
  shopAddress: { fontFamily: 'Inter_400Regular', fontSize: 12, color: Burgundy.creamSoft, marginBottom: 4 },
  shopPrefs: { fontFamily: 'Inter_500Medium', fontSize: 11, color: Burgundy.goldLight, marginBottom: 10 },
  shopFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorder,
    paddingTop: 10,
  },
  statusPill: { backgroundColor: Burgundy.blueBg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusPillText: { fontFamily: 'Inter_600SemiBold', fontSize: 11, color: Burgundy.blueText },
  offerLaunchButton: { backgroundColor: Burgundy.gold, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  offerLaunchText: { fontFamily: 'Inter_600SemiBold', fontSize: 11, color: Burgundy.creamBtnText },
  matchCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  matchBatchTitle: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 14, color: Burgundy.cream, marginBottom: 10 },
  matchShopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    borderRadius: 8,
    marginBottom: 8,
  },
  matchShopName: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: Burgundy.cream },
  matchReasonText: { fontFamily: 'Inter_400Regular', fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  matchScoreBadge: { backgroundColor: Burgundy.mintBg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  matchScoreText: { fontFamily: 'Inter_700Bold', fontSize: 12, color: Burgundy.mintText },
  offerCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: Burgundy.gold,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  offerShopName: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 15, color: Burgundy.cream },
  offerStatusBadge: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    color: Burgundy.goldLight,
    backgroundColor: Burgundy.goldSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  offerDetail: { fontFamily: 'Inter_400Regular', fontSize: 12, color: Burgundy.creamSoft, marginTop: 4 },
  convertButton: {
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
    marginTop: 10,
  },
  convertButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: Burgundy.cream },
  orderCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: Burgundy.mintText,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  orderIdText: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 14, color: Burgundy.cream },
  orderStatusBadge: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    color: Burgundy.mintText,
    backgroundColor: Burgundy.mintBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  orderDetail: { fontFamily: 'Inter_400Regular', fontSize: 12, color: Burgundy.creamSoft, marginTop: 4 },
  orderActionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  statusActionBtn: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  statusActionText: { fontFamily: 'Inter_600SemiBold', fontSize: 11, color: Burgundy.cream },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 4, 3, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 20,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(28),
  },
  modalTitle: { fontFamily: 'DMSerifDisplay_400Regular', fontSize: 18, color: Burgundy.cream, marginBottom: 16 },
  modalBtnRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 10 },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  modalCancelText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: Burgundy.creamSoft },
  modalSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  modalSaveText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: Burgundy.cream },
});
