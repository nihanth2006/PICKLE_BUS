import { supabase } from '@/lib/supabase';
import { isUuid } from './newBusinessChatIdentity';
import { ActiveManufacturerContext, newOpenRequestService } from './newOpenRequestService';
import {
  BusinessChatMessageRecord,
  BusinessChatQuotation,
  BusinessConversationRecord,
  ChatDeliveryStatus,
  ChatMessageType,
  ChatPaginationCursor,
  ChatParticipantRole,
  DEFAULT_CHAT_PAGE_SIZE,
  normalizeQuotationStatus,
  QuotationStatus,
} from './newBusinessChatRules';
import type { PickedChatFile } from './newChatFilePicker';
import {
  normalizeSupplierPaymentStatus,
  type SupplierPaymentRequestRecord,
} from './newSupplierPaymentRules';

export type BusinessChatMessage = BusinessChatMessageRecord;
export type BusinessConversation = BusinessConversationRecord;
export type {
  BusinessChatQuotation,
  ChatDeliveryStatus,
  ChatMessageType,
  ChatPaginationCursor,
  ChatParticipantRole,
  QuotationStatus,
};

export interface SupplierDirectoryItem {
  supplierUserId: string;
  businessName: string;
  contactPerson: string;
  city: string;
  state: string;
  supplierType: string;
  verified: boolean;
}

export interface HubConversationInput {
  ingredientListingId?: string;
  requirementId?: string;
  requestId?: string;
  isDirectChat?: boolean;
  supplierUserId?: string;
  manufacturerUserId?: string;
  ingredientName?: string;
  requiredQuantity?: number;
  unit?: string;
  deliveryLocation?: string;
  desiredPurchaseDate?: string;
  desiredDeliveryDate?: string;
  godownName?: string;
  supplierCity?: string;
  supplierState?: string;
}

export interface UploadedAttachmentInfo {
  path: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf';
  signedUrl: string | null;
}

export interface MessagesPageResult {
  ok: boolean;
  conversation?: BusinessConversation;
  messages: BusinessChatMessage[];
  quotations: BusinessChatQuotation[];
  paymentRequests?: SupplierPaymentRequestRecord[];
  hasMore: boolean;
  nextCursor: ChatPaginationCursor | null;
  forbidden?: boolean;
  error?: string;
}

export interface CreateQuotationInput {
  conversationId: string;
  materialName: string;
  requiredQuantity: number;
  unit: string;
  requiredGrade: string;
  expectedPrice?: number | null;
  purchaseDate?: string | null;
  expectedDeliveryDate?: string | null;
  additionalRequirements?: string | null;
  asDraft?: boolean;
  specAttachmentPath?: string | null;
  specAttachmentName?: string | null;
  specAttachmentMimeType?: string | null;
  specAttachmentSize?: number | null;
  // Optional direct supplier quotation fields
  quotedPricePerUnit?: number | null;
  availableQuantity?: number | null;
  quotedGrade?: string | null;
  deliveryCommitment?: string | null;
  additionalTerms?: string | null;
  quotePdfPath?: string | null;
  quotePdfName?: string | null;
  quotePdfMimeType?: string | null;
  quotePdfSize?: number | null;
}

export interface RespondQuotationInput {
  quotedPricePerUnit: number;
  availableQuantity: number;
  quotedGrade?: string;
  deliveryCommitment?: string;
  additionalTerms?: string;
  quotePdfPath?: string | null;
  quotePdfName?: string | null;
  quotePdfMimeType?: string | null;
  quotePdfSize?: number | null;
}

export interface ConversationRealtimeCallbacks {
  onMessage?: (message: BusinessChatMessage) => void;
  onQuotation?: (quotation: BusinessChatQuotation) => void;
  onPaymentRequest?: (paymentRequest: SupplierPaymentRequestRecord) => void;
  onStatusChange?: (status: 'connected' | 'reconnecting' | 'disconnected') => void;
  onReconnectSync?: () => void;
}

