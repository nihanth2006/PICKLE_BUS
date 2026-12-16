import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts, Radii } from '@/constants/theme';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import {
  BusinessChatMessage,
  BusinessChatQuotation,
  BusinessConversation,
  ChatPaginationCursor,
  ChatParticipantRole,
  newBusinessChatService,
} from '@/services/newBusinessChatService';
import {
  DEFAULT_CHAT_PAGE_SIZE,
  mergeAndDedupeMessages,
} from '@/services/newBusinessChatRules';
import { getBusinessInitials } from '@/services/newBusinessChatIdentity';
import {
  pickChatAttachment,
  PickedChatFile,
  revokePickedPreviewUrl,
} from '@/services/newChatFilePicker';
import { useAppStore } from '@/store/useAppStore';
import {
  NewChatImageBubble,
  NewChatPdfCard,
  NewStagedAttachmentBar,
} from './newChatAttachmentCard';
import {
  NewChatQuotationCard,
  NewQuotationRequestModal,
  NewQuotationResponseModal,
} from './newChatQuotationCards';
import { NewSupplierPaymentRequestModal } from './newSupplierPaymentRequestModal';
import { NewManufacturerPaymentCard } from './newManufacturerPaymentCard';
import {
  formatInrAmount,
  normalizeSupplierPaymentStatus,
  type SupplierPaymentRequestRecord,
} from '@/services/newSupplierPaymentRules';
import { newSupplierPaymentService } from '@/services/newSupplierPaymentService';

export interface BusinessChatWorkspaceProps {
  role: ChatParticipantRole;
  conversationId?: string;
  requestId?: string;
  supplierId?: string;
  manufacturerId?: string;
  listingId?: string;
  requirementId?: string;
  ingredientName?: string;
  requestedQty?: number;
  purchaseDate?: string;
  deliveryDate?: string;
  godownName?: string;
  supplierCity?: string;
  supplierState?: string;
  isDirectChat?: boolean;
}

