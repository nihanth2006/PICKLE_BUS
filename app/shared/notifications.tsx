import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';

export default function NotificationsScreen() {
  const router = useRouter();
  const role = useAppStore((s) => s.role);
  const notifications = useAppStore((s) => s.notifications);
  const markNotificationRead = useAppStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useAppStore((s) => s.markAllNotificationsRead);

  const items = notifications.filter((n) => n.role === role);
  const roleTitle = role.charAt(0).toUpperCase() + role.slice(1);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Notifications" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headRow}>
          <Text style={styles.headLabel}>{roleTitle} notifications</Text>
          <Pressable onPress={() => markAllNotificationsRead(role)}>
            <Text style={styles.markAll}>Mark all as read</Text>
          </Pressable>
        </View>

        {items.length === 0 ? (
          <EmptyState
            icon="notifications-off-outline"
            title="You’re all caught up"
            description="New order, batch, and quotation updates will appear here."
          />
        ) : (
          items.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                markNotificationRead(item.id);
                router.push(item.targetRoute as any);
              }}
              style={({ pressed }) => [
                styles.row,
                item.unread && styles.rowUnread,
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
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.time}>{item.time}</Text>
              </View>
              {item.unread && <View style={styles.unreadDot} />}
            </Pressable>
          ))
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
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
  rowUnread: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 6,
    ...WebGlassStyle.card(18),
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
  title: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.cream,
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