interface SignedUrlCacheEntry {
  url: string;
  expiresAtMs: number;
}

function formatClock(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function mapRealtimeMessageRow(row: any): BusinessChatMessage {
  const createdIso = String(row.created_at || row.timestamp || new Date().toISOString());
  const content = String(row.content ?? row.text ?? '');
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    senderId: String(row.sender_id),
    senderRole: row.sender_role === 'supplier' ? 'supplier' : 'manufacturer',
    messageType: (
      row.metadata && typeof row.metadata === 'object' && row.metadata.cardType === 'payment_request'
        ? 'payment_request'
        : ['text', 'image', 'pdf', 'quotation_request', 'quotation_response', 'payment_request', 'system'].includes(
            String(row.message_type ?? 'text')
          )
        ? String(row.message_type)
        : 'text'
    ) as ChatMessageType,
    text: content,
    content,
    attachmentPath: row.attachment_path ? String(row.attachment_path) : null,
    attachmentName: row.attachment_name ? String(row.attachment_name) : null,
    attachmentMimeType: row.attachment_mime_type ? String(row.attachment_mime_type) : null,
    attachmentSize: row.attachment_size != null ? Number(row.attachment_size) : null,
    metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
    quotationId: row.quotation_id ? String(row.quotation_id) : null,
    quotation: null,
    deliveryStatus: (['sending', 'sent', 'delivered', 'read', 'failed'].includes(
      String(row.delivery_status ?? 'sent')
    )
      ? String(row.delivery_status)
      : 'sent') as ChatDeliveryStatus,
    timestamp: formatClock(createdIso),
    createdAtIso: createdIso,
    editedAt: row.edited_at ? String(row.edited_at) : null,
    deletedAt: row.deleted_at ? String(row.deleted_at) : null,
  };
}

function mapRealtimeQuotationRow(row: any): BusinessChatQuotation {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    requirementId: row.requirement_id ? String(row.requirement_id) : null,
    manufacturerUserId: String(row.manufacturer_user_id),
    supplierUserId: String(row.supplier_user_id),
    materialName: String(row.material_name ?? ''),
    requiredQuantity: Number(row.required_quantity ?? 0),
    unit: String(row.unit ?? 'kg'),
    requiredGrade: String(row.required_grade ?? 'Premium'),
    expectedPrice: row.expected_price != null ? Number(row.expected_price) : null,
    purchaseDate: row.purchase_date ? String(row.purchase_date) : null,
    expectedDeliveryDate: row.expected_delivery_date ? String(row.expected_delivery_date) : null,
    additionalRequirements: row.additional_requirements ? String(row.additional_requirements) : null,
    specAttachmentPath: row.spec_attachment_path ? String(row.spec_attachment_path) : null,
    specAttachmentName: row.spec_attachment_name ? String(row.spec_attachment_name) : null,
    specAttachmentMimeType: row.spec_attachment_mime_type ? String(row.spec_attachment_mime_type) : null,
    specAttachmentSize: row.spec_attachment_size != null ? Number(row.spec_attachment_size) : null,
    quotedPricePerUnit: row.quoted_price_per_unit != null ? Number(row.quoted_price_per_unit) : null,
    availableQuantity: row.available_quantity != null ? Number(row.available_quantity) : null,
    quotedGrade: row.quoted_grade ? String(row.quoted_grade) : null,
    deliveryCommitment: row.delivery_commitment ? String(row.delivery_commitment) : null,
    additionalTerms: row.additional_terms ? String(row.additional_terms) : null,
    quotePdfPath: row.quote_pdf_path ? String(row.quote_pdf_path) : null,
    quotePdfName: row.quote_pdf_name ? String(row.quote_pdf_name) : null,
    quotePdfMimeType: row.quote_pdf_mime_type ? String(row.quote_pdf_mime_type) : null,
    quotePdfSize: row.quote_pdf_size != null ? Number(row.quote_pdf_size) : null,
    status: normalizeQuotationStatus(row.status),
    linkedPurchaseOrderId: row.linked_purchase_order_id ? String(row.linked_purchase_order_id) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    respondedAt: row.responded_at ? String(row.responded_at) : null,
    decidedAt: row.decided_at ? String(row.decided_at) : null,
  };
}

