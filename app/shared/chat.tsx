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
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 10) + 4 }]}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color={Colors.ink} />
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
            color={offline ? Colors.chiliRed : Colors.ink}
          />
        </Pressable>
      </View>

      <Pressable
        onPress={() =>
          router.push(
            isMaker ? '/manufacturer/purchase-orders' : '/supplier/order/PO-2026-0084'
          )
        }
        style={styles.linkedCard}
      >
        <View style={styles.linkedIcon}>
          <Ionicons name="receipt-outline" size={18} color={Colors.primaryGreen} />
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
        <Ionicons name="chevron-forward" size={16} color={Colors.primaryGreen} />
      </Pressable>

      {offline && (
        <View style={styles.offlineBanner}>
          <Ionicons name="warning-outline" size={18} color={Colors.turmericText} />
          <View style={styles.offlineCopy}>
            <Text style={styles.offlineTitle}>You’re offline</Text>
            <Text style={styles.offlineSub}>
              Messages remain unsent until the connection returns.
            </Text>
          </View>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.thread}>
        <Text style={styles.dayLabel}>TODAY · DEMONSTRATION DATA</Text>
        <View style={styles.safetyCard}>
          <Ionicons name="shield-checkmark-outline" size={16} color={Colors.primaryGreen} />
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
                <Ionicons name="chevron-forward" size={16} color={Colors.primaryGreen} />
              </Pressable>
            );
          }

          if (msg.attachmentType === 'document') {
            return (
              <View key={msg.id} style={[styles.bubble, styles.bubbleMe]}>
                <View style={styles.docRow}>
                  <Ionicons name="document-text-outline" size={16} color={Colors.primaryGreen} />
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

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Pressable
          onPress={() => router.push('/shared/chat-attachment')}
          style={styles.clipBtn}
        >
          <Ionicons name="attach" size={20} color={Colors.primaryGreen} />
        </Pressable>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={handleSend}
          placeholder={offline ? 'Message will send when online' : 'Write a business message'}
          placeholderTextColor={Colors.muted}
          style={styles.input}
        />
        <Pressable onPress={handleSend} style={styles.sendBtn}>
          <Ionicons name="send" size={18} color={Colors.white} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F1E9' },
  header: {
    backgroundColor: Colors.cream,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
    paddingHorizontal: 12,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 15, color: Colors.white },
  headerCopy: { flex: 1 },
  partyName: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  partySub: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.muted },
  linkedCard: {
    margin: 12,
    borderWidth: 1,
    borderColor: '#C4D0C6',
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  linkedIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedCopy: { flex: 1, gap: 2 },
  linkedKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.muted },
  linkedTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.ink },
  linkedStatus: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.turmericText },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.turmericSoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  offlineCopy: { flex: 1 },
  offlineTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.turmericText },
  offlineSub: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.turmericText },
  thread: { paddingHorizontal: 14, paddingBottom: 20 },
  dayLabel: {
    alignSelf: 'center',
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.8,
    color: Colors.muted,
    marginVertical: 8,
  },
  safetyCard: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#E8ECE7',
    padding: 10,
    borderRadius: 10,
    marginBottom: 14,
  },
  safetyText: { flex: 1, fontFamily: Fonts.sans, fontSize: 11, lineHeight: 16, color: Colors.primaryGreen },
  bubble: {
    maxWidth: '82%',
    padding: 11,
    borderRadius: 14,
    marginBottom: 9,
  },
  bubbleThem: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.white,
    borderTopLeftRadius: 4,
  },
  bubbleMe: {
    alignSelf: 'flex-end',
    backgroundColor: '#DCEADD',
    borderTopRightRadius: 4,
  },
  bubbleText: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, color: Colors.ink },
  bubbleMeta: {
    fontFamily: Fonts.sans,
    fontSize: 9,
    color: Colors.muted,
    textAlign: 'right',
    marginTop: 4,
  },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  docText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  photoAttachment: {
    alignSelf: 'flex-end',
    width: '82%',
    backgroundColor: '#DCEADD',
    borderRadius: 14,
    borderTopRightRadius: 4,
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 9,
  },
  attachImg: { width: 54, height: 54, borderRadius: 8 },
  attachCopy: { flex: 1, gap: 2 },
  attachTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  attachSub: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.muted },
  attachMeta: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.primaryGreen },
  failedRow: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '82%',
  },
  failedBubble: {
    backgroundColor: Colors.chiliRedSoft,
    borderWidth: 1,
    borderColor: '#E8B0A9',
    borderRadius: 12,
    padding: 10,
  },
  failedMeta: { fontFamily: Fonts.sans, fontSize: 9, color: Colors.chiliRed, marginTop: 3 },
  retryText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.chiliRed },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
  },
  clipBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F0EEE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: 21,
    backgroundColor: '#FAF9F5',
    paddingHorizontal: 14,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
