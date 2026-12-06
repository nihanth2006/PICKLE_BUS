import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';

export default function SupplierMoreScreen() {
  const router = useRouter();
  const quotations = useAppStore((s) => s.quotations);
  const invoices = useAppStore((s) => s.invoices);
  const conversations = useAppStore((s) => s.conversations);
  const supplierProfile = useAppStore((s) => s.supplierProfile);
  const customerUser = useAppStore((s) => s.customerUser);
  const myFpoListings = useAppStore((s) => s.myFpoListings);
  const incomingRequests = useAppStore((s) => s.incomingRequests);

  const orgName = supplierProfile?.orgName || customerUser?.fullName || 'GreenHarvest FPO';
  const contactPerson = supplierProfile?.contactPerson || customerUser?.fullName || 'FPO Coordinator';
  const locationText =
    [supplierProfile?.city || supplierProfile?.district, supplierProfile?.state]
      .filter(Boolean)
      .join(', ') || 'Chittoor, Andhra Pradesh';
  const verificationStatus = supplierProfile?.verificationStatus ?? 'Pending';
  const isVerified = verificationStatus === 'Verified';
  const initials =
    orgName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'FP';

  const pendingQuotes = quotations.filter((q) => q.status === 'NEW').length;
  const newIncoming = incomingRequests.filter((r) => r.status === 'NEW' || r.status === 'VIEWED').length;
  const unpaidInvoices = invoices.filter((i) => i.status !== 'Paid').length;
  const unreadChats = conversations
    .filter((c) => c.roleContext === 'supplier')
    .reduce((sum, c) => sum + c.unreadCount, 0);

  const items: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    sub: string;
    route: string;
  }[] = [
    {
      icon: 'megaphone-outline',
      title: 'Publish Raw Materials',
      sub: `${myFpoListings.length} active marketplace offers & certificates`,
      route: '/supplier/publish-raw-material',
    },
    {
      icon: 'git-compare-outline',
      title: 'Incoming Manufacturer Requests',
      sub: `${newIncoming} new matched procurement request${newIncoming === 1 ? '' : 's'}`,
      route: '/supplier/incoming-requests',
    },
    {
      icon: 'chatbubble-ellipses-outline',
      title: 'Business messages',
      sub: `${unreadChats} unread buyer messages`,
      route: '/shared/conversations',
    },
    {
      icon: 'document-text-outline',
      title: 'Quotation requests (RFQs)',
      sub: `${pendingQuotes} awaiting your response`,
      route: '/supplier/quotations',
    },
    {
      icon: 'shield-checkmark-outline',
      title: 'Quality & lot certificates',
      sub: `${locationText} QA inspections & FPO tags`,
      route: '/supplier/quality',
    },
    {
      icon: 'receipt-outline',
      title: 'Invoices & receivables',
      sub: `${unpaidInvoices} pending / overdue invoices`,
      route: '/supplier/invoices',
    },
    {
      icon: 'bar-chart-outline',
      title: 'Supplier analytics',
      sub: 'Revenue trends & ingredient demand',
      route: '/supplier/analytics',
    },
    {
      icon: 'notifications-outline',
      title: 'Notifications',
      sub: 'Order, RFQ & dispatch alerts',
      route: '/shared/notifications',
    },
    {
      icon: 'business-outline',
      title: 'FPO profile & documents',
      sub: `${orgName} · ${verificationStatus}`,
      route: '/supplier/profile',
    },
  ];

  return (
    <View style={styles.root}>
      <TopBar title="Supplier Hub" avatarText={initials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Pressable
          onPress={() => router.push('/supplier/profile')}
          style={({ pressed }) => [styles.orgCard, pressed && styles.pressed]}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.orgCopy}>
            <Text style={styles.orgName}>{orgName}</Text>
            <Text style={styles.orgMeta}>{contactPerson} · {locationText}</Text>
          </View>
          <StatusBadge
            label={verificationStatus.toUpperCase()}
            tone={isVerified ? 'green' : verificationStatus === 'Rejected' ? 'red' : 'amber'}
          />
        </Pressable>

        <View style={styles.menu}>
          {items.map((item, idx) => (
            <Pressable
              key={item.title}
              onPress={() => router.push(item.route as any)}
              style={({ pressed }) => [
                styles.row,
                idx === items.length - 1 && styles.rowLast,
                pressed && styles.pressedRow,
              ]}
            >
              <View style={styles.iconBox}>
                <Ionicons name={item.icon} size={18} color={Colors.primaryGreen} />
              </View>
              <View style={styles.copy}>
                <Text style={styles.rowTitle}>{item.title}</Text>
                <Text style={styles.rowSub}>{item.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Colors.muted} />
            </Pressable>
          ))}
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  orgCard: {
    marginTop: 14,
    marginBottom: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: { opacity: 0.9 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.white },
  orgCopy: { flex: 1, gap: 2 },
  orgName: { fontFamily: Fonts.serif, fontSize: 19, color: Colors.ink },
  orgMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  menu: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
  },
  rowLast: { borderBottomWidth: 0 },
  pressedRow: { backgroundColor: Colors.creamWarm },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  rowSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
});
