import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { createUniqueRealtimeTopic, supabase } from '@/lib/supabase';
import { mergeNotificationsWithProcurement } from '@/services/procurementWorkflow';
import {
  fetchNotificationInbox,
  markAllPersistedNotificationsRead,
  markPersistedNotificationRead,
  type PersistedNotificationItem,
} from '@/services/newCustomerOrderService';

export default function NotificationsScreen() {
  const router = useRouter();
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);
  const notifications = useAppStore((s) => s.notifications);
  const procurementNotifications = useAppStore((s) => s.procurementNotifications);
  const markNotificationRead = useAppStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useAppStore((s) => s.markAllNotificationsRead);
  const loadMarketplaceData = useAppStore((s) => s.loadMarketplaceData);

  const [persistedItems, setPersistedItems] = useState<PersistedNotificationItem[]>([]);

  const loadPersisted = useCallback(async () => {
    const inboxRole =
      role === 'customer' || role === 'manufacturer' || role === 'supplier' ? role : undefined;
    const inbox = await fetchNotificationInbox(inboxRole);
    setPersistedItems(inbox);
  }, [role]);

  useFocusEffect(
    useCallback(() => {
      loadPersisted();
      if (role === 'supplier' || role === 'manufacturer') {
        loadMarketplaceData().catch(() => {});
      }
    }, [role, loadPersisted, loadMarketplaceData])
  );

  const loadPersistedRef = useRef(loadPersisted);
  loadPersistedRef.current = loadPersisted;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadPersistedRef.current();
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!supabase || !customerUser?.id) return;
    const channel = supabase
      .channel(createUniqueRealtimeTopic(`user-notifs-${customerUser.id}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${customerUser.id}` },
        () => {
          loadPersistedRef.current();
        }
      )
      .subscribe();
    return () => {
      try {
        supabase?.removeChannel(channel)?.catch?.(() => {});
      } catch {
        // Ignore teardown race during unmount
      }
    };
  }, [customerUser?.id]);

  const items = useMemo(() => {
    const base = mergeNotificationsWithProcurement(notifications, procurementNotifications, role);
    const seen = new Set<string>();
    const combined: Array<{
      id: string;
      icon: string;
      title: string;
      body: string;
      time: string;
      targetRoute?: string;
      unread: boolean;
      persisted?: boolean;
      notificationType?: string;
    }> = [];

    for (const p of persistedItems) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      combined.push({ ...p, persisted: true });
    }
    for (const b of base) {
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      combined.push(b);
    }
    return combined;
  }, [persistedItems, notifications, procurementNotifications, role]);

  const unreadCount = useMemo(() => items.filter((n) => n.unread).length, [items]);
  const roleTitle = role.charAt(0).toUpperCase() + role.slice(1);

  const handleMarkAllRead = () => {
    markAllNotificationsRead(role);
    const inboxRole =
      role === 'customer' || role === 'manufacturer' || role === 'supplier' ? role : undefined;
    markAllPersistedNotificationsRead(inboxRole);
    for (const p of persistedItems) {
      if (p.unread) {
        markPersistedNotificationRead(p.id);
      }
    }
    setPersistedItems((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const isCustomer = role === 'customer';
  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const isIllustratedCanvas =
    isCustomer || ((role === 'manufacturer' || role === 'supplier') && !isAdmin);

  const content = (
    <>
      <TopBar title="Notifications" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.headRow, isIllustratedCanvas && styles.headRowCustomer]}>
          <Text style={styles.headLabel}>
            {roleTitle} notifications{unreadCount > 0 ? ` (${unreadCount} unread)` : ''}
          </Text>
          {items.length > 0 && (
            <Pressable
              onPress={handleMarkAllRead}
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
            >
              <Text style={styles.markAll}>Mark all as read</Text>
            </Pressable>
          )}
        </View>

        {items.length === 0 ? (
          <View style={isIllustratedCanvas ? styles.emptyWrapCustomer : undefined}>
            <EmptyState
              icon="notifications-off-outline"
              title="You’re all caught up"
              description="New order, delivery, batch, and quotation updates will appear here."
            />
          </View>
        ) : (
          items.map((item, idx) => (
            <Pressable
              key={`${item.id || 'notif'}-${idx}`}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}. ${item.body}`}
              onPress={() => {
                markNotificationRead(item.id);
                if (item.persisted) {
                  markPersistedNotificationRead(item.id);
                  setPersistedItems((prev) =>
                    prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
                  );
                }
                if (item.targetRoute) {
                  router.push(item.targetRoute as any);
                }
              }}
              style={({ pressed }) => [
                styles.row,
                isIllustratedCanvas && styles.rowCustomer,
                item.unread && styles.rowUnread,
                isIllustratedCanvas && item.unread && styles.rowUnreadCustomer,
                pressed && styles.pressed,
              ]}
            >
              {item.unread && <FrostedBackdrop variant="elevated" intensity={22} />}
              <View style={styles.iconBox}>
                <Ionicons
                  name={item.icon as keyof typeof Ionicons.glyphMap}
                  size={19}
                  color={Burgundy.goldLight}
                />
              </View>
              <View style={styles.copy}>
                <View style={styles.titleRow}>
                  <Text style={styles.title}>{item.title}</Text>
                  {Boolean(item.notificationType) && (
                    <View style={styles.typeBadge}>
                      <Text style={styles.typeBadgeText}>
                        {String(item.notificationType).replace(/^ORDER_/, '').replace(/_/g, ' ')}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.time}>{item.time}</Text>
              </View>
              {item.unread && <View style={styles.unreadDot} />}
            </Pressable>
          ))
        )}
      </ScrollView>
    </>
  );

  if (isCustomer) {
    return (
      <NewCustomerThemeCanvas variant="account" style={styles.root}>
        {content}
      </NewCustomerThemeCanvas>
    );
  }

  return <BurgundyCanvas style={styles.root}>{content}</BurgundyCanvas>;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 18,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  headRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 10,
  },
  headRowCustomer: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  emptyWrapCustomer: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    paddingHorizontal: 8,
  },
  headLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
  },
  markAll: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.goldLight,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    position: 'relative',
    overflow: 'hidden',
  },
  rowCustomer: {
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderBottomWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderBottomColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    marginBottom: 8,
  },
  rowUnread: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 6,
    ...WebGlassStyle.card(18),
  },
  rowUnreadCustomer: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderColor: CustomerThemePalette.warmBorderStrong,
    marginBottom: 8,
  },
  pressed: {
    opacity: 0.8,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Burgundy.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.cream,
  },
  typeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  typeBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8.5,
    color: Burgundy.goldLight,
    letterSpacing: 0.4,
  },
  body: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: Burgundy.creamSoft,
  },
  time: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: Burgundy.creamMuted,
    marginTop: 2,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Burgundy.gold,
    marginTop: 4,
  },
});
