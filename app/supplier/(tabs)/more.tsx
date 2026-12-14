import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { NewUserProfileAvatar } from '@/components/common/newUserProfileAvatar';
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
      icon: 'grid-outline',
      title: 'Supplier Hub Command Center',
      sub: 'Manage multi-godown raw material listings, stock reservations & enquiries',
      route: '/supplier/newSupplierHubDashboard',
    },
    {
      icon: 'add-circle-outline',
      title: 'Add Raw Ingredient (15 Fields)',
      sub: 'Publish harvest stock with photos and mandatory warehouse City & State',
      route: '/supplier/newAddIngredient',
    },
    {
      icon: 'business-outline',
      title: 'My Godowns & Warehouses',
      sub: 'Create or edit physical storage warehouses and sync stock locations',
      route: '/supplier/newGodowns',
    },
    {
      icon: 'chatbubbles-outline',
      title: 'Supplier Business Chat Inbox',
      sub: 'Direct private 1-to-1 negotiation threads with manufacturers',
      route: '/supplier/newSupplierChatInbox',
    },
    {
      icon: 'storefront-outline',
      title: 'Incoming Manufacturer Requests',
      sub: 'Browse & respond to manufacturer open raw material requirements',
      route: '/supplier/newIncomingRequests',
    },
    {
      icon: 'megaphone-outline',
      title: 'Publish Raw Materials',
      sub: `${myFpoListings.length} active marketplace offers & certificates`,
      route: '/supplier/publish-raw-material',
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
    <BurgundyCanvas>
      <TopBar title="Supplier Hub" avatarText={initials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Pressable
          onPress={() => router.push('/supplier/profile')}
          style={({ pressed }) => [styles.orgCard, pressed && styles.pressed]}
        >
          <FrostedBackdrop variant="elevated" intensity={28} />
          <NewUserProfileAvatar
            avatarUrl={customerUser?.avatarUrl}
            gender={customerUser?.gender}
            size={48}
            showGlow={false}
            borderWidth={2}
            testID="supplier-more-avatar"
          />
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
          <FrostedBackdrop />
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
                <Ionicons name={item.icon} size={18} color={Burgundy.goldLight} />
              </View>
              <View style={styles.copy}>
                <Text style={styles.rowTitle}>{item.title}</Text>
                <Text style={styles.rowSub}>{item.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Burgundy.creamMuted} />
            </Pressable>
          ))}
        </View>

      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 116,
  },
  orgCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    marginBottom: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...WebGlassStyle.elevated(Radii.lg),
  },
  pressed: { opacity: 0.9 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Burgundy.chilliRed,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Burgundy.gold,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  orgCopy: { flex: 1, gap: 2 },
  orgName: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  orgMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  menu: {
    position: 'relative',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    overflow: 'hidden',
    ...WebGlassStyle.card(Radii.lg),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
  },
  rowLast: { borderBottomWidth: 0 },
  pressedRow: { backgroundColor: Burgundy.glassDark },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  rowSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
});
