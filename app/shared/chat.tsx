import React, { useState } from 'react';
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
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { useAppStore } from '@/store/useAppStore';

export default function BusinessChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const role = useAppStore((s) => s.role);
  const conversations = useAppStore((s) => s.conversations);
  const activeConversationId = useAppStore((s) => s.activeConversationId);
  const chatMessages = useAppStore((s) => s.chatMessages);
  const sendChatMessage = useAppStore((s) => s.sendChatMessage);
  const showToast = useAppStore((s) => s.showToast);

  const [text, setText] = useState('');
  const [offline, setOffline] = useState(false);
  const [failedText, setFailedText] = useState<string | null>(null);

  const isMaker = role === 'manufacturer';
  const activeConv =
    conversations.find((c) => c.id === activeConversationId) ?? conversations[0];
  const thread = chatMessages.filter(
    (m) => m.conversationId === activeConv?.id || m.conversationId === 'conv-1'
  );

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (offline) {
      setFailedText(trimmed);
      return;
    }
    sendChatMessage(activeConv?.id ?? 'conv-1', trimmed);
    setText('');
    setFailedText(null);
  };

  const handleRetry = () => {
    if (!failedText) return;
    setOffline(false);
    sendChatMessage(activeConv?.id ?? 'conv-1', failedText);
    setText('');
    setFailedText(null);
    showToast('Message sent');
  };

  return (
    <BurgundyCanvas style={styles.flex}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.headerWrap, { paddingTop: Math.max(insets.top, 10) + 4 }]}>
          <FrostedBackdrop variant="capsule" intensity={34} />
          <View style={styles.header}>
            <Pressable onPress={() => router.back()} style={styles.iconBtn}>
              <Ionicons name="chevron-back" size={24} color={Burgundy.cream} />
            </Pressable>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {activeConv?.initials ?? (isMaker ? 'GH' : 'SL')}
              </Text>
            </View>
            <View style={styles.headerCopy}>
              <Text style={styles.partyName}>
                {activeConv?.partyName ?? (isMaker ? 'GreenHarvest FPO' : 'Sri Lakshmi Foods')}
              </Text>
              <Text style={styles.partySub}>
                {offline ? 'Offline mode (simulated)' : 'Active business conversation · Demo data'}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setOffline(!offline);
                showToast(offline ? 'Back online' : 'Simulated offline mode enabled');
              }}
              style={styles.iconBtn}
            >
              <Ionicons
                name={offline ? 'cloud-offline-outline' : 'ellipsis-vertical'}
                size={20}
                color={offline ? Burgundy.redText : Burgundy.cream}
              />
            </Pressable>
          </View>
        </View>

        <View style={styles.centerColumn}>
          <Pressable
            onPress={() =>
              router.push(
                isMaker ? '/manufacturer/purchase-orders' : '/supplier/order/PO-2026-0084'
              )
            }
            style={styles.linkedCard}
          >
            <FrostedBackdrop variant="elevated" intensity={24} />
            <View style={styles.linkedIcon}>
              <Ionicons name="receipt-outline" size={18} color={Burgundy.goldLight} />
            </View>
            <View style={styles.linkedCopy}>
              <Text style={styles.linkedKicker}>LINKED PURCHASE ORDER</Text>
              <Text style={styles.linkedTitle}>
                {activeConv?.linkedRecordId ?? 'PO-2026-0084'} · Raw Mango · 1,200 kg
              </Text>
              <Text style={styles.linkedStatus}>
                {isMaker ? 'Awaiting goods receipt' : 'Awaiting confirmation'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
          </Pressable>

          {offline && (
            <View style={styles.offlineBanner}>
              <Ionicons name="warning-outline" size={18} color={Burgundy.goldLight} />
              <View style={styles.offlineCopy}>
                <Text style={styles.offlineTitle}>You’re offline</Text>
                <Text style={styles.offlineSub}>
                  Messages remain unsent until the connection returns.
                </Text>
              </View>
            </View>
          )}
        </View>

        <ScrollView contentContainerStyle={styles.thread}>
          <Text style={styles.dayLabel}>TODAY · DEMONSTRATION DATA</Text>
          <View style={styles.safetyCard}>
            <FrostedBackdrop variant="dark" intensity={20} />
            <Ionicons name="shield-checkmark-outline" size={16} color={Burgundy.goldLight} />
            <Text style={styles.safetyText}>
              Messages support discussion only. Prices, orders, payments and delivery statuses change only in their official business records.
            </Text>
          </View>

          {thread.map((msg) => {
            if (msg.attachmentType === 'photo' && msg.attachmentImage) {
              return (
                <Pressable
                  key={msg.id}
                  onPress={() => router.push('/shared/chat-attachment')}
                  style={styles.photoAttachment}
                >
                  <FrostedBackdrop variant="elevated" intensity={24} />
                  <Image
                    source={{ uri: msg.attachmentImage }}
                    style={styles.attachImg}
                    contentFit="cover"
                  />
                  <View style={styles.attachCopy}>
                    <Text style={styles.attachTitle}>{msg.attachmentTitle}</Text>
                    <Text style={styles.attachSub}>{msg.attachmentSubtitle}</Text>
                    <Text style={styles.attachMeta}>✓ Shared in this conversation</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
                </Pressable>
              );
            }

            if (msg.attachmentType === 'document') {
              return (
                <View key={msg.id} style={[styles.bubble, styles.bubbleMe]}>
                  <FrostedBackdrop variant="elevated" intensity={22} />
                  <View style={styles.docRow}>
                    <Ionicons name="document-text-outline" size={16} color={Burgundy.goldLight} />
                    <Text style={styles.docText}>{msg.attachmentTitle}</Text>
                  </View>
                  <Text style={styles.bubbleMeta}>
                    {msg.time} · {msg.state ?? 'Delivered'} ✓
                  </Text>
                </View>
              );
            }

            const isMe = msg.from === 'me';
            return (
              <View
                key={msg.id}
                style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleThem]}
              >
                <FrostedBackdrop variant={isMe ? 'elevated' : 'default'} intensity={20} />
                <Text style={styles.bubbleText}>{msg.text}</Text>
                <Text style={styles.bubbleMeta}>
                  {msg.time}
                  {msg.state ? ` · ${msg.state}${msg.state === 'Read' ? ' ✓✓' : ''}` : ''}
                </Text>
              </View>
            );
          })}

          {failedText && (
            <View style={styles.failedRow}>
              <View style={styles.failedBubble}>
                <Text style={styles.bubbleText}>{failedText}</Text>
                <Text style={styles.failedMeta}>Not sent · Connection unavailable</Text>
              </View>
              <Pressable onPress={handleRetry}>
                <Text style={styles.retryText}>Retry</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>

        <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <FrostedBackdrop variant="capsule" intensity={36} />
          <View style={styles.composer}>
            <Pressable
              onPress={() => router.push('/shared/chat-attachment')}
              style={styles.clipBtn}
            >
              <Ionicons name="attach" size={20} color={Burgundy.goldLight} />
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={handleSend}
              placeholder={offline ? 'Message will send when online' : 'Write a business message'}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
            <Pressable onPress={handleSend} style={styles.sendBtn}>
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
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Burgundy.goldSoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginHorizontal: 12,
    borderRadius: Radii.sm,
    marginBottom: 4,
  },
  offlineCopy: { flex: 1 },
  offlineTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  offlineSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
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
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  docText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  photoAttachment: {
    alignSelf: 'flex-end',
    width: '82%',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: 14,
    borderTopRightRadius: 4,
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 9,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  attachImg: { width: 54, height: 54, borderRadius: 8 },
  attachCopy: { flex: 1, gap: 2 },
  attachTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  attachSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
  attachMeta: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  failedRow: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '82%',
  },
  failedBubble: {
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.45)',
    borderRadius: 12,
    padding: 10,
  },
  failedMeta: { fontFamily: Fonts.sans, fontSize: 9, color: Burgundy.redText, marginTop: 3 },
  retryText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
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
  clipBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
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