export function NewBusinessChatWorkspace(props: BusinessChatWorkspaceProps) {
  const {
    role,
    conversationId: paramConversationId = '',
    requestId = '',
    supplierId = '',
    manufacturerId = '',
    listingId = '',
    requirementId = '',
    ingredientName = '',
    requestedQty,
    purchaseDate = '',
    deliveryDate = '',
    godownName = '',
    supplierCity = '',
    supplierState = '',
    isDirectChat = false,
  } = props;

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const showToast = useAppStore((s) => s.showToast);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const supplierProfile = useAppStore((s) => s.supplierProfile);

  const currentUserId =
    customerUser?.id ||
    (role === 'manufacturer' ? manufacturerProfile?.id : supplierProfile?.id) ||
    '';

  const [conversation, setConversation] = useState<BusinessConversation | null>(null);
  const [messages, setMessages] = useState<BusinessChatMessage[]>([]);
  const [quotationsMap, setQuotationsMap] = useState<Record<string, BusinessChatQuotation>>({});
  const [paymentRequestsMap, setPaymentRequestsMap] = useState<
    Record<string, SupplierPaymentRequestRecord>
  >({});
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<ChatPaginationCursor | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  const [inputText, setInputText] = useState('');
  const [stagedFile, setStagedFile] = useState<PickedChatFile | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [sendingText, setSendingText] = useState(false);

  // Modals & confirmation dialogs
  const [quoteRequestModalOpen, setQuoteRequestModalOpen] = useState(false);
  const [quoteRespondTarget, setQuoteRespondTarget] = useState<BusinessChatQuotation | null>(null);
  const [acceptConfirmQuote, setAcceptConfirmQuote] = useState<BusinessChatQuotation | null>(null);
  const [rejectConfirmQuote, setRejectConfirmQuote] = useState<BusinessChatQuotation | null>(null);
  const [paymentRequestModalOpen, setPaymentRequestModalOpen] = useState(false);
  const [paymentPreselectOrderId, setPaymentPreselectOrderId] = useState<string | null>(null);
  const [cancelPaymentTarget, setCancelPaymentTarget] =
    useState<SupplierPaymentRequestRecord | null>(null);
  const [paymentBusyId, setPaymentBusyId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const conversationIdRef = useRef<string>(paramConversationId);
  const viewedMarkedRef = useRef<Set<string>>(new Set());
  const initialScrolledRef = useRef(false);

  const upsertQuotationsList = useCallback((list: BusinessChatQuotation[]) => {
    if (!list || list.length === 0) return;
    setQuotationsMap((prev) => {
      const next = { ...prev };
      for (const q of list) {
        next[q.id] = q;
      }
      return next;
    });
  }, []);

  const upsertPaymentRequestsList = useCallback((list?: SupplierPaymentRequestRecord[]) => {
    if (!list || list.length === 0) return;
    setPaymentRequestsMap((prev) => {
      const next = { ...prev };
      for (const p of list) {
        next[p.id] = p;
      }
      return next;
    });
  }, []);

  const fetchLatestPage = useCallback(
    async (convId: string, scrollToEndAfter: boolean = false) => {
      const pageRes = await newBusinessChatService.getMessagesPage(
        convId,
        null,
        DEFAULT_CHAT_PAGE_SIZE
      );
      if (!pageRes.ok) {
        setAccessError(pageRes.error || 'Private thread access restricted.');
        setLoading(false);
        return false;
      }

      setAccessError(null);
      if (pageRes.conversation) {
        setConversation(pageRes.conversation);
      }
      upsertQuotationsList(pageRes.quotations);
      upsertPaymentRequestsList(pageRes.paymentRequests);
      setMessages((prev) => mergeAndDedupeMessages(prev, pageRes.messages));
      setHasMore(pageRes.hasMore);
      setNextCursor(pageRes.nextCursor);
      setLoading(false);

      if (scrollToEndAfter && !initialScrolledRef.current) {
        initialScrolledRef.current = true;
        setTimeout(() => {
          scrollRef.current?.scrollToEnd({ animated: false });
        }, 80);
      }

      // Auto-mark newly received Sent quotations as Viewed for Supplier
      if (role === 'supplier') {
        for (const q of pageRes.quotations) {
          if (q.status === 'Sent' && !viewedMarkedRef.current.has(q.id)) {
            viewedMarkedRef.current.add(q.id);
            newBusinessChatService
              .updateQuotationStatus(q.id, { status: 'Viewed' })
              .then((upd) => {
                if (upd.ok && upd.quotation) {
                  upsertQuotationsList([upd.quotation]);
                }
              })
              .catch(() => {});
          }
        }
      }
      return true;
    },
    [role, upsertQuotationsList, upsertPaymentRequestsList]
  );

  const initializeConversation = useCallback(async () => {
    setLoading(true);
    setAccessError(null);
    initialScrolledRef.current = false;

    if (paramConversationId) {
      conversationIdRef.current = paramConversationId;
      await fetchLatestPage(paramConversationId, true);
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
      isDirectChat ? 'DIRECT' : requestId || 'DIRECT',
      supplierId,
      manufacturerId || (role === 'manufacturer' ? currentUserId : ''),
      undefined,
      activeManufacturerContext,
      {
        isDirectChat,
        ingredientListingId: listingId || undefined,
        requirementId: requirementId || undefined,
        requestId: isDirectChat ? 'DIRECT' : requirementId || requestId || undefined,
        supplierUserId: supplierId || (role === 'supplier' ? currentUserId : undefined),
        manufacturerUserId:
          manufacturerId || (role === 'manufacturer' ? currentUserId : undefined),
        ingredientName: ingredientName || undefined,
        requiredQuantity: requestedQty,
        desiredPurchaseDate: purchaseDate || undefined,
        desiredDeliveryDate: deliveryDate || undefined,
        godownName: godownName || undefined,
        supplierCity: supplierCity || undefined,
        supplierState: supplierState || undefined,
      }
    );

    if (res.ok && res.conversation) {
      conversationIdRef.current = res.conversation.id;
      setConversation(res.conversation);
      await fetchLatestPage(res.conversation.id, true);
    } else {
      setAccessError(res.error || 'Unable to open private business conversation.');
      setLoading(false);
    }
  }, [
    paramConversationId,
    fetchLatestPage,
    manufacturerProfile?.id,
    manufacturerProfile?.companyName,
    manufacturerProfile?.contactPersonName,
    manufacturerProfile?.fullName,
    customerUser?.id,
    customerUser?.fullName,
    isDirectChat,
    requestId,
    supplierId,
    manufacturerId,
    role,
    currentUserId,
    listingId,
    requirementId,
    ingredientName,
    requestedQty,
    purchaseDate,
    deliveryDate,
    godownName,
    supplierCity,
    supplierState,
  ]);

  useEffect(() => {
    initializeConversation();
  }, [initializeConversation]);

  // Realtime subscription strictly scoped to the active conversation + resilient fallback sync
  const activeConvId = conversation?.id || paramConversationId;
  useEffect(() => {
    if (!activeConvId) return;

    const unsubscribe = newBusinessChatService.subscribeToConversation(activeConvId, {
      onMessage: (incoming) => {
        setMessages((prev) => mergeAndDedupeMessages(prev, [incoming]));
        if (incoming.quotationId) {
          newBusinessChatService.getQuotations(activeConvId).then(upsertQuotationsList);
        }
        if (incoming.messageType === 'payment_request') {
          newSupplierPaymentService
            .getConversationPaymentRequests(activeConvId)
            .then((r) => {
              if (r.ok) upsertPaymentRequestsList(r.paymentRequests);
            })
            .catch(() => {});
        }
        setTimeout(() => {
          scrollRef.current?.scrollToEnd({ animated: true });
        }, 60);
      },
      onQuotation: (quote) => {
        upsertQuotationsList([quote]);
      },
      onPaymentRequest: (payReq) => {
        upsertPaymentRequestsList([payReq]);
      },
      onReconnectSync: () => {
        fetchLatestPage(activeConvId, false);
      },
    });

    // Gentle safety sync every 8s in case Realtime publication has not yet been activated in Supabase
    const fallbackTimer = setInterval(() => {
      if (conversationIdRef.current) {
        fetchLatestPage(conversationIdRef.current, false);
      }
    }, 8000);

    return () => {
      unsubscribe();
      clearInterval(fallbackTimer);
    };
  }, [activeConvId, fetchLatestPage, upsertQuotationsList, upsertPaymentRequestsList]);

  // Clean up object preview URL on unmount
  useEffect(() => {
    return () => {
      if (stagedFile?.previewUrl) {
        revokePickedPreviewUrl(stagedFile.previewUrl);
      }
    };
  }, [stagedFile]);

  const handleLoadEarlier = async () => {
    if (!activeConvId || !hasMore || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const olderRes = await newBusinessChatService.getMessagesPage(
        activeConvId,
        nextCursor,
        DEFAULT_CHAT_PAGE_SIZE
      );
      if (olderRes.ok) {
        upsertQuotationsList(olderRes.quotations);
        setMessages((prev) => mergeAndDedupeMessages(olderRes.messages, prev));
        setHasMore(olderRes.hasMore);
        setNextCursor(olderRes.nextCursor);
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (e.nativeEvent.contentOffset.y <= 32 && hasMore && !loadingOlder) {
      handleLoadEarlier();
    }
  };

  const handlePickAttachment = async (kind: 'image' | 'pdf') => {
    if (!conversation || accessError) return;
    const res = await pickChatAttachment(kind);
    if (res.cancelled) return;
    if (!res.ok || !res.file) {
      showToast(res.error || 'Selected file is not supported.');
      return;
    }
    if (stagedFile?.previewUrl) {
      revokePickedPreviewUrl(stagedFile.previewUrl);
    }
    setStagedFile(res.file);
  };

  const handleClearStaged = () => {
    if (stagedFile?.previewUrl) {
      revokePickedPreviewUrl(stagedFile.previewUrl);
    }
    setStagedFile(null);
  };

  const sendTextWithOptimisticUi = async (textToSend: string, existingTempId?: string) => {
    if (!conversation) return;
    const tempId = existingTempId || `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const optimisticMsg: BusinessChatMessage = {
      id: tempId,
      clientTempId: tempId,
      conversationId: conversation.id,
      senderId: currentUserId,
      senderRole: role,
      messageType: 'text',
      text: textToSend,
      content: textToSend,
      deliveryStatus: 'sending',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtIso: nowIso,
    };

    setMessages((prev) => mergeAndDedupeMessages(prev, [optimisticMsg]));
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 40);

    setSendingText(true);
    try {
      const confirmed = await newBusinessChatService.sendMessage(
        conversation.id,
        currentUserId,
        role,
        textToSend,
        { clientTempId: tempId }
      );
      setMessages((prev) =>
        mergeAndDedupeMessages(prev, [{ ...confirmed, clientTempId: tempId }])
      );
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, deliveryStatus: 'failed' } : m))
      );
      showToast(err?.message || 'Unable to send message. Tap retry to try again.');
    } finally {
      setSendingText(false);
    }
  };

  const handleSend = async () => {
    if (!conversation || accessError) return;
    const trimmed = inputText.trim();

    if (stagedFile) {
      const fileToUpload = stagedFile;
      const caption = trimmed;
      const tempId = `temp-att-${Date.now()}`;
      const nowIso = new Date().toISOString();

      const optimisticAttachmentMsg: BusinessChatMessage = {
        id: tempId,
        clientTempId: tempId,
        conversationId: conversation.id,
        senderId: currentUserId,
        senderRole: role,
        messageType: fileToUpload.kind,
        text: caption || fileToUpload.fileName,
        content: caption || fileToUpload.fileName,
        attachmentName: fileToUpload.fileName,
        attachmentMimeType: fileToUpload.mimeType,
        attachmentSize: fileToUpload.size,
        metadata: { localPreviewUrl: fileToUpload.previewUrl },
        deliveryStatus: 'sending',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtIso: nowIso,
      };

      setUploadingAttachment(true);
      setInputText('');
      setMessages((prev) => mergeAndDedupeMessages(prev, [optimisticAttachmentMsg]));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 40);

      try {
        const upRes = await newBusinessChatService.uploadAttachment(
          conversation.id,
          fileToUpload,
          {
            sendAsMessage: true,
            caption,
            clientTempId: tempId,
          }
        );

        if (!upRes.ok || !upRes.message) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          showToast(upRes.error || 'Attachment upload failed.');
          return;
        }

        setMessages((prev) =>
          mergeAndDedupeMessages(prev, [{ ...upRes.message!, clientTempId: tempId }])
        );
        handleClearStaged();
      } finally {
        setUploadingAttachment(false);
      }
      return;
    }

    if (!trimmed) return;
    setInputText('');
    await sendTextWithOptimisticUi(trimmed);
  };

  const handleToggleArchive = async () => {
    if (!conversation || archiving) return;
    const willArchive = conversation.conversationStatus !== 'archived';
    setArchiving(true);
    try {
      const res = await newBusinessChatService.archiveConversation(conversation.id, willArchive);
      if (res.ok && res.conversationStatus) {
        setConversation((prev) =>
          prev ? { ...prev, conversationStatus: res.conversationStatus! } : prev
        );
        showToast(willArchive ? 'Conversation archived.' : 'Conversation restored to active inbox.');
      } else {
        showToast(res.error || 'Unable to update conversation status.');
      }
    } finally {
      setArchiving(false);
    }
  };

  const handleQuotationAction = async (
    quote: BusinessChatQuotation,
    status: 'Accepted' | 'Negotiating' | 'Rejected',
    createPurchaseOrder: boolean = false
  ) => {
    setActionBusy(true);
    try {
      const res = await newBusinessChatService.updateQuotationStatus(quote.id, {
        status,
        createPurchaseOrder,
      });
      if (!res.ok || !res.quotation) {
        showToast(res.error || 'Unable to update quotation status.');
        return;
      }
      upsertQuotationsList([res.quotation]);
      if (res.message) {
        setMessages((prev) => mergeAndDedupeMessages(prev, [res.message!]));
      }
      if (status === 'Accepted') {
        showToast(
          res.createdPurchaseOrderId
            ? `Quotation accepted & Purchase Order ${res.createdPurchaseOrderId} created!`
            : 'Quotation accepted.'
        );
      } else if (status === 'Negotiating') {
        showToast('Marked as Negotiating. Send your counter-offer in chat.');
      } else if (status === 'Rejected') {
        showToast('Quotation rejected.');
      }
    } finally {
      setActionBusy(false);
      setAcceptConfirmQuote(null);
      setRejectConfirmQuote(null);
    }
  };

  const openQuotations = useMemo(
    () =>
      Object.values(quotationsMap)
        .filter((q) => !['Accepted', 'Rejected', 'Expired'].includes(q.status))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [quotationsMap]
  );

  const handleComposerQuoteButton = () => {
    if (!conversation) return;
    if (role === 'manufacturer') {
      setQuoteRequestModalOpen(true);
      return;
    }
    if (openQuotations.length > 0) {
      setQuoteRespondTarget(openQuotations[0]);
    } else {
      showToast('Awaiting a quotation request from the manufacturer, or reply directly in chat.');
    }
  };

  const handleOpenSupplierPaymentModal = (orderId?: string | null) => {
    if (!conversation || role !== 'supplier') return;
    setPaymentPreselectOrderId(orderId || null);
    setPaymentRequestModalOpen(true);
  };

  const handleManufacturerPayNow = async (payReq: SupplierPaymentRequestRecord) => {
    if (role !== 'manufacturer' || paymentBusyId) return;
    setPaymentBusyId(payReq.id);
    try {
      const result = await newSupplierPaymentService.payAndVerifyRequest({
        paymentRequest: payReq,
        prefill: {
          name:
            manufacturerProfile?.companyName ||
            manufacturerProfile?.fullName ||
            customerUser?.fullName ||
            payReq.manufacturerName,
          email: customerUser?.email || undefined,
          contact: customerUser?.mobile || undefined,
        },
      });

      if (result.paymentRequest) {
        upsertPaymentRequestsList([result.paymentRequest]);
      }

      if (result.ok && result.paymentRequest) {
        showToast(
          `Payment Successful! ${formatInrAmount(result.paymentRequest.agreedAmountInr)} verified for Order ${result.paymentRequest.purchaseOrderId}.`
        );
        if (conversation?.id) {
          fetchLatestPage(conversation.id, false);
        }
      } else if (result.cancelled) {
        showToast(result.error || 'Payment cancelled. Order was not charged.');
      } else {
        showToast(result.error || 'Payment verification failed. Order was NOT marked paid.');
      }
    } finally {
      setPaymentBusyId(null);
    }
  };

  const handleConfirmCancelPaymentRequest = async () => {
    if (!cancelPaymentTarget || paymentBusyId) return;
    const target = cancelPaymentTarget;
    setPaymentBusyId(target.id);
    try {
      const res = await newSupplierPaymentService.cancelPaymentRequest(
        target.id,
        'Cancelled by supplier in chat'
      );
      if (res.ok && res.paymentRequest) {
        upsertPaymentRequestsList([res.paymentRequest]);
        showToast(`Payment request for ${target.purchaseOrderId} cancelled.`);
      } else {
        showToast(res.error || 'Unable to cancel payment request.');
      }
    } finally {
      setPaymentBusyId(null);
      setCancelPaymentTarget(null);
    }
  };

  const handleCheckB2bPaymentStatus = async (payReq: SupplierPaymentRequestRecord) => {
    if (paymentBusyId) return;
    setPaymentBusyId(payReq.id);
    try {
      const res = await newSupplierPaymentService.checkPaymentStatus(payReq.id);
      if (res.paymentRequest) {
        upsertPaymentRequestsList([res.paymentRequest]);
      }
      if (res.ok && res.paymentStatus === 'PAID') {
        showToast(
          `Payment verified! ${formatInrAmount(payReq.agreedAmountInr)} marked PAID for Order ${payReq.purchaseOrderId}.`
        );
        if (conversation?.id) {
          fetchLatestPage(conversation.id, false);
        }
      } else {
        showToast(
          res.message ||
            res.error ||
            `Payment status: ${res.paymentStatus || payReq.status}`
        );
      }
    } finally {
      setPaymentBusyId(null);
    }
  };

  const counterpartyName =
    role === 'manufacturer'
      ? conversation?.supplierName || 'Supplier Partner'
      : conversation?.manufacturerName || 'Manufacturer Partner';
  const counterpartyVerified =
    role === 'manufacturer'
      ? Boolean(conversation?.supplierVerified)
      : Boolean(conversation?.manufacturerVerified);
  const counterpartyInitials = getBusinessInitials(
    counterpartyName,
    role === 'manufacturer' ? 'SP' : 'MF'
  );
  const isDirectThread =
    Boolean(conversation?.isDirectChat) || conversation?.requestId === 'DIRECT';

  const acceptSummaryMessage = acceptConfirmQuote
    ? `Accept ${counterpartyName}'s quotation for ${acceptConfirmQuote.materialName} (${(
        acceptConfirmQuote.availableQuantity ?? acceptConfirmQuote.requiredQuantity
      ).toLocaleString('en-IN')} ${acceptConfirmQuote.unit} at ₹${(
        acceptConfirmQuote.quotedPricePerUnit ?? 0
      ).toLocaleString('en-IN')}/${acceptConfirmQuote.unit})?\n\nThis will immediately generate a linked Purchase Order and start the 5-step Live Delivery Tracker.`
    : '';

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Forest Green + Gold Header */}
        <View style={[styles.headerWrap, { paddingTop: Math.max(insets.top, 10) + 4 }]}>
          <View style={styles.header}>
            <Pressable
              onPress={() => router.back()}
              style={styles.headerIconBtn}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
            </Pressable>

            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{counterpartyInitials}</Text>
            </View>

            <View style={styles.headerCopy}>
              <View style={styles.nameRow}>
                <Text style={styles.partyName} numberOfLines={1}>
                  {counterpartyName}
                </Text>
                {counterpartyVerified && (
                  <Ionicons name="checkmark-circle" size={15} color="#F5D56E" />
                )}
              </View>
              <Text style={styles.partySub} numberOfLines={1}>
                {isDirectThread
                  ? 'Direct Business Chat · Private 1-to-1'
                  : `${conversation?.ingredientName || 'Procurement Thread'} · Private 1-to-1`}
              </Text>
            </View>

            {conversation && (
              <Pressable
                onPress={handleToggleArchive}
                disabled={archiving}
                style={styles.headerIconBtn}
                accessibilityRole="button"
                accessibilityLabel={
                  conversation.conversationStatus === 'archived'
                    ? 'Restore conversation'
                    : 'Archive conversation'
                }
              >
                <Ionicons
                  name={
                    conversation.conversationStatus === 'archived'
                      ? 'arrow-undo-outline'
                      : 'archive-outline'
                  }
                  size={20}
                  color="#F5D56E"
                />
              </Pressable>
            )}
          </View>
        </View>

        {/* Linked Requirement Context Strip */}
        {conversation && (
          <View style={styles.contextStripWrap}>
            <View style={styles.contextStrip}>
              <View style={styles.contextIcon}>
                <Ionicons
                  name={isDirectThread ? 'chatbubble-ellipses-outline' : 'cube-outline'}
                  size={17}
                  color="#0E6626"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.contextTitle} numberOfLines={1}>
                  {isDirectThread
                    ? 'General Direct Supplier Thread'
                    : `${conversation.ingredientName}${
                        conversation.requiredQuantity > 0
                          ? ` · ${conversation.requiredQuantity.toLocaleString('en-IN')} ${conversation.unit}`
                          : ''
                      }`}
                </Text>
                <Text style={styles.contextSub} numberOfLines={1}>
                  {conversation.godownName
                    ? `${conversation.godownName}${
                        conversation.supplierCity ? ` (${conversation.supplierCity})` : ''
                      }`
                    : conversation.deliveryLocation || 'Private procurement negotiation'}
                  {conversation.desiredDeliveryDate
                    ? ` · Delivery ${conversation.desiredDeliveryDate}`
                    : ''}
                </Text>
              </View>
              {role === 'manufacturer' ? (
                <Pressable
                  onPress={() => setQuoteRequestModalOpen(true)}
                  style={styles.quickQuoteBtn}
                >
                  <Ionicons name="pricetag-outline" size={13} color="#FFFFFF" />
                  <Text style={styles.quickQuoteBtnText}>Quote</Text>
                </Pressable>
              ) : (
                <View style={styles.supplierQuickActions}>
                  {openQuotations.length > 0 && (
                    <Pressable
                      onPress={() => setQuoteRespondTarget(openQuotations[0])}
                      style={styles.quickQuoteBtn}
                    >
                      <Ionicons name="pricetag-outline" size={13} color="#FFFFFF" />
                      <Text style={styles.quickQuoteBtnText}>Respond</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => handleOpenSupplierPaymentModal(null)}
                    style={styles.requestPaymentBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Request Payment"
                  >
                    <Ionicons name="card-outline" size={13} color="#083A15" />
                    <Text style={styles.requestPaymentBtnText}>Request Payment</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Message List */}
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.thread}
          onScroll={handleScroll}
          scrollEventThrottle={120}
          keyboardShouldPersistTaps="handled"
        >
          {hasMore && (
            <Pressable
              onPress={handleLoadEarlier}
              disabled={loadingOlder}
              style={styles.loadEarlierBtn}
            >
              {loadingOlder ? (
                <ActivityIndicator size="small" color="#0E6626" />
              ) : (
                <Ionicons name="time-outline" size={15} color="#0E6626" />
              )}
              <Text style={styles.loadEarlierText}>
                {loadingOlder ? 'Loading earlier messages...' : 'Load Earlier Messages'}
              </Text>
            </Pressable>
          )}

          <View style={styles.securityNote}>
            <Ionicons name="shield-checkmark-outline" size={14} color="#0E6626" />
            <Text style={styles.securityNoteText}>
              End-to-end participant-locked business thread. Images (≤10 MB), PDFs (≤25 MB), and quotations are stored privately.
            </Text>
          </View>

          {accessError ? (
            <View style={styles.accessDeniedBox}>
              <Ionicons name="lock-closed-outline" size={20} color="#991B1B" />
              <Text style={styles.accessDeniedText}>{accessError}</Text>
            </View>
          ) : loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color="#0E6626" />
              <Text style={styles.loadingText}>Loading private conversation...</Text>
            </View>
          ) : messages.length === 0 ? (
            <View style={styles.emptyThreadCard}>
              <Ionicons name="chatbubbles-outline" size={32} color="#0E6626" />
              <Text style={styles.emptyThreadTitle}>Start Your Business Conversation</Text>
              <Text style={styles.emptyThreadSub}>
                Send a message, share raw material photos or PDF specs, or{' '}
                {role === 'manufacturer'
                  ? 'tap the Quotation icon below to request formal pricing.'
                  : 'reply to incoming manufacturer quotation requests.'}
              </Text>
            </View>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderRole === role;
              const hydratedQuote =
                (msg.quotationId && quotationsMap[msg.quotationId]) || msg.quotation || null;

              const metaPayReqId =
                msg.metadata && typeof msg.metadata === 'object'
                  ? String(msg.metadata.paymentRequestId || '')
                  : '';
              const isPaymentRequestMsg =
                msg.messageType === 'payment_request' ||
                (msg.metadata && msg.metadata.cardType === 'payment_request');

              if (isPaymentRequestMsg) {
                const livePayReq: SupplierPaymentRequestRecord | null =
                  (metaPayReqId && paymentRequestsMap[metaPayReqId]) ||
                  (msg.metadata && msg.metadata.purchaseOrderId
                    ? {
                        id: metaPayReqId || msg.id,
                        conversationId: msg.conversationId,
                        purchaseOrderId: String(msg.metadata.purchaseOrderId),
                        supplierUserId: conversation?.supplierUserId || '',
                        supplierName: String(
                          msg.metadata.supplierName || conversation?.supplierName || 'Verified Supplier'
                        ),
                        manufacturerUserId: conversation?.manufacturerUserId || '',
                        manufacturerName: conversation?.manufacturerName || 'Manufacturer Partner',
                        productName: String(
                          msg.metadata.productName || conversation?.ingredientName || 'Raw Material'
                        ),
                        quantity: Number(msg.metadata.quantity ?? 0),
                        unit: String(msg.metadata.unit || 'kg'),
                        agreedAmountInr: Number(msg.metadata.agreedAmountInr ?? 0),
                        amountPaise: Number(msg.metadata.amountPaise ?? 0),
                        currency: 'INR',
                        description: String(msg.metadata.description || ''),
                        remarks: msg.metadata.remarks ? String(msg.metadata.remarks) : null,
                        razorpayMode: msg.metadata.razorpayMode === 'live' ? 'live' : 'test',
                        razorpayOrderId: String(msg.metadata.razorpayOrderId || ''),
                        razorpayPaymentId: msg.metadata.razorpayPaymentId
                          ? String(msg.metadata.razorpayPaymentId)
                          : null,
                        razorpaySignatureVerified:
                          normalizeSupplierPaymentStatus(msg.metadata.paymentStatus) === 'PAID',
                        razorpayQrImageUrl: msg.metadata.razorpayQrImageUrl
                          ? String(msg.metadata.razorpayQrImageUrl)
                          : null,
                        paymentMethod: msg.metadata.paymentMethod
                          ? String(msg.metadata.paymentMethod)
                          : null,
                        status: normalizeSupplierPaymentStatus(msg.metadata.paymentStatus),
                        failureReason: msg.metadata.failureReason
                          ? String(msg.metadata.failureReason)
                          : null,
                        chatMessageId: msg.id,
                        paidAt: msg.metadata.paidAt ? String(msg.metadata.paidAt) : null,
                        createdAt: msg.createdAtIso,
                        updatedAt: msg.createdAtIso,
                      }
                    : null);

                if (livePayReq) {
                  return (
                    <View key={msg.id} style={styles.quoteBubbleWrap}>
                      <NewManufacturerPaymentCard
                        paymentRequest={livePayReq}
                        viewerRole={role}
                        busy={paymentBusyId === livePayReq.id}
                        onPayNow={handleManufacturerPayNow}
                        onCheckStatus={handleCheckB2bPaymentStatus}
                        onCancelRequest={(req) => setCancelPaymentTarget(req)}
                        onRequestAgain={(req) =>
                          handleOpenSupplierPaymentModal(req.purchaseOrderId)
                        }
                      />
                      <Text style={styles.quoteTimestamp}>
                        Supplier Payment Request · {msg.timestamp}
                      </Text>
                    </View>
                  );
                }
              }

              if (msg.messageType === 'system') {
                return (
                  <View key={msg.id} style={styles.systemPill}>
                    <Ionicons name="information-circle-outline" size={14} color="#0E6626" />
                    <Text style={styles.systemPillText}>{msg.content || msg.text}</Text>
                  </View>
                );
              }

              if (
                (msg.messageType === 'quotation_request' ||
                  msg.messageType === 'quotation_response') &&
                hydratedQuote
              ) {
                return (
                  <View key={msg.id} style={styles.quoteBubbleWrap}>
                    <NewChatQuotationCard
                      quotation={hydratedQuote}
                      viewerRole={role}
                      busy={actionBusy}
                      onSupplierRespond={(q) => setQuoteRespondTarget(q)}
                      onManufacturerAccept={(q) => setAcceptConfirmQuote(q)}
                      onManufacturerNegotiate={(q) => handleQuotationAction(q, 'Negotiating')}
                      onManufacturerReject={(q) => setRejectConfirmQuote(q)}
                      onViewPurchaseOrder={() =>
                        router.push(
                          role === 'manufacturer'
                            ? '/manufacturer/newDeliveries'
                            : '/supplier/newDeliveries'
                        )
                      }
                    />
                    <Text style={styles.quoteTimestamp}>
                      {msg.senderRole === 'manufacturer' ? 'Manufacturer' : 'Supplier'} ·{' '}
                      {msg.timestamp}
                    </Text>
                  </View>
                );
              }

              return (
                <View
                  key={msg.id}
                  style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleThem]}
                >
                  {msg.messageType === 'image' ? (
                    <NewChatImageBubble
                      conversationId={msg.conversationId}
                      attachmentPath={msg.attachmentPath}
                      attachmentName={msg.attachmentName}
                      attachmentSize={msg.attachmentSize}
                      localPreviewUrl={msg.metadata?.localPreviewUrl}
                      caption={msg.content || msg.text}
                      isMe={isMe}
                    />
                  ) : msg.messageType === 'pdf' ? (
                    <NewChatPdfCard
                      conversationId={msg.conversationId}
                      attachmentPath={msg.attachmentPath}
                      attachmentName={msg.attachmentName}
                      attachmentSize={msg.attachmentSize}
                      caption={msg.content || msg.text}
                      isMe={isMe}
                    />
                  ) : (
                    <Text style={[styles.bubbleText, isMe && styles.bubbleTextMe]}>
                      {msg.content || msg.text}
                    </Text>
                  )}

                  <View style={styles.metaRow}>
                    <Text style={[styles.bubbleMeta, isMe && styles.bubbleMetaMe]}>
                      {msg.timestamp}
                      {isMe
                        ? msg.deliveryStatus === 'sending'
                          ? ' · Sending...'
                          : msg.deliveryStatus === 'failed'
                          ? ' · Failed'
                          : ' · Sent ✓'
                        : ''}
                    </Text>
                    {isMe && msg.deliveryStatus === 'failed' && (
                      <Pressable
                        onPress={() => sendTextWithOptimisticUi(msg.content || msg.text, msg.id)}
                        style={styles.retryChip}
                      >
                        <Text style={styles.retryChipText}>Retry</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* Thumb-Zone Composer */}
        <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {stagedFile && (
            <NewStagedAttachmentBar
              file={stagedFile}
              uploading={uploadingAttachment}
              onCancel={handleClearStaged}
            />
          )}

          <View style={styles.composer}>
            <Pressable
              onPress={() => handlePickAttachment('image')}
              disabled={!conversation || !!accessError || uploadingAttachment}
              style={styles.toolBtn}
              accessibilityRole="button"
              accessibilityLabel="Attach image"
            >
              <Ionicons name="image-outline" size={21} color="#0E6626" />
            </Pressable>

            <Pressable
              onPress={() => handlePickAttachment('pdf')}
              disabled={!conversation || !!accessError || uploadingAttachment}
              style={styles.toolBtn}
              accessibilityRole="button"
              accessibilityLabel="Attach PDF document"
            >
              <Ionicons name="document-text-outline" size={21} color="#0E6626" />
            </Pressable>

            <Pressable
              onPress={handleComposerQuoteButton}
              disabled={!conversation || !!accessError}
              style={styles.toolBtn}
              accessibilityRole="button"
              accessibilityLabel={
                role === 'manufacturer' ? 'Request quotation' : 'Respond to quotation'
              }
            >
              <Ionicons name="pricetag-outline" size={20} color="#B45309" />
            </Pressable>

            {role === 'supplier' && (
              <Pressable
                onPress={() => handleOpenSupplierPaymentModal(null)}
                disabled={!conversation || !!accessError}
                style={styles.toolBtn}
                accessibilityRole="button"
                accessibilityLabel="Request Payment"
              >
                <Ionicons name="card-outline" size={20} color="#0E6626" />
              </Pressable>
            )}

            <TextInput
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSend}
              editable={!accessError && !!conversation && !uploadingAttachment}
              placeholder={
                stagedFile
                  ? 'Add optional caption...'
                  : `Message ${counterpartyName}...`
              }
              placeholderTextColor="#6B7280"
              style={styles.input}
            />

            <Pressable
              onPress={handleSend}
              disabled={
                !!accessError ||
                !conversation ||
                uploadingAttachment ||
                sendingText ||
                (!inputText.trim() && !stagedFile)
              }
              style={[
                styles.sendBtn,
                (!inputText.trim() && !stagedFile) && styles.sendBtnIdle,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Send message"
            >
              {uploadingAttachment || sendingText ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="send" size={18} color="#FFFFFF" />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Manufacturer Request Quotation Modal */}
      {conversation && (
        <NewQuotationRequestModal
          visible={quoteRequestModalOpen}
          conversationId={conversation.id}
          defaultMaterialName={conversation.ingredientName}
          defaultQuantity={conversation.requiredQuantity}
          defaultUnit={conversation.unit}
          defaultPurchaseDate={conversation.desiredPurchaseDate || ''}
          defaultDeliveryDate={conversation.desiredDeliveryDate || ''}
          onClose={() => setQuoteRequestModalOpen(false)}
          onSubmitted={({ quotation, message }) => {
            upsertQuotationsList([quotation]);
            if (message) {
              setMessages((prev) => mergeAndDedupeMessages(prev, [message]));
            }
            showToast('Quotation request sent to supplier.');
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
          }}
        />
      )}

      {/* Supplier Respond to Quotation Modal */}
      <NewQuotationResponseModal
        visible={Boolean(quoteRespondTarget)}
        quotation={quoteRespondTarget}
        onClose={() => setQuoteRespondTarget(null)}
        onSubmitted={({ quotation, message }) => {
          upsertQuotationsList([quotation]);
          if (message) {
            setMessages((prev) => mergeAndDedupeMessages(prev, [message]));
          }
          showToast('Official quotation sent to manufacturer.');
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
        }}
      />

      {/* Confirmed Phase 1 Decision 1: Ask confirmation before creating Purchase Order */}
      <ConfirmDialog
        visible={Boolean(acceptConfirmQuote)}
        title="Accept Quotation & Create Purchase Order?"
        message={acceptSummaryMessage}
        confirmLabel={actionBusy ? 'Creating PO...' : 'Confirm & Create PO'}
        cancelLabel="Review Again"
        onCancel={() => setAcceptConfirmQuote(null)}
        onConfirm={() => {
          if (acceptConfirmQuote && !actionBusy) {
            handleQuotationAction(acceptConfirmQuote, 'Accepted', true);
          }
        }}
      />

      <ConfirmDialog
        visible={Boolean(rejectConfirmQuote)}
        title="Reject Supplier Quotation?"
        message={`Decline the quotation for ${rejectConfirmQuote?.materialName || 'this material'}? You can continue messaging or request a fresh quotation later.`}
        confirmLabel="Reject Quote"
        cancelLabel="Cancel"
        danger
        onCancel={() => setRejectConfirmQuote(null)}
        onConfirm={() => {
          if (rejectConfirmQuote && !actionBusy) {
            handleQuotationAction(rejectConfirmQuote, 'Rejected', false);
          }
        }}
      />

      {/* Supplier Order-Linked Razorpay Payment Request Modal */}
      {conversation && role === 'supplier' && (
        <NewSupplierPaymentRequestModal
          visible={paymentRequestModalOpen}
          conversationId={conversation.id}
          manufacturerName={counterpartyName}
          preselectedOrderId={paymentPreselectOrderId}
          onClose={() => {
            setPaymentRequestModalOpen(false);
            setPaymentPreselectOrderId(null);
          }}
          onCreated={({ paymentRequest, message }) => {
            upsertPaymentRequestsList([paymentRequest]);
            if (message) {
              setMessages((prev) => mergeAndDedupeMessages(prev, [message]));
            }
            showToast(
              `Razorpay payment request (${formatInrAmount(paymentRequest.agreedAmountInr)}) sent for Order ${paymentRequest.purchaseOrderId}.`
            );
            setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
          }}
        />
      )}

      {/* Supplier Cancel Unpaid Payment Request Confirmation */}
      <ConfirmDialog
        visible={Boolean(cancelPaymentTarget)}
        title="Cancel Unpaid Payment Request?"
        message={`Cancel the active ${
          cancelPaymentTarget ? formatInrAmount(cancelPaymentTarget.agreedAmountInr) : ''
        } payment request for Order ${
          cancelPaymentTarget?.purchaseOrderId || ''
        }? Previous history will be preserved and you can generate a revised payment request afterward.`}
        confirmLabel={paymentBusyId ? 'Cancelling...' : 'Cancel Request'}
        cancelLabel="Keep Active"
        danger
        onCancel={() => setCancelPaymentTarget(null)}
        onConfirm={handleConfirmCancelPaymentRequest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: '#FAF8F2',
  },
  headerWrap: {
    backgroundColor: '#0E6626',
    borderBottomWidth: 1.5,
    borderBottomColor: '#D4AF37',
    paddingHorizontal: 10,
    paddingBottom: 10,
    alignItems: 'center',
  },
  header: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#0A4B1C',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: '#FFFDF7',
  },
  headerCopy: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  partyName: {
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    color: '#FFFFFF',
    flexShrink: 1,
  },
  partySub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 1,
  },
  contextStripWrap: {
    backgroundColor: '#FFFDF7',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(212, 175, 55, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  contextStrip: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contextIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: 'rgba(14, 102, 38, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#083A15',
  },
  contextSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#4B5563',
    marginTop: 1,
  },
  quickQuoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0E6626',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: Radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
    minHeight: 34,
  },
  quickQuoteBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  supplierQuickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  requestPaymentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5D56E',
    borderWidth: 1,
    borderColor: '#0E6626',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minHeight: 34,
  },
  requestPaymentBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#083A15',
  },
  thread: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 8,
  },
  loadEarlierBtn: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: Radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 4,
  },
  loadEarlierText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#0E6626',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: 'rgba(14, 102, 38, 0.2)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 6,
  },
  securityNoteText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 15,
    color: '#065F46',
  },
  accessDeniedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  accessDeniedText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#991B1B',
  },
  loadingBox: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#4B5563',
  },
  emptyThreadCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#D4AF37',
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  emptyThreadTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: '#083A15',
  },
  emptyThreadSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#4B5563',
    textAlign: 'center',
    lineHeight: 18,
  },
  systemPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF9E7',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: '94%',
    marginVertical: 4,
  },
  systemPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#083A15',
    flexShrink: 1,
  },
  quoteBubbleWrap: {
    width: '100%',
    marginVertical: 4,
    gap: 3,
  },
  quoteTimestamp: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#6B7280',
    alignSelf: 'flex-end',
    paddingRight: 4,
  },
  bubble: {
    maxWidth: '84%',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  bubbleThem: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(212, 175, 55, 0.55)',
    borderTopLeftRadius: 4,
  },
  bubbleMe: {
    alignSelf: 'flex-end',
    backgroundColor: '#0E6626',
    borderColor: '#D4AF37',
    borderTopRightRadius: 4,
  },
  bubbleText: {
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    lineHeight: 19,
    color: '#111827',
  },
  bubbleTextMe: {
    color: '#FFFFFF',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    marginTop: 4,
  },
  bubbleMeta: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: '#6B7280',
  },
  bubbleMetaMe: {
    color: 'rgba(255, 255, 255, 0.78)',
  },
  retryChip: {
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  retryChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#991B1B',
  },
  composerWrap: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1.2,
    borderTopColor: '#D4AF37',
    paddingHorizontal: 10,
    paddingTop: 8,
    alignItems: 'center',
  },
  composer: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toolBtn: {
    width: 40,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FAF8F2',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 96,
    backgroundColor: '#FAF8F2',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    color: '#111827',
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0E6626',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnIdle: {
    opacity: 0.55,
  },
});
