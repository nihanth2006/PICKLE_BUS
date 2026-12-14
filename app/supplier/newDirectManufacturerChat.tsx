import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { newBusinessChatService, BusinessConversation, BusinessChatMessage } from '@/services/newBusinessChatService';
import { getBusinessInitials } from '@/services/newBusinessChatIdentity';
import { useAppStore } from '@/store/useAppStore';

export default function NewDirectManufacturerChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    conversationId?: string;
    requestId?: string;
    supplierId?: string;
    manufacturerId?: string;
    listingId?: string;
    requirementId?: string;
    ingredientName?: string;
    requestedQty?: string;
    purchaseDate?: string;
    deliveryDate?: string;
    godownName?: string;
    supplierCity?: string;
    supplierState?: string;
  }>();

  const paramConversationId = typeof params.conversationId === 'string' ? params.conversationId : '';
  const requestId = (typeof params.requestId === 'string' && params.requestId) || 'req-demo-1';
  const paramSupplierId = typeof params.supplierId === 'string' ? params.supplierId : undefined;
  const paramManufacturerId = typeof params.manufacturerId === 'string' ? params.manufacturerId : undefined;
  const listingId = typeof params.listingId === 'string' ? params.listingId : '';
  const requirementId = typeof params.requirementId === 'string' ? params.requirementId : '';
  const paramIngredientName = typeof params.ingredientName === 'string' ? params.ingredientName : '';
  const paramRequestedQty = params.requestedQty ? Number(params.requestedQty) : undefined;
  const paramPurchaseDate = typeof params.purchaseDate === 'string' ? params.purchaseDate : '';
  const paramDeliveryDate = typeof params.deliveryDate === 'string' ? params.deliveryDate : '';
  const paramGodownName = typeof params.godownName === 'string' ? params.godownName : '';
  const paramSupplierCity = typeof params.supplierCity === 'string' ? params.supplierCity : '';
  const paramSupplierState = typeof params.supplierState === 'string' ? params.supplierState : '';

  const showToast = useAppStore((s) => s.showToast);
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);
  const supplierProfile = useAppStore((s) => s.supplierProfile);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const activeSupplierId =
    paramSupplierId ||
    (role === 'supplier' && customerUser?.id ? customerUser.id : 'supplier-user-1');
  const activeSupplierName =
    role === 'supplier'
      ? supplierProfile?.orgName || customerUser?.fullName || 'GreenHarvest FPO'
      : 'GreenHarvest FPO';

  const [conversation, setConversation] = useState<BusinessConversation | null>(null);
  const [messages, setMessages] = useState<BusinessChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const conversationIdRef = useRef<string | null>(paramConversationId || null);

  const loadData = async () => {
    setAccessError(null);
    if (paramConversationId) {
      const strictRes = await newBusinessChatService.getMessagesStrict(paramConversationId);
      if (!strictRes.ok) {
        setAccessError(strictRes.error || 'Private thread access restricted.');
        setLoading(false);
        return;
      }
      conversationIdRef.current = paramConversationId;
      if (strictRes.conversation) setConversation(strictRes.conversation);
      setMessages(strictRes.messages);
      setLoading(false);
      return;
    }

    const activeManufacturerContext = {
      userId: manufacturerProfile?.id || customerUser?.id,
      companyName: manufacturerProfile?.companyName,
      fullName:
        manufacturerProfile?.contactPersonName ||
        manufacturerProfile?.fullName ||
        customerUser?.fullName,
    };

    const res = await newBusinessChatService.getOrCreateConversation(
      requestId,
      activeSupplierId,
      paramManufacturerId || 'demo-manufacturer',
      activeSupplierName,
      activeManufacturerContext,
      listingId || requirementId || paramManufacturerId
        ? {
            ingredientListingId: listingId || undefined,
            requirementId: requirementId || undefined,
            requestId: requirementId || requestId,
            supplierUserId: activeSupplierId,
            manufacturerUserId: paramManufacturerId || undefined,
            ingredientName: paramIngredientName || undefined,
            requiredQuantity: paramRequestedQty,
            desiredPurchaseDate: paramPurchaseDate || undefined,
            desiredDeliveryDate: paramDeliveryDate || undefined,
            godownName: paramGodownName || undefined,
            supplierCity: paramSupplierCity || undefined,
            supplierState: paramSupplierState || undefined,
          }
        : undefined
    );
    if (res.ok && res.conversation) {
      conversationIdRef.current = res.conversation.id;
      setConversation(res.conversation);
      const strictRes = await newBusinessChatService.getMessagesStrict(res.conversation.id);
      if (!strictRes.ok) {
        setAccessError(strictRes.error || 'Private thread access restricted.');
      } else {
        setMessages(strictRes.messages);
      }
    } else {
      setAccessError(res.error || 'Failed to open manufacturer chat');
      showToast(res.error || 'Failed to open manufacturer chat');
    }
    setLoading(false);
  };

  useEffect(() => {
    conversationIdRef.current = paramConversationId || null;
    loadData();
    const interval = setInterval(async () => {
      if (conversationIdRef.current) {
        const strictRes = await newBusinessChatService.getMessagesStrict(conversationIdRef.current);
        if (strictRes.ok) {
          setMessages(strictRes.messages);
          if (strictRes.conversation) setConversation(strictRes.conversation);
        }
      } else {
        loadData();
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [
    paramConversationId,
    requestId,
    activeSupplierId,
    paramManufacturerId,
    listingId,
    requirementId,
    manufacturerProfile?.companyName,
    customerUser?.id,
  ]);

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || !conversation) return;

    try {
      await newBusinessChatService.sendMessage(
        conversation.id,
        activeSupplierId,
        'supplier',
        trimmed
      );
      setInputText('');
      const strictRes = await newBusinessChatService.getMessagesStrict(conversation.id);
      if (strictRes.ok) setMessages(strictRes.messages);
    } catch (err: any) {
      showToast(err?.message || 'Unable to send message.');
    }
  };

  const initials = getBusinessInitials(
    conversation?.manufacturerName,
    loading ? '..' : 'MF'
  );

  return (
    <BurgundyCanvas style={styles.flex}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={[styles.headerWrap, { paddingTop: Math.max(insets.top, 10) + 4 }]}>
          <FrostedBackdrop variant="capsule" intensity={34} />
          <View style={styles.header}>
            <Pressable
              onPress={() => router.back()}
              style={styles.iconBtn}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={24} color={Burgundy.cream} />
            </Pressable>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={styles.headerCopy}>
              <Text style={styles.partyName}>
                {conversation?.manufacturerName ?? (loading ? 'Loading Manufacturer...' : 'Manufacturer')}
              </Text>
              <Text style={styles.partySub}>Direct 1-to-1 business negotiation session</Text>
            </View>
          </View>
        </View>

        {/* Request Context Card */}
        {conversation && (
          <View style={styles.centerColumn}>
            <View style={styles.linkedCard}>
              <FrostedBackdrop variant="elevated" intensity={24} />
              <View style={styles.linkedIcon}>
                <Ionicons name="business-outline" size={18} color={Burgundy.goldLight} />
              </View>
              <View style={styles.linkedCopy}>
                <Text style={styles.linkedKicker}>DISCUSSING REQUIREMENT</Text>
                <Text style={styles.linkedTitle}>
                  {conversation.ingredientName} · {conversation.requiredQuantity.toLocaleString('en-IN')} {conversation.unit}
                </Text>
                <Text style={styles.linkedStatus}>
                  {conversation.godownName
                    ? `${conversation.godownName} (${[conversation.supplierCity, conversation.supplierState].filter(Boolean).join(', ')})`
                    : `Delivery: ${conversation.deliveryLocation} · ID: ${conversation.requestId}`}
                </Text>
                {(conversation.desiredPurchaseDate || conversation.desiredDeliveryDate) && (
                  <Text style={styles.linkedDates}>
                    Purchase: {conversation.desiredPurchaseDate || 'Flexible'} · Delivery: {conversation.desiredDeliveryDate || 'TBD'}
                  </Text>
                )}
              </View>
            </View>
          </View>
        )}

        {/* Message Thread */}
        <ScrollView contentContainerStyle={styles.thread}>
          <Text style={styles.dayLabel}>SECURE NEGOTIATION THREAD</Text>
          <View style={styles.safetyCard}>
            <FrostedBackdrop variant="dark" intensity={20} />
            <Ionicons name="shield-checkmark-outline" size={16} color={Burgundy.goldLight} />
            <Text style={styles.safetyText}>
              You are directly communicating with {conversation?.manufacturerName ?? 'this manufacturer'}. Only participating accounts can access this thread.
            </Text>
          </View>

          {accessError ? (
            <View style={styles.accessDeniedBox}>
              <Ionicons name="lock-closed-outline" size={20} color={Burgundy.redText} />
              <Text style={styles.accessDeniedText}>{accessError}</Text>
            </View>
          ) : loading ? (
            <Text style={styles.loadingText}>Loading conversation...</Text>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderRole === 'supplier';
              return (
                <View
                  key={msg.id}
                  style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleThem]}
                >
                  <FrostedBackdrop variant={isMe ? 'elevated' : 'default'} intensity={20} />
                  <Text style={styles.bubbleText}>{msg.text}</Text>
                  <Text style={styles.bubbleMeta}>
                    {msg.timestamp} {isMe ? '· Sent ✓' : '· Received'}
                  </Text>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* Composer */}
        <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <FrostedBackdrop variant="capsule" intensity={36} />
          <View style={styles.composer}>
            <TextInput
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSend}
              editable={!accessError && !!conversation}
              placeholder={`Message ${conversation?.manufacturerName ?? 'manufacturer'}...`}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
            <Pressable
              onPress={handleSend}
              disabled={!!accessError || !conversation}
              style={styles.sendBtn}
              accessibilityRole="button"
              accessibilityLabel="Send message"
            >
              <Ionicons name="send" size={18} color={Burgundy.cream} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: 'transparent' },
  centerColumn: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  headerWrap: {
    backgroundColor: Burgundy.glassCapsule,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorderBright,
    paddingHorizontal: 12,
    paddingBottom: 10,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.capsule(26),
  },
  header: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 15, color: Burgundy.cream },
  headerCopy: { flex: 1 },
  partyName: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  partySub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
  linkedCard: {
    margin: 12,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassElevated,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  linkedIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Burgundy.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedCopy: { flex: 1, gap: 2 },
  linkedKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted },
  linkedTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  linkedStatus: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.goldLight },
  linkedDates: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
  thread: {
    paddingHorizontal: 14,
    paddingBottom: 20,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  dayLabel: {
    alignSelf: 'center',
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.8,
    color: Burgundy.creamMuted,
    marginVertical: 8,
  },
  safetyCard: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    borderRadius: 10,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.input(16),
  },
  safetyText: { flex: 1, fontFamily: Fonts.sans, fontSize: 11, lineHeight: 16, color: Burgundy.creamSoft },
  accessDeniedBox: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    padding: 14,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.redText,
    backgroundColor: 'rgba(140, 20, 20, 0.42)',
  },
  accessDeniedText: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamMuted, textAlign: 'center', padding: 20 },
  bubble: {
    maxWidth: '82%',
    padding: 11,
    borderRadius: 14,
    marginBottom: 9,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  bubbleThem: {
    alignSelf: 'flex-start',
    backgroundColor: Burgundy.glass,
    borderColor: Burgundy.glassBorderBright,
    borderTopLeftRadius: 4,
  },
  bubbleMe: {
    alignSelf: 'flex-end',
    backgroundColor: Burgundy.glassElevated,
    borderColor: Burgundy.glassBorderStrong,
    borderTopRightRadius: 4,
  },
  bubbleText: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Burgundy.cream },
  bubbleMeta: {
    fontFamily: Fonts.sans,
    fontSize: 9,
    color: Burgundy.creamMuted,
    textAlign: 'right',
    marginTop: 4,
  },
  composerWrap: {
    paddingHorizontal: 12,
    paddingTop: 10,
    backgroundColor: Burgundy.glassCapsule,
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorderBright,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.capsule(28),
  },
  composer: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 21,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 14,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