function mapRealtimePaymentRequestRow(row: any): SupplierPaymentRequestRecord {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    purchaseOrderId: String(row.purchase_order_id),
    supplierUserId: String(row.supplier_user_id),
    supplierName: String(row.supplier_name ?? 'Verified Supplier'),
    manufacturerUserId: String(row.manufacturer_user_id),
    manufacturerName: String(row.manufacturer_name ?? 'Manufacturer Partner'),
    productName: String(row.product_name ?? 'Raw Material'),
    quantity: Number(row.quantity ?? 0),
    unit: String(row.unit ?? 'kg'),
    agreedAmountInr: Number(row.agreed_amount_inr ?? 0),
    amountPaise: Number(row.amount_paise ?? 0),
    currency: 'INR',
    description: String(row.description ?? ''),
    remarks: row.remarks ? String(row.remarks) : null,
    razorpayMode: row.razorpay_mode === 'live' ? 'live' : 'test',
    razorpayOrderId: String(row.razorpay_order_id ?? ''),
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
    razorpaySignatureVerified: Boolean(row.razorpay_signature_verified),
    razorpayQrCodeId: row.razorpay_qr_code_id ? String(row.razorpay_qr_code_id) : null,
    razorpayQrImageUrl: row.razorpay_qr_image_url ? String(row.razorpay_qr_image_url) : null,
    paymentMethod: row.payment_method ? String(row.payment_method) : null,
    status: normalizeSupplierPaymentStatus(row.status),
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
    chatMessageId: row.chat_message_id ? String(row.chat_message_id) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    paidAt: row.paid_at ? String(row.paid_at) : null,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

class NewBusinessChatService {
  private signedUrlCache = new Map<string, SignedUrlCacheEntry>();

  async getAuthenticatedSession(): Promise<{ userId: string; token: string } | null> {
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      const userId = data?.session?.user?.id;
      if (token && userId && isUuid(userId)) {
        return { userId, token };
      }
    } catch {
      // Unauthenticated
    }
    return null;
  }

  async getSuppliersDirectory(search: string = ''): Promise<{
    ok: boolean;
    suppliers: SupplierDirectoryItem[];
    error?: string;
  }> {
    const session = await this.getAuthenticatedSession();
    if (!session) {
      return {
        ok: false,
        suppliers: [],
        error: 'Please sign in to browse verified suppliers.',
      };
    }

    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const resp = await fetch(`/api/business-chat/suppliers-directory${qs}`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        return { ok: false, suppliers: [], error: payload?.error || 'Unable to load suppliers.' };
      }
      return {
        ok: true,
        suppliers: Array.isArray(payload.suppliers) ? payload.suppliers : [],
      };
    } catch (err: any) {
      return { ok: false, suppliers: [], error: err?.message || 'Unable to load suppliers.' };
    }
  }

  async getConversations(
    role: ChatParticipantRole,
    status: 'active' | 'archived' = 'active'
  ): Promise<BusinessConversation[]> {
    const session = await this.getAuthenticatedSession();
    if (!session) return [];

    try {
      const qs = new URLSearchParams({ role, status }).toString();
      const resp = await fetch(`/api/business-chat/conversations?${qs}`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!resp.ok) return [];
      const payload = await resp.json().catch(() => ({}));
      return Array.isArray(payload?.conversations) ? payload.conversations : [];
    } catch {
      return [];
    }
  }

  async getManufacturerConversations(
    _manufacturerUserId?: string,
    _activeManufacturerContext?: ActiveManufacturerContext,
    status: 'active' | 'archived' = 'active'
  ): Promise<BusinessConversation[]> {
    return this.getConversations('manufacturer', status);
  }

  async getSupplierConversations(
    _supplierUserId?: string,
    _activeManufacturerContext?: ActiveManufacturerContext,
    status: 'active' | 'archived' = 'active'
  ): Promise<BusinessConversation[]> {
    return this.getConversations('supplier', status);
  }

  async getOrCreateHubConversation(
    input: HubConversationInput
  ): Promise<{ ok: boolean; conversation?: BusinessConversation; forbidden?: boolean; error?: string }> {
    const session = await this.getAuthenticatedSession();
    if (!session) {
      return {
        ok: false,
        error: 'Please sign in with an active Manufacturer or Supplier account to open Business Chat.',
      };
    }

    try {
      const resp = await fetch('/api/business-chat/conversations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(input),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok || !payload?.conversation) {
        return {
          ok: false,
          forbidden: resp.status === 403,
          error: payload?.error || `Unable to open private conversation (${resp.status}).`,
        };
      }
      return { ok: true, conversation: payload.conversation };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to open business conversation.' };
    }
  }

  async openDirectSupplierChat(
    supplierUserId: string
  ): Promise<{ ok: boolean; conversation?: BusinessConversation; forbidden?: boolean; error?: string }> {
    return this.getOrCreateHubConversation({
      isDirectChat: true,
      requestId: 'DIRECT',
      supplierUserId,
      ingredientName: 'Direct Business Inquiry',
      requiredQuantity: 0,
      unit: 'kg',
    });
  }

  async getOrCreateConversation(
    requestId: string,
    supplierUserId: string = '',
    manufacturerUserId: string = '',
    _supplierName?: string,
    activeManufacturerContext?: ActiveManufacturerContext,
    hubInput?: HubConversationInput
  ): Promise<{ ok: boolean; conversation?: BusinessConversation; forbidden?: boolean; error?: string }> {
    const session = await this.getAuthenticatedSession();
    if (!session) {
      return {
        ok: false,
        error: 'Please sign in with an active Manufacturer or Supplier account to message.',
      };
    }

    const isDirect = Boolean(hubInput?.isDirectChat) || requestId.toUpperCase() === 'DIRECT';
    const requests =
      !isDirect && requestId && !hubInput?.ingredientListingId
        ? await newOpenRequestService.getMyRequests('all', activeManufacturerContext).catch(() => [])
        : [];
    const req = requests.find((r) => r.id === requestId);

    const resolvedMfgId =
      hubInput?.manufacturerUserId ||
      req?.manufacturerUserId ||
      (isUuid(manufacturerUserId) ? manufacturerUserId : '');
    const resolvedSupId =
      hubInput?.supplierUserId ||
      (isUuid(supplierUserId) ? supplierUserId : '');

    return this.getOrCreateHubConversation({
      isDirectChat: isDirect,
      requestId: isDirect ? 'DIRECT' : hubInput?.requestId || requestId,
      ingredientListingId: hubInput?.ingredientListingId,
      requirementId: hubInput?.requirementId,
      supplierUserId: resolvedSupId || undefined,
      manufacturerUserId: resolvedMfgId || undefined,
      ingredientName:
        hubInput?.ingredientName ||
        req?.ingredientName ||
        (isDirect ? 'Direct Business Inquiry' : 'Raw Ingredient'),
      requiredQuantity: hubInput?.requiredQuantity ?? req?.requiredQuantity ?? 0,
      unit: hubInput?.unit || req?.unit || 'kg',
      deliveryLocation: hubInput?.deliveryLocation || req?.deliveryLocation || '',
      desiredPurchaseDate: hubInput?.desiredPurchaseDate,
      desiredDeliveryDate: hubInput?.desiredDeliveryDate,
      godownName: hubInput?.godownName,
      supplierCity: hubInput?.supplierCity,
      supplierState: hubInput?.supplierState,
    });
  }

  async archiveConversation(
    conversationId: string,
    archived: boolean
  ): Promise<{ ok: boolean; conversationStatus?: 'active' | 'archived'; error?: string }> {
    const session = await this.getAuthenticatedSession();
    if (!session) return { ok: false, error: 'Authentication required.' };

    try {
      const resp = await fetch(`/api/business-chat/conversations/${encodeURIComponent(conversationId)}/archive`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ archived }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        return { ok: false, error: payload?.error || 'Unable to update conversation archive state.' };
      }
      return { ok: true, conversationStatus: payload.conversationStatus };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to update conversation archive state.' };
    }
  }

  async getMessagesPage(
    conversationId: string,
    cursor?: ChatPaginationCursor | null,
    limit: number = DEFAULT_CHAT_PAGE_SIZE
  ): Promise<MessagesPageResult> {
    const session = await this.getAuthenticatedSession();
    if (!session) {
      return {
        ok: false,
        messages: [],
        quotations: [],
        hasMore: false,
        nextCursor: null,
        error: 'Please sign in to read private business messages.',
      };
    }

    try {
      const params = new URLSearchParams({
        conversationId,
        limit: String(limit),
      });
      if (cursor?.beforeCreatedAt) {
        params.set('beforeCreatedAt', cursor.beforeCreatedAt);
      }
      if (cursor?.beforeId) {
        params.set('beforeId', cursor.beforeId);
      }

      const resp = await fetch(`/api/business-chat/messages?${params.toString()}`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        return {
          ok: false,
          messages: [],
          quotations: [],
          hasMore: false,
          nextCursor: null,
          forbidden: resp.status === 403,
          error: payload?.error || `Access denied (${resp.status})`,
        };
      }

      return {
        ok: true,
        conversation: payload.conversation,
        messages: Array.isArray(payload.messages) ? payload.messages : [],
        quotations: Array.isArray(payload.quotations) ? payload.quotations : [],
        paymentRequests: Array.isArray(payload.paymentRequests) ? payload.paymentRequests : [],
        hasMore: Boolean(payload.pagination?.hasMore),
        nextCursor: payload.pagination?.nextCursor ?? null,
      };
    } catch (err: any) {
      return {
        ok: false,
        messages: [],
        quotations: [],
        hasMore: false,
        nextCursor: null,
        error: err?.message || 'Unable to fetch messages.',
      };
    }
  }

  async getMessagesStrict(conversationId: string): Promise<MessagesPageResult> {
    return this.getMessagesPage(conversationId, null, DEFAULT_CHAT_PAGE_SIZE);
  }

  async getMessages(conversationId: string): Promise<BusinessChatMessage[]> {
    const res = await this.getMessagesStrict(conversationId);
    return res.messages;
  }

  async sendMessage(
    conversationId: string,
    _senderId: string,
    _senderRole: ChatParticipantRole,
    text: string,
    options?: {
      messageType?: ChatMessageType;
      clientTempId?: string;
      metadata?: Record<string, any>;
    }
  ): Promise<BusinessChatMessage> {
    const trimmed = text.trim();
    const session = await this.getAuthenticatedSession();
    if (!session) {
      throw new Error('Please sign in to send messages.');
    }

    const resp = await fetch('/api/business-chat/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        conversationId,
        text: trimmed,
        messageType: options?.messageType ?? 'text',
        clientTempId: options?.clientTempId,
        metadata: options?.metadata,
      }),
    });
    const payload = await resp.json().catch(() => ({}));
    if (!resp.ok || !payload?.ok || !payload?.message) {
      throw new Error(payload?.error || `Message delivery failed (${resp.status}).`);
    }
    return payload.message as BusinessChatMessage;
  }

  /**
   * Streams raw binary bytes to Express -> Private Supabase Storage (`business-chat-attachments`).
   * Never encodes files as Base64 in PostgreSQL.
   */
  async uploadAttachment(
    conversationId: string,
    file: PickedChatFile,
    options?: {
      sendAsMessage?: boolean;
      caption?: string;
      clientTempId?: string;
    }
  ): Promise<{
    ok: boolean;
    attachment?: UploadedAttachmentInfo;
    message?: BusinessChatMessage;
    error?: string;
  }> {
    const session = await this.getAuthenticatedSession();
    if (!session) {
      return { ok: false, error: 'Please sign in to upload attachments.' };
    }

    try {
      const qs = new URLSearchParams({
        conversationId,
        fileName: file.fileName,
        mimeType: file.mimeType,
        kind: file.kind,
        sendAsMessage: options?.sendAsMessage === false ? 'false' : 'true',
      });
      if (options?.caption?.trim()) {
        qs.set('caption', options.caption.trim());
      }
      if (options?.clientTempId) {
        qs.set('clientTempId', options.clientTempId);
      }

      const binaryBody = new Blob([file.bytes.buffer as ArrayBuffer], { type: file.mimeType });
      const resp = await fetch(`/api/business-chat/attachments/upload?${qs.toString()}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
          'Content-Type': file.mimeType,
        },
        body: binaryBody,
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok || !payload?.attachment) {
        return {
          ok: false,
          error: payload?.error || `Upload failed (${resp.status}).`,
        };
      }

      // Pre-warm signed URL cache for immediate rendering
      if (payload.attachment.path && payload.attachment.signedUrl) {
        this.signedUrlCache.set(`${conversationId}:${payload.attachment.path}:view`, {
          url: payload.attachment.signedUrl,
          expiresAtMs: Date.now() + 45 * 60 * 1000,
        });
      }

      return {
        ok: true,
        attachment: payload.attachment as UploadedAttachmentInfo,
        message: payload.message as BusinessChatMessage | undefined,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Attachment upload failed.' };
    }
  }

  async getSignedAttachmentUrl(
    conversationId: string,
    attachmentPath: string,
    downloadName?: string | null
  ): Promise<{ ok: boolean; signedUrl?: string; error?: string }> {
    const cacheKey = `${conversationId}:${attachmentPath}:${downloadName ? `dl:${downloadName}` : 'view'}`;
    const cached = this.signedUrlCache.get(cacheKey);
    if (cached && cached.expiresAtMs > Date.now()) {
      return { ok: true, signedUrl: cached.url };
    }

    const session = await this.getAuthenticatedSession();
    if (!session) {
      return { ok: false, error: 'Authentication required to open private attachment.' };
    }

    try {
      const resp = await fetch('/api/business-chat/attachments/signed-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          conversationId,
          attachmentPath,
          downloadName: downloadName || undefined,
        }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok || !payload?.signedUrl) {
        return { ok: false, error: payload?.error || 'Unable to generate secure file link.' };
      }

      this.signedUrlCache.set(cacheKey, {
        url: payload.signedUrl,
        expiresAtMs: Date.now() + 45 * 60 * 1000,
      });

      return { ok: true, signedUrl: payload.signedUrl };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to open attachment.' };
    }
  }

  async getQuotations(conversationId: string): Promise<BusinessChatQuotation[]> {
    const session = await this.getAuthenticatedSession();
    if (!session) return [];
    try {
      const resp = await fetch(
        `/api/business-chat/quotations?conversationId=${encodeURIComponent(conversationId)}`,
        { headers: { Authorization: `Bearer ${session.token}` } }
      );
      const payload = await resp.json().catch(() => ({}));
      return resp.ok && Array.isArray(payload?.quotations) ? payload.quotations : [];
    } catch {
      return [];
    }
  }

  async createQuotationRequest(input: CreateQuotationInput): Promise<{
    ok: boolean;
    quotation?: BusinessChatQuotation;
    message?: BusinessChatMessage;
    error?: string;
  }> {
    const session = await this.getAuthenticatedSession();
    if (!session) return { ok: false, error: 'Authentication required.' };

    try {
      const resp = await fetch('/api/business-chat/quotations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(input),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        return { ok: false, error: payload?.error || 'Unable to submit quotation request.' };
      }
      return {
        ok: true,
        quotation: payload.quotation,
        message: payload.message,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to submit quotation request.' };
    }
  }

  async respondToQuotation(
    quotationId: string,
    input: RespondQuotationInput
  ): Promise<{
    ok: boolean;
    quotation?: BusinessChatQuotation;
    message?: BusinessChatMessage;
    error?: string;
  }> {
    const session = await this.getAuthenticatedSession();
    if (!session) return { ok: false, error: 'Authentication required.' };

    try {
      const resp = await fetch(`/api/business-chat/quotations/${encodeURIComponent(quotationId)}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(input),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        return { ok: false, error: payload?.error || 'Unable to submit quotation response.' };
      }
      return {
        ok: true,
        quotation: payload.quotation,
        message: payload.message,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to submit quotation response.' };
    }
  }

  async updateQuotationStatus(
    quotationId: string,
    input: {
      status: QuotationStatus;
      createPurchaseOrder?: boolean;
      note?: string;
    }
  ): Promise<{
    ok: boolean;
    quotation?: BusinessChatQuotation;
    createdPurchaseOrderId?: string | null;
    message?: BusinessChatMessage;
    error?: string;
  }> {
    const session = await this.getAuthenticatedSession();
    if (!session) return { ok: false, error: 'Authentication required.' };

    try {
      const resp = await fetch(`/api/business-chat/quotations/${encodeURIComponent(quotationId)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(input),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        return { ok: false, error: payload?.error || 'Unable to update quotation status.' };
      }
      return {
        ok: true,
        quotation: payload.quotation,
        createdPurchaseOrderId: payload.createdPurchaseOrderId ?? null,
        message: payload.message,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to update quotation status.' };
    }
  }

  /**
   * Subscribes ONLY to the active conversation's messages and quotation updates via Supabase Realtime.
   * Properly cleans up the channel on unmount and resyncs on reconnect.
   */
  subscribeToConversation(
    conversationId: string,
    callbacks: ConversationRealtimeCallbacks
  ): () => void {
    if (!supabase || !conversationId) return () => {};

    let hasConnectedOnce = false;
    const channelName = `biz-chat-conv-${conversationId}-${Math.random().toString(36).slice(2, 7)}`;

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'new_business_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as any;
          if (row && row.id) {
            callbacks.onMessage?.(mapRealtimeMessageRow(row));
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'new_business_chat_quotations',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as any;
          if (row && row.id) {
            callbacks.onQuotation?.(mapRealtimeQuotationRow(row));
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'new_supplier_payment_requests',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as any;
          if (row && row.id) {
            callbacks.onPaymentRequest?.(mapRealtimePaymentRequestRow(row));
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          callbacks.onStatusChange?.('connected');
          if (hasConnectedOnce) {
            callbacks.onReconnectSync?.();
          }
          hasConnectedOnce = true;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          callbacks.onStatusChange?.('reconnecting');
        } else if (status === 'CLOSED') {
          callbacks.onStatusChange?.('disconnected');
        }
      });

    return () => {
      try {
        supabase?.removeChannel(channel);
      } catch {
        // Ignore cleanup error
      }
    };
  }

  /**
   * Subscribes to conversation summary changes for the current user's inbox (filtered by user UUID).
   */
  subscribeToInbox(
    role: ChatParticipantRole,
    userId: string,
    onChange: () => void
  ): () => void {
    if (!supabase || !userId || !isUuid(userId)) return () => {};

    const col = role === 'manufacturer' ? 'manufacturer_user_id' : 'supplier_user_id';
    const channelName = `biz-chat-inbox-${role}-${userId.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`;

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'new_business_conversations',
          filter: `${col}=eq.${userId}`,
        },
        () => {
          onChange();
        }
      )
      .subscribe();

    return () => {
      try {
        supabase?.removeChannel(channel);
      } catch {
        // Ignore cleanup error
      }
    };
  }
}

export const newBusinessChatService = new NewBusinessChatService();
