import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import {
  BusinessConversation,
  newBusinessChatService,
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

export default function NewSupplierChatInboxScreen() {
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const supplierProfile = useAppStore((s) => s.supplierProfile);

  const [filter, setFilter] = useState<InboxFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [conversations, setConversations] = useState<BusinessConversation[]>([]);
  const [loading, setLoading] = useState(true);

  const activeSupplierId = customerUser?.id || supplierProfile?.id || '';

  const loadData = useCallback(async () => {
    const statusParam = filter === 'archived' ? 'archived' : 'active';
    const list = await newBusinessChatService.getConversations('supplier', statusParam);
    setConversations(list);
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    loadData();
    const unsub = newBusinessChatService.subscribeToInbox('supplier', activeSupplierId, loadData);
    const interval = setInterval(loadData, 10000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [loadData, activeSupplierId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      const isDirect = Boolean(c.isDirectChat) || c.requestId === 'DIRECT';
      if (filter === 'direct' && !isDirect) return false;
      if (filter === 'requirements' && isDirect) return false;
      if (!q) return true;
      return (
        c.manufacturerName.toLowerCase().includes(q) ||
        c.ingredientName.toLowerCase().includes(q) ||
        (c.lastMessage || '').toLowerCase().includes(q) ||
        (c.deliveryLocation || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, filter, searchQuery]);

  return (
    <View style={styles.root}>
      <TopBar title="Supplier Business Chat" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <Text style={styles.heroKicker}>SUPPLIER ↔ MANUFACTURER INBOX</Text>
          <Text style={styles.heroTitle}>Manufacturer Inquiries & Quotes</Text>
          <Text style={styles.heroSub}>
            Reply directly to manufacturers, upload product photos or official PDF quotations, and track order confirmations in real time.
          </Text>
        </View>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color="#6B7280" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search manufacturer, material, or location..."
            placeholderTextColor="#6B7280"
            style={styles.searchInput}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} style={styles.clearBtn}>
              <Ionicons name="close-circle" size={18} color="#6B7280" />
            </Pressable>
          )}
        </View>

        {/* Filter Tabs */}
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

        <Text style={styles.sectionTitle}>
          {filter === 'archived' ? 'Archived Threads' : 'Active Conversations'} ({filteredConversations.length})
        </Text>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color="#0E6626" />
            <Text style={styles.loadingText}>Loading private conversations...</Text>
          </View>
        ) : filteredConversations.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="chatbubbles-outline" size={38} color="#0E6626" />
            <Text style={styles.emptyTitle}>
              {searchQuery
                ? 'No Matching Conversations'
                : filter === 'archived'
                ? 'No Archived Conversations'
                : 'No Manufacturer Chats Yet'}
            </Text>
            <Text style={styles.emptySub}>
              When a manufacturer contacts you directly or submits a quotation request on your raw materials, the thread appears here immediately.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filteredConversations.map((c) => {
              const initials = getBusinessInitials(c.manufacturerName, 'MF');
              const isDirect = Boolean(c.isDirectChat) || c.requestId === 'DIRECT';
              const timeLabel = formatRelativeTime(c.lastMessageAt || c.updatedAt);

              return (
                <Pressable
                  key={c.id}
                  onPress={() =>
                    router.push({
                      pathname: '/supplier/newDirectManufacturerChat',
                      params: {
                        conversationId: c.id,
                        requestId: c.requestId,
                        supplierId: c.supplierUserId,
                        manufacturerId: c.manufacturerUserId,
                        listingId: c.ingredientListingId || '',
                        requirementId: c.requirementId || '',
                        ingredientName: c.ingredientName,
                        requestedQty: String(c.requiredQuantity || 0),
                        godownName: c.godownName || '',
                        supplierCity: c.supplierCity || '',
                        supplierState: c.supplierState || '',
                        isDirectChat: isDirect ? 'true' : 'false',
                      },
                    })
                  }
                  style={({ pressed }) => [styles.convCard, pressed && styles.pressed]}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.headGroup}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initials}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.nameLine}>
                          <Text style={styles.partyName} numberOfLines={1}>
                            {c.manufacturerName}
                          </Text>
                          {c.manufacturerVerified && (
                            <Ionicons name="checkmark-circle" size={14} color="#0E6626" />
                          )}
                        </View>
                        <Text style={styles.ingredientSub} numberOfLines={1}>
                          {isDirect
                            ? 'Direct Business Inquiry'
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
                      {c.lastMessagePreview || c.lastMessage || 'Open negotiation thread...'}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color="#0E6626" />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FAF8F2',
  },
  scroll: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 96,
    gap: 12,
  },
  heroCard: {
    backgroundColor: '#0E6626',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    borderRadius: 20,
    padding: 15,
    gap: 5,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(6, 77, 32, 0.16)' } as any,
      default: { elevation: 3 },
    }),
  },
  heroKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.9,
    color: '#F5D56E',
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
  clearBtn: { padding: 4 },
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
    backgroundColor: '#0E6626',
    borderColor: '#D4AF37',
  },
  filterTabText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#374151',
  },
  filterTabTextActive: {
    color: '#FFFFFF',
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: '#083A15',
    marginTop: 2,
  },
  centerBox: { padding: 32, alignItems: 'center', gap: 8 },
  loadingText: { fontFamily: Fonts.sans, fontSize: 12, color: '#4B5563' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.4,
    borderColor: '#D4AF37',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: '#083A15' },
  emptySub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 17,
  },
  list: { gap: 10 },
  convCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.3,
    borderColor: '#D4AF37',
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
    backgroundColor: '#0E6626',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 15, color: '#FFFFFF' },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  partyName: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: '#083A15',
    flexShrink: 1,
  },
  ingredientSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: '#4B5563',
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
    backgroundColor: '#FAF5E6',
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
  },
  lastMsg: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#1F2937',
  },
});
