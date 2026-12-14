import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { newBusinessChatService, BusinessConversation } from '@/services/newBusinessChatService';
import { getBusinessInitials } from '@/services/newBusinessChatIdentity';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerBusinessChatInboxTab() {
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const [conversations, setConversations] = useState<BusinessConversation[]>([]);
  const [loading, setLoading] = useState(true);

  const activeMfgUserId = customerUser?.id || 'demo-manufacturer';

  const loadData = async () => {
    const list = await newBusinessChatService.getManufacturerConversations(activeMfgUserId, {
      userId: manufacturerProfile?.id || customerUser?.id,
      companyName: manufacturerProfile?.companyName,
      fullName:
        manufacturerProfile?.contactPersonName ||
        manufacturerProfile?.fullName ||
        customerUser?.fullName,
    });
    setConversations(list);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000);
    return () => clearInterval(interval);
  }, [activeMfgUserId, manufacturerProfile?.companyName]);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Manufacturer Business Chat" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>VENDOR NEGOTIATION INBOX</Text>
          <Text style={styles.heroTitle}>Supplier & FPO Conversations</Text>
          <Text style={styles.heroSub}>
            Select any active vendor conversation below to open the secure full-screen negotiation thread.
          </Text>
        </View>

        <SectionTitle title={`Active Conversations (${conversations.length})`} />

        {loading ? (
          <View style={styles.centerBox}>
            <Text style={styles.loadingText}>Loading conversations...</Text>
          </View>
        ) : conversations.length === 0 ? (
          <View style={[styles.emptyCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Ionicons name="chatbubbles-outline" size={38} color={Burgundy.goldLight} />
            <Text style={styles.emptyTitle}>No Conversations Yet</Text>
            <Text style={styles.emptySub}>
              When suppliers respond to your open procurement requests, your conversations will appear here.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {conversations.map((c) => {
              const initials = getBusinessInitials(c.supplierName, 'SP');
              return (
                <Pressable
                  key={c.id}
                  onPress={() =>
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
                      },
                    })
                  }
                  style={({ pressed }) => [styles.convCard, WebGlassStyle.card(20), pressed && styles.pressed]}
                >
                  <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                  <View style={styles.rowBetween}>
                    <View style={styles.headGroup}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initials}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.supplierName}>{c.supplierName}</Text>
                        <Text style={styles.ingredientSub}>
                          {c.ingredientName} · {c.requiredQuantity} {c.unit}
                        </Text>
                      </View>
                    </View>
                    <StatusBadge label="ACTIVE" tone="green" />
                  </View>

                  <View style={styles.msgPreviewBox}>
                    <Text style={styles.lastMsg} numberOfLines={1}>
                      {c.lastMessage || 'Start negotiation...'}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17, marginTop: 2 },
  centerBox: { padding: 32, alignItems: 'center' },
  loadingText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  emptyCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 4 },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, textAlign: 'center' },
  list: { gap: 12 },
  convCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  pressed: { opacity: 0.9 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  headGroup: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 15, color: Burgundy.cream },
  supplierName: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  ingredientSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  msgPreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  lastMsg: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
});
