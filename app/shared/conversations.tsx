import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';
import { TabBar } from '@/components/common/TabBar';
import { LoadingState } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';

export default function ConversationsScreen() {
  const router = useRouter();
  const role = useAppStore((s) => s.role);
  const conversations = useAppStore((s) => s.conversations);
  const setActiveConversation = useAppStore((s) => s.setActiveConversation);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(false);

  const isMaker = role === 'manufacturer';
  const contextRole = isMaker ? 'manufacturer' : 'supplier';

  const scoped = conversations.filter((c) => c.roleContext === contextRole);
  const filtered = scoped.filter((c) => {
    const matchesQuery = (c.partyName + c.lastMessage + c.linkedRecordId)
      .toLowerCase()
      .includes(query.toLowerCase());
    if (!matchesQuery) return false;
    if (filter === 'unread') return c.unreadCount > 0;
    if (filter === 'quotations') return c.linkedRecordType === 'QT';
    if (filter === 'orders') return c.linkedRecordType === 'PO';
    return true;
  });

  const handleRefresh = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 600);
  };

  return (
    <View style={styles.root}>
      <TopBar
        title={isMaker ? 'Supplier conversations' : 'Business conversations'}
        showBack
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.demoBanner}>
          <Ionicons name="chatbubbles-outline" size={19} color={Colors.primaryGreen} />
          <View style={styles.bannerCopy}>
            <Text style={styles.bannerTitle}>Demonstration conversations</Text>
            <Text style={styles.bannerSub}>
              Only messages shared with this {isMaker ? 'business' : 'supplier'} workspace are shown.
            </Text>
          </View>
        </View>

        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search people, messages or record IDs"
          rightLabel="Refresh"
          onRightPress={handleRefresh}
        />

        <TabBar
          activeKey={filter}
          onSelect={setFilter}
          tabs={[
            { key: 'all', label: 'All' },
            { key: 'unread', label: 'Unread' },
            { key: 'quotations', label: 'Quotations' },
            { key: 'orders', label: 'Orders' },
          ]}
        />

        {loading ? (
          <LoadingState rows={3} height={72} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="chatbubble-ellipses-outline"
            title="No conversations found"
            description="Try a supplier, manufacturer, message keyword, quotation or order ID."
            actionLabel="Clear search"
            onAction={() => {
              setQuery('');
              setFilter('all');
            }}
          />
        ) : (
          filtered.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                setActiveConversation(item.id);
                router.push('/shared/chat');
              }}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{item.initials}</Text>
              </View>
              <View style={styles.rowBody}>
                <View style={styles.rowTop}>
                  <Text style={styles.partyName}>{item.partyName}</Text>
                  <Text style={styles.time}>{item.timestamp}</Text>
                </View>
                <Text style={styles.lastMsg} numberOfLines={1}>
                  {item.lastMessage}
                </Text>
                <View style={styles.recordRow}>
                  <Ionicons
                    name={
                      item.linkedRecordType === 'PO'
                        ? 'receipt-outline'
                        : item.linkedRecordType === 'QT'
                        ? 'chatbox-outline'
                        : 'document-text-outline'
                    }
                    size={12}
                    color={Colors.primaryGreen}
                  />
                  <Text style={styles.recordId}>{item.linkedRecordId}</Text>
                  {item.unreadCount > 0 && (
                    <View style={styles.unreadPill}>
                      <Text style={styles.unreadText}>{item.unreadCount}</Text>
                    </View>
                  )}
                </View>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  demoBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.paleGreen,
    marginTop: 12,
  },
  bannerCopy: { flex: 1, gap: 2 },
  bannerTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  bannerSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, lineHeight: 16 },
  row: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
  },
  pressed: { opacity: 0.8 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: Colors.white,
  },
  rowBody: { flex: 1, gap: 4 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  partyName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  time: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.muted },
  lastMsg: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  recordRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  recordId: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.primaryGreen, flex: 1 },
  unreadPill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  unreadText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.white },
});
