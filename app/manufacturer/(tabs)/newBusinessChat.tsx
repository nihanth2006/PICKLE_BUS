import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ManufacturerDesignTokens } from '@/components/manufacturer/newManufacturerThemeTokens';
import {
  BusinessConversation,
  newBusinessChatService,
  SupplierDirectoryItem,
} from '@/services/newBusinessChatService';
import { getBusinessInitials } from '@/services/newBusinessChatIdentity';
import { useAppStore } from '@/store/useAppStore';

type InboxFilter = 'all' | 'requirements' | 'direct' | 'archived';

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function ManufacturerBusinessChatInboxTab() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const [filter, setFilter] = useState<InboxFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [conversations, setConversations] = useState<BusinessConversation[]>([]);
  const [loading, setLoading] = useState(true);

  // New Direct Supplier Chat modal
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');
  const [suppliers, setSuppliers] = useState<SupplierDirectoryItem[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);
  const [openingSupplierId, setOpeningSupplierId] = useState<string | null>(null);

  const activeUserId = customerUser?.id || manufacturerProfile?.id || '';

  const loadData = useCallback(async () => {
    const statusParam = filter === 'archived' ? 'archived' : 'active';
    const list = await newBusinessChatService.getConversations('manufacturer', statusParam);
    setConversations(list);
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    loadData();
    const unsub = newBusinessChatService.subscribeToInbox('manufacturer', activeUserId, loadData);
    const interval = setInterval(loadData, 10000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [loadData, activeUserId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const loadDirectory = useCallback(async (q: string) => {
    setLoadingSuppliers(true);
    const res = await newBusinessChatService.getSuppliersDirectory(q);
    if (res.ok) {
      setSuppliers(res.suppliers);
    }
    setLoadingSuppliers(false);
  }, []);

  useEffect(() => {
    if (directoryOpen) {
      loadDirectory(directorySearch);
    }
  }, [directoryOpen, directorySearch, loadDirectory]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      const isDirect = Boolean(c.isDirectChat) || c.requestId === 'DIRECT';
      if (filter === 'direct' && !isDirect) return false;
      if (filter === 'requirements' && isDirect) return false;
      if (!q) return true;
      return (
        c.supplierName.toLowerCase().includes(q) ||
        c.ingredientName.toLowerCase().includes(q) ||
        (c.lastMessage || '').toLowerCase().includes(q) ||
        (c.supplierCity || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, filter, searchQuery]);

  const handleOpenConversation = (c: BusinessConversation) => {
    router.push({
      pathname: '/manufacturer/newManufacturerChatConversation',
      params: {
        conversationId: c.id,
        requestId: c.requestId,
        supplierId: c.supplierUserId,
        listingId: c.ingredientListingId || '',
        requirementId: c.requirementId || '',
        ingredientName: c.ingredientName,
        requestedQty: String(c.requiredQuantity || 0),
        godownName: c.godownName || '',
        supplierCity: c.supplierCity || '',
        supplierState: c.supplierState || '',
        isDirectChat: c.isDirectChat || c.requestId === 'DIRECT' ? 'true' : 'false',
      },
    });
  };

  const handleStartDirectChat = async (supplier: SupplierDirectoryItem) => {
    setOpeningSupplierId(supplier.supplierUserId);
    try {
      const res = await newBusinessChatService.openDirectSupplierChat(supplier.supplierUserId);
      if (!res.ok || !res.conversation) {
        showToast(res.error || 'Unable to start direct supplier chat.');
        return;
      }
      setDirectoryOpen(false);
      handleOpenConversation(res.conversation);
    } finally {
      setOpeningSupplierId(null);
    }
  };

  const orgTitle = manufacturerProfile?.companyName || 'Manufacturer Account';
  const avatarInitials = getBusinessInitials(orgTitle, 'MF');

  return (
    <View style={styles.root} testID="manufacturer-chat-screen">
      <TopBar title="Business Chat" avatarText={avatarInitials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero Banner */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>MANUFACTURER ↔ SUPPLIER CHAT</Text>
              <Text style={styles.heroTitle}>Supplier Conversations</Text>
            </View>
            <Pressable
              onPress={() => setDirectoryOpen(true)}
              style={styles.newDirectBtn}
              accessibilityRole="button"
              accessibilityLabel="Start direct supplier chat"
            >
              <Ionicons name="add" size={16} color="#083A15" />
              <Text style={styles.newDirectBtnText}>Direct Chat</Text>
            </Pressable>
          </View>
          <Text style={styles.heroSub}>
            Message verified suppliers in real time, exchange raw material photos and PDFs, and request structured quotations.
          </Text>
        </View>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color="#6B7280" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by supplier, material, or city..."
            placeholderTextColor="#6B7280"
            style={styles.searchInput}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} style={styles.clearBtn}>
              <Ionicons name="close-circle" size={18} color="#6B7280" />
            </Pressable>
          )}
        </View>

        {/* Segmented Filter Tabs */}
        <View style={styles.filterRow}>
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'requirements', label: 'Requirements' },
              { id: 'direct', label: 'Direct' },
              { id: 'archived', label: 'Archived' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setFilter(tab.id)}
                style={[styles.filterTab, active && styles.filterTabActive]}
              >
                <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {filter === 'archived' ? 'Archived Threads' : 'Conversations'} ({filteredConversations.length})
          </Text>
          <Pressable
            onPress={() => router.push('/manufacturer/newSupplierHub')}
            style={styles.newChatLink}
          >
            <Text style={styles.newChatLinkText}>Supplier Hub →</Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={ManufacturerDesignTokens.forestGreen} />
            <Text style={styles.loadingText}>Loading conversations...</Text>
          </View>
        ) : filteredConversations.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons
              name="chatbubbles-outline"
              size={36}
              color={ManufacturerDesignTokens.forestGreen}
            />
            <Text style={styles.emptyTitle}>
              {searchQuery
                ? 'No Matching Conversations'
                : filter === 'archived'
                ? 'No Archived Conversations'
                : 'No Conversations Yet'}
            </Text>
            <Text style={styles.emptySub}>
              {searchQuery
                ? 'Try clearing your search term or switching filters.'
                : 'Start a direct chat with any registered supplier or contact one from Supplier Hub.'}
            </Text>
            {!searchQuery && filter !== 'archived' && (
              <View style={styles.emptyActions}>
                <Pressable onPress={() => setDirectoryOpen(true)} style={styles.browseBtn}>
                  <Text style={styles.browseBtnText}>Start Direct Chat</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/manufacturer/newSupplierHub')}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Supplier Hub</Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.list}>
            {filteredConversations.map((c) => {
              const initials = getBusinessInitials(c.supplierName, 'SP');
              const isDirect = Boolean(c.isDirectChat) || c.requestId === 'DIRECT';
              const timeLabel = formatRelativeTime(c.lastMessageAt || c.updatedAt);

              return (
                <Pressable
                  key={c.id}
                  onPress={() => handleOpenConversation(c)}
                  style={({ pressed }) => [styles.convCard, pressed && styles.pressed]}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.headGroup}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initials}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.nameLine}>
                          <Text style={styles.supplierName} numberOfLines={1}>
                            {c.supplierName}
                          </Text>
                          {c.supplierVerified && (
                            <Ionicons name="checkmark-circle" size={14} color="#0E6626" />
                          )}
                        </View>
                        <Text style={styles.ingredientSub} numberOfLines={1}>
                          {isDirect
                            ? 'Direct Business Chat'
                            : `${c.ingredientName}${
                                c.requiredQuantity > 0
                                  ? ` · ${c.requiredQuantity.toLocaleString('en-IN')} ${c.unit}`
                                  : ''
                              }`}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.rightMeta}>
                      {timeLabel ? <Text style={styles.timeText}>{timeLabel}</Text> : null}
                      <StatusBadge
                        label={c.conversationStatus === 'archived' ? 'ARCHIVED' : isDirect ? 'DIRECT' : 'REQ'}
                        tone={c.conversationStatus === 'archived' ? 'grey' : isDirect ? 'blue' : 'green'}
                      />
                    </View>
                  </View>

                  <View style={styles.msgPreviewBox}>
                    <Text style={styles.lastMsg} numberOfLines={1}>
                      {c.lastMessagePreview || c.lastMessage || 'Open secure business thread...'}
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={ManufacturerDesignTokens.forestGreen}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Supplier Directory Modal for New Direct Chat */}
      <Modal
        visible={directoryOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDirectoryOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalKicker}>VERIFIED SUPPLIER DIRECTORY</Text>
                <Text style={styles.modalTitle}>Start Direct Business Chat</Text>
              </View>
              <Pressable onPress={() => setDirectoryOpen(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            <View style={styles.modalSearchWrap}>
              <View style={styles.searchBar}>
                <Ionicons name="search-outline" size={17} color="#6B7280" />
                <TextInput
                  value={directorySearch}
                  onChangeText={setDirectorySearch}
                  placeholder="Search supplier name or city..."
                  placeholderTextColor="#6B7280"
                  style={styles.searchInput}
                />
              </View>
            </View>

            <ScrollView contentContainerStyle={styles.modalList}>
              {loadingSuppliers ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="small" color="#0E6626" />
                  <Text style={styles.loadingText}>Loading suppliers...</Text>
                </View>
              ) : suppliers.length === 0 ? (
                <Text style={styles.emptyDirText}>
                  No registered suppliers found matching your search.
                </Text>
              ) : (
                suppliers.map((sup) => (
                  <Pressable
                    key={sup.supplierUserId}
                    onPress={() => handleStartDirectChat(sup)}
                    disabled={openingSupplierId !== null}
                    style={styles.dirRow}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {getBusinessInitials(sup.businessName, 'SP')}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameLine}>
                        <Text style={styles.supplierName} numberOfLines={1}>
                          {sup.businessName}
                        </Text>
                        {sup.verified && (
                          <Ionicons name="checkmark-circle" size={14} color="#0E6626" />
                        )}
                      </View>
                      <Text style={styles.ingredientSub} numberOfLines={1}>
                        {[sup.supplierType, sup.city, sup.state].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    {openingSupplierId === sup.supplierUserId ? (
                      <ActivityIndicator size="small" color="#0E6626" />
                    ) : (
                      <View style={styles.chatChip}>
                        <Text style={styles.chatChipText}>Chat</Text>
                      </View>
                    )}
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
  },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 118,
    gap: 12,
  },
  heroCard: {
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    padding: 15,
    gap: 6,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(6, 77, 32, 0.16)' } as any,
      default: { elevation: 3 },
    }),
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.9,
    color: ManufacturerDesignTokens.goldBright,
  },
  heroTitle: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: '#FFFFFF',
    marginTop: 2,
  },
  heroSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
    lineHeight: 17,
  },
  newDirectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5D56E',
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
  },
  newDirectBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#083A15',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: 'rgba(212, 175, 55, 0.65)',
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: '#111827',
    paddingVertical: 8,
  },
  clearBtn: {
    padding: 4,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    minHeight: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
  },
  filterTabActive: {
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderColor: ManufacturerDesignTokens.gold,
  },
  filterTabText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#374151',
  },
  filterTabTextActive: {
    color: '#FFFFFF',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: ManufacturerDesignTokens.deepGreen,
  },
  newChatLink: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  newChatLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: ManufacturerDesignTokens.forestGreen,
  },
  centerBox: { padding: 32, alignItems: 'center', gap: 8 },
  loadingText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: ManufacturerDesignTokens.mutedText,
  },
  emptyCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.4,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  emptySub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: ManufacturerDesignTokens.mutedText,
    textAlign: 'center',
    lineHeight: 17,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  browseBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  browseBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  secondaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: '#FAF5E6',
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  secondaryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: ManufacturerDesignTokens.deepGreen,
  },
  list: { gap: 10 },
  convCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
    gap: 9,
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(6, 77, 32, 0.06)' } as any,
      default: { elevation: 2 },
    }),
  },
  pressed: { opacity: 0.92 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headGroup: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 15, color: '#FFFFFF' },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  supplierName: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: ManufacturerDesignTokens.deepGreen,
    flexShrink: 1,
  },
  ingredientSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.mutedText,
    marginTop: 2,
  },
  rightMeta: {
    alignItems: 'flex-end',
    gap: 4,
  },
  timeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#6B7280',
  },
  msgPreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.goldBorderSubtle,
  },
  lastMsg: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: ManufacturerDesignTokens.bodyText,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 14, 12, 0.65)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '85%',
    backgroundColor: '#FAF8F2',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0E6626',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
    borderBottomColor: '#D4AF37',
  },
  modalKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.9,
    color: '#F5D56E',
  },
  modalTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: '#FFFFFF',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchWrap: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 6,
  },
  modalList: {
    padding: 14,
    gap: 10,
    paddingBottom: 28,
  },
  emptyDirText: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: '#6B7280',
    textAlign: 'center',
    paddingVertical: 24,
  },
  dirRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: 'rgba(212, 175, 55, 0.65)',
    borderRadius: 16,
    padding: 12,
  },
  chatChip: {
    backgroundColor: '#0E6626',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: Radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chatChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
});
