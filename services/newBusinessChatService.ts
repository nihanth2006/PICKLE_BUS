import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { isUuid } from './newBusinessChatIdentity';
import { ActiveManufacturerContext, newOpenRequestService } from './newOpenRequestService';
import {
  buildChatAttachmentStoragePath,
  buildConversationPreview,
  BUSINESS_CHAT_BUCKET,
  BusinessChatMessageRecord,
  BusinessChatQuotation,
  BusinessConversationRecord,
  canParticipantAccessConversation,
  ChatDeliveryStatus,
  ChatMessageType,
  ChatPaginationCursor,
  ChatParticipantRole,
  DEFAULT_CHAT_PAGE_SIZE,
  normalizeQuotationStatus,
  QuotationStatus,
  resolveParticipantRole,
  sanitizeStorageFileName,
  validateChatAttachmentUpload,
  validateQuotationTransition,
} from './newBusinessChatRules';
import type { PickedChatFile } from './newChatFilePicker';
import {
  normalizeSupplierPaymentStatus,
  type SupplierPaymentRequestRecord,
} from './newSupplierPaymentRules';
import {
  fetchSupabaseEdgeBinary,
  invokeSupabaseEdgeFunction,
  isEdgeFunctionUnavailable,
} from './newSupabaseEdgeClient';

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

function mapConversationRow(row: any): BusinessConversation {
  const updatedAt = String(row.updated_at || row.last_message_at || row.created_at || new Date().toISOString());
  const preview = String(row.last_message_preview ?? row.last_message ?? '');
  return {
    id: String(row.id),
    manufacturerUserId: String(row.manufacturer_user_id ?? ''),
    manufacturerName: String(row.manufacturer_name || 'Manufacturer Partner'),
    manufacturerVerified: row.manufacturer_verified !== false,
    supplierUserId: String(row.supplier_user_id ?? ''),
    supplierName: String(row.supplier_name || 'Verified Supplier'),
    supplierVerified: row.supplier_verified !== false,
    requestId: String(row.request_id || 'DIRECT'),
    isDirectChat: Boolean(row.is_direct_chat) || String(row.request_id || '').toUpperCase() === 'DIRECT',
    ingredientName: String(row.ingredient_name || 'Direct Business Inquiry'),
    requiredQuantity: Number(row.required_quantity ?? 0),
    unit: String(row.unit || 'kg'),
    deliveryLocation: String(row.delivery_location || ''),
    ingredientListingId: row.ingredient_listing_id ? String(row.ingredient_listing_id) : null,
    requirementId: row.requirement_id ? String(row.requirement_id) : null,
    desiredPurchaseDate: row.desired_purchase_date ? String(row.desired_purchase_date) : null,
    desiredDeliveryDate: row.desired_delivery_date ? String(row.desired_delivery_date) : null,
    godownName: row.godown_name ? String(row.godown_name) : null,
    supplierCity: row.supplier_city ? String(row.supplier_city) : null,
    supplierState: row.supplier_state ? String(row.supplier_state) : null,
    conversationStatus: row.conversation_status === 'archived' ? 'archived' : 'active',
    lastMessageId: row.last_message_id ? String(row.last_message_id) : null,
    lastMessage: preview,
    lastMessagePreview: preview,
    lastMessageAt: String(row.last_message_at || updatedAt),
    updatedAt,
    createdAt: row.created_at ? String(row.created_at) : updatedAt,
  };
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

  private async resolveDirectParticipantNames(
    manufacturerUserId: string,
    supplierUserId: string
  ): Promise<{ manufacturerName: string; supplierName: string }> {
    let manufacturerName = 'Manufacturer Partner';
    let supplierName = 'Verified Supplier';
    if (!supabase) return { manufacturerName, supplierName };

    try {
      const [mfgRes, supRes, ingRes] = await Promise.all([
        isUuid(manufacturerUserId)
          ? supabase
              .from('manufacturer_profiles')
              .select('company_name')
              .eq('user_id', manufacturerUserId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        isUuid(supplierUserId)
          ? supabase
              .from('supplier_profiles')
              .select('company_name, contact_name')
              .eq('id', supplierUserId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        isUuid(supplierUserId)
          ? supabase
              .from('new_supplier_ingredients')
              .select('supplier_business_name')
              .eq('supplier_user_id', supplierUserId)
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (mfgRes.data?.company_name) manufacturerName = String(mfgRes.data.company_name);
      if (supRes.data?.company_name || supRes.data?.contact_name) {
        supplierName = String(supRes.data.company_name || supRes.data.contact_name);
      } else if (ingRes.data?.supplier_business_name) {
        supplierName = String(ingRes.data.supplier_business_name);
      }
    } catch {
      // Best-effort label resolution
    }
    return { manufacturerName, supplierName };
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

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      suppliers?: SupplierDirectoryItem[];
    }>('new-business-chat', {
      action: 'suppliers_directory',
      search: search.trim(),
    });
    if (res.ok) {
      return {
        ok: true,
        suppliers: Array.isArray(res.data?.suppliers) ? res.data.suppliers : [],
      };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const byId = new Map<string, SupplierDirectoryItem>();
      const [ingRes, gdRes] = await Promise.all([
        supabase
          .from('new_supplier_ingredients')
          .select('supplier_user_id, supplier_business_name, city, state')
          .eq('is_active', true)
          .limit(200),
        supabase
          .from('new_supplier_godowns')
          .select('supplier_user_id, godown_name, city, state')
          .eq('is_active', true)
          .limit(200),
      ]);

      for (const r of ingRes.data ?? []) {
        const uid = String(r.supplier_user_id ?? '');
        if (!uid || byId.has(uid)) continue;
        byId.set(uid, {
          supplierUserId: uid,
          businessName: String(r.supplier_business_name || 'Verified Supplier'),
          contactPerson: '',
          city: String(r.city || ''),
          state: String(r.state || ''),
          supplierType: 'Raw Ingredient Supplier',
          verified: true,
        });
      }
      for (const g of gdRes.data ?? []) {
        const uid = String(g.supplier_user_id ?? '');
        if (!uid || byId.has(uid)) continue;
        byId.set(uid, {
          supplierUserId: uid,
          businessName: String(g.godown_name || 'Verified Supplier'),
          contactPerson: '',
          city: String(g.city || ''),
          state: String(g.state || ''),
          supplierType: 'Agricultural Supplier',
          verified: true,
        });
      }

      const needle = search.trim().toLowerCase();
      const list = Array.from(byId.values()).filter((s) =>
        !needle
          ? true
          : `${s.businessName} ${s.city} ${s.state} ${s.supplierType}`.toLowerCase().includes(needle)
      );
      return { ok: true, suppliers: list };
    }

    return { ok: false, suppliers: [], error: res.error || 'Unable to load suppliers.' };
  }

  async getConversations(
    role: ChatParticipantRole,
    status: 'active' | 'archived' = 'active'
  ): Promise<BusinessConversation[]> {
    const session = await this.getAuthenticatedSession();
    if (!session) return [];

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      conversations?: BusinessConversation[];
    }>('new-business-chat', {
      action: 'list_conversations',
      role,
      status,
    });
    if (res.ok && Array.isArray(res.data?.conversations)) {
      return res.data.conversations;
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const col = role === 'manufacturer' ? 'manufacturer_user_id' : 'supplier_user_id';
      const { data, error } = await supabase
        .from('new_business_conversations')
        .select('*')
        .eq(col, session.userId)
        .order('updated_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data
        .map(mapConversationRow)
        .filter((c) => c.conversationStatus === status);
    }

    return [];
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

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      conversation?: BusinessConversation;
    }>('new-business-chat', {
      action: 'open_conversation',
      ...input,
    });
    if (res.ok && res.data?.conversation) {
      return { ok: true, conversation: res.data.conversation };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      let mfgId = isUuid(input.manufacturerUserId || '') ? String(input.manufacturerUserId) : '';
      let supId = isUuid(input.supplierUserId || '') ? String(input.supplierUserId) : '';

      if (!mfgId && supId && supId !== session.userId) mfgId = session.userId;
      if (!supId && mfgId && mfgId !== session.userId) supId = session.userId;

      if (!mfgId || !supId || (session.userId !== mfgId && session.userId !== supId)) {
        return {
          ok: false,
          forbidden: true,
          error: 'Valid manufacturer and supplier participant IDs are required to open chat.',
        };
      }

      const requestId = input.isDirectChat ? 'DIRECT' : String(input.requestId || input.requirementId || input.ingredientListingId || 'DIRECT');

      // Check existing conversation between these two participants for the same context
      const { data: existingRows } = await supabase
        .from('new_business_conversations')
        .select('*')
        .eq('manufacturer_user_id', mfgId)
        .eq('supplier_user_id', supId)
        .eq('request_id', requestId)
        .limit(1);

      if (existingRows && existingRows.length > 0) {
        return { ok: true, conversation: mapConversationRow(existingRows[0]) };
      }

      const names = await this.resolveDirectParticipantNames(mfgId, supId);
      const convId = `conv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();

      const insertPayload: Record<string, any> = {
        id: convId,
        manufacturer_user_id: mfgId,
        manufacturer_name: names.manufacturerName,
        supplier_user_id: supId,
        supplier_name: names.supplierName,
        request_id: requestId,
        ingredient_name: input.ingredientName || (input.isDirectChat ? 'Direct Business Inquiry' : 'Raw Ingredient'),
        required_quantity: Number(input.requiredQuantity ?? 0),
        unit: input.unit || 'kg',
        delivery_location: input.deliveryLocation || '',
        updated_at: nowIso,
      };

      let ins = await supabase
        .from('new_business_conversations')
        .insert({
          ...insertPayload,
          ingredient_listing_id: input.ingredientListingId ?? null,
          requirement_id: input.requirementId ?? null,
          godown_name: input.godownName ?? null,
          supplier_city: input.supplierCity ?? null,
          supplier_state: input.supplierState ?? null,
          conversation_status: 'active',
        })
        .select('*')
        .single();

      // Retry with core columns if optional extended columns are not yet present
      if (ins.error && /column|schema cache/i.test(ins.error.message)) {
        ins = await supabase
          .from('new_business_conversations')
          .insert(insertPayload)
          .select('*')
          .single();
      }

      if (ins.error || !ins.data) {
        return {
          ok: false,
          error: ins.error?.message || 'Unable to open private conversation.',
        };
      }
      return { ok: true, conversation: mapConversationRow(ins.data) };
    }

    return {
      ok: false,
      forbidden: res.status === 403,
      error: res.error || 'Unable to open private conversation.',
    };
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

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      conversationStatus?: 'active' | 'archived';
    }>('new-business-chat', {
      action: 'archive_conversation',
      conversationId,
      archived,
    });
    if (res.ok) {
      return { ok: true, conversationStatus: res.data?.conversationStatus };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const nextStatus = archived ? 'archived' : 'active';
      const { error } = await supabase
        .from('new_business_conversations')
        .update({ conversation_status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', conversationId);
      if (error) return { ok: false, error: error.message };
      return { ok: true, conversationStatus: nextStatus };
    }

    return { ok: false, error: res.error || 'Unable to update conversation archive state.' };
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

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      conversation?: BusinessConversation;
      messages?: BusinessChatMessage[];
      quotations?: BusinessChatQuotation[];
      paymentRequests?: SupplierPaymentRequestRecord[];
      pagination?: { hasMore?: boolean; nextCursor?: ChatPaginationCursor | null };
    }>('new-business-chat', {
      action: 'list_messages',
      conversationId,
      limit,
      beforeCreatedAt: cursor?.beforeCreatedAt,
      beforeId: cursor?.beforeId,
    });

    if (res.ok && res.data) {
      return {
        ok: true,
        conversation: res.data.conversation,
        messages: Array.isArray(res.data.messages) ? res.data.messages : [],
        quotations: Array.isArray(res.data.quotations) ? res.data.quotations : [],
        paymentRequests: Array.isArray(res.data.paymentRequests) ? res.data.paymentRequests : [],
        hasMore: Boolean(res.data.pagination?.hasMore),
        nextCursor: res.data.pagination?.nextCursor ?? null,
      };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const { data: convRow, error: convErr } = await supabase
        .from('new_business_conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (convErr || !convRow) {
        return {
          ok: false,
          messages: [],
          quotations: [],
          hasMore: false,
          nextCursor: null,
          error: convErr?.message || 'Conversation not found.',
        };
      }

      if (!canParticipantAccessConversation(session.userId, convRow)) {
        return {
          ok: false,
          messages: [],
          quotations: [],
          hasMore: false,
          nextCursor: null,
          forbidden: true,
          error: 'Forbidden: you are not a participant in this conversation.',
        };
      }

      let msgQuery = supabase
        .from('new_business_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('timestamp', { ascending: false })
        .limit(limit + 1);

      if (cursor?.beforeCreatedAt) {
        msgQuery = msgQuery.lt('timestamp', cursor.beforeCreatedAt);
      }

      const [msgRes, quotRes, payRes] = await Promise.all([
        msgQuery,
        supabase
          .from('new_business_chat_quotations')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: false }),
        supabase
          .from('new_supplier_payment_requests')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: false }),
      ]);

      const rawMsgs = msgRes.data ?? [];
      const hasMore = rawMsgs.length > limit;
      const sliced = rawMsgs.slice(0, limit).reverse().map(mapRealtimeMessageRow);
      const quotations = (quotRes.data ?? []).map(mapRealtimeQuotationRow);
      const paymentRequests = (payRes.data ?? []).map(mapRealtimePaymentRequestRow);
      const quotMap = new Map(quotations.map((q) => [q.id, q]));

      const messages = sliced.map((m) => ({
        ...m,
        quotation: m.quotationId ? quotMap.get(m.quotationId) ?? null : null,
      }));

      return {
        ok: true,
        conversation: mapConversationRow(convRow),
        messages,
        quotations,
        paymentRequests,
        hasMore,
        nextCursor:
          hasMore && messages.length > 0
            ? { beforeCreatedAt: messages[0].createdAtIso, beforeId: messages[0].id }
            : null,
      };
    }

    return {
      ok: false,
      messages: [],
      quotations: [],
      hasMore: false,
      nextCursor: null,
      forbidden: res.status === 403,
      error: res.error || 'Unable to fetch messages.',
    };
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
    senderRole: ChatParticipantRole,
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

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      message?: BusinessChatMessage;
    }>('new-business-chat', {
      action: 'send_message',
      conversationId,
      text: trimmed,
      messageType: options?.messageType ?? 'text',
      clientTempId: options?.clientTempId,
      metadata: options?.metadata,
    });
    if (res.ok && res.data?.message) {
      return res.data.message;
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const { data: convRow } = await supabase
        .from('new_business_conversations')
        .select('id, manufacturer_user_id, supplier_user_id')
        .eq('id', conversationId)
        .maybeSingle();

      if (!convRow || !canParticipantAccessConversation(session.userId, convRow)) {
        throw new Error('Forbidden: you are not a participant in this conversation.');
      }

      const resolvedRole = resolveParticipantRole(session.userId, convRow) ?? senderRole;
      const msgId = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();
      const messageType = options?.messageType ?? 'text';

      let ins = await supabase
        .from('new_business_messages')
        .insert({
          id: msgId,
          conversation_id: conversationId,
          sender_id: session.userId,
          sender_role: resolvedRole,
          text: trimmed,
          content: trimmed,
          message_type: messageType,
          metadata: options?.metadata ?? {},
          delivery_status: 'sent',
          timestamp: nowIso,
        })
        .select('*')
        .single();

      if (ins.error && /column|schema cache/i.test(ins.error.message)) {
        ins = await supabase
          .from('new_business_messages')
          .insert({
            id: msgId,
            conversation_id: conversationId,
            sender_id: session.userId,
            sender_role: resolvedRole,
            text: trimmed,
            timestamp: nowIso,
          })
          .select('*')
          .single();
      }

      if (ins.error || !ins.data) {
        throw new Error(ins.error?.message || 'Message delivery failed.');
      }

      const preview = buildConversationPreview({ messageType, content: trimmed });
      await supabase
        .from('new_business_conversations')
        .update({
          updated_at: nowIso,
          last_message_preview: preview,
          last_message_at: nowIso,
        })
        .eq('id', conversationId);

      const mapped = mapRealtimeMessageRow(ins.data);
      return { ...mapped, clientTempId: options?.clientTempId };
    }

    throw new Error(res.error || 'Message delivery failed.');
  }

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
      const queryParams: Record<string, string> = {
        action: 'upload_attachment',
        conversationId,
        fileName: file.fileName,
        mimeType: file.mimeType,
        kind: file.kind,
        sendAsMessage: options?.sendAsMessage === false ? 'false' : 'true',
      };
      if (options?.caption?.trim()) {
        queryParams.caption = options.caption.trim();
      }
      if (options?.clientTempId) {
        queryParams.clientTempId = options.clientTempId;
      }

      const binaryBody = new Blob([file.bytes.buffer as ArrayBuffer], { type: file.mimeType });
      const res = await fetchSupabaseEdgeBinary('new-business-chat', {
        method: 'POST',
        queryParams,
        body: binaryBody,
        contentType: file.mimeType,
      });

      if (res.ok && res.response) {
        const payload = await res.response.json().catch(() => ({}));
        if (payload?.ok && payload?.attachment) {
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
        }
      }

      if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
        const validation = validateChatAttachmentUpload({
          bytes: file.bytes,
          fileName: file.fileName,
          mimeType: file.mimeType,
          expectedKind: file.kind,
        });
        if (!validation.ok || !validation.kind || !validation.normalizedExt || !validation.normalizedMime) {
          return { ok: false, error: validation.error || 'Unsupported attachment.' };
        }

        const safeName = sanitizeStorageFileName(file.fileName, validation.normalizedExt);
        const storagePath = buildChatAttachmentStoragePath({
          conversationId,
          kind: validation.kind,
          uniqueId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          ext: validation.normalizedExt,
        });

        const { error: uploadErr } = await supabase.storage
          .from(BUSINESS_CHAT_BUCKET)
          .upload(storagePath, file.bytes, {
            contentType: validation.normalizedMime,
            upsert: false,
          });
        if (uploadErr) {
          return { ok: false, error: uploadErr.message || 'Storage upload failed.' };
        }

        const { data: signedData } = await supabase.storage
          .from(BUSINESS_CHAT_BUCKET)
          .createSignedUrl(storagePath, 3600);

        const attachment: UploadedAttachmentInfo = {
          path: storagePath,
          name: safeName,
          mimeType: validation.normalizedMime,
          size: file.bytes.length,
          kind: validation.kind,
          signedUrl: signedData?.signedUrl ?? null,
        };

        if (attachment.signedUrl) {
          this.signedUrlCache.set(`${conversationId}:${storagePath}:view`, {
            url: attachment.signedUrl,
            expiresAtMs: Date.now() + 45 * 60 * 1000,
          });
        }

        let createdMsg: BusinessChatMessage | undefined;
        if (options?.sendAsMessage !== false) {
          const { data: convRow } = await supabase
            .from('new_business_conversations')
            .select('id, manufacturer_user_id, supplier_user_id')
            .eq('id', conversationId)
            .maybeSingle();
          const role = convRow ? resolveParticipantRole(session.userId, convRow) ?? 'manufacturer' : 'manufacturer';
          const msgId = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
          const nowIso = new Date().toISOString();
          const textVal = options?.caption?.trim() || safeName;
          const { data: msgRow } = await supabase
            .from('new_business_messages')
            .insert({
              id: msgId,
              conversation_id: conversationId,
              sender_id: session.userId,
              sender_role: role,
              message_type: validation.kind,
              text: textVal,
              content: textVal,
              attachment_path: storagePath,
              attachment_name: safeName,
              attachment_mime_type: validation.normalizedMime,
              attachment_size: file.bytes.length,
              delivery_status: 'sent',
              timestamp: nowIso,
            })
            .select('*')
            .single();
          if (msgRow) {
            createdMsg = { ...mapRealtimeMessageRow(msgRow), clientTempId: options?.clientTempId };
          }
        }

        return { ok: true, attachment, message: createdMsg };
      }

      return {
        ok: false,
        error: res.error || `Upload failed (${res.status}).`,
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

    const res = await invokeSupabaseEdgeFunction<{ ok: boolean; signedUrl?: string }>(
      'new-business-chat',
      {
        action: 'signed_url',
        conversationId,
        attachmentPath,
        downloadName: downloadName || undefined,
      }
    );
    if (res.ok && res.data?.signedUrl) {
      this.signedUrlCache.set(cacheKey, {
        url: res.data.signedUrl,
        expiresAtMs: Date.now() + 45 * 60 * 1000,
      });
      return { ok: true, signedUrl: res.data.signedUrl };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const { data, error } = await supabase.storage
        .from(BUSINESS_CHAT_BUCKET)
        .createSignedUrl(attachmentPath, 3600, downloadName ? { download: downloadName } : undefined);
      if (error || !data?.signedUrl) {
        return { ok: false, error: error?.message || 'Unable to generate secure file link.' };
      }
      this.signedUrlCache.set(cacheKey, {
        url: data.signedUrl,
        expiresAtMs: Date.now() + 45 * 60 * 1000,
      });
      return { ok: true, signedUrl: data.signedUrl };
    }

    return { ok: false, error: res.error || 'Unable to generate secure file link.' };
  }

  async getQuotations(conversationId: string): Promise<BusinessChatQuotation[]> {
    const session = await this.getAuthenticatedSession();
    if (!session) return [];
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      quotations?: BusinessChatQuotation[];
    }>('new-business-chat', {
      action: 'list_quotations',
      conversationId,
    });
    if (res.ok && Array.isArray(res.data?.quotations)) {
      return res.data.quotations;
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const { data } = await supabase
        .from('new_business_chat_quotations')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false });
      return (data ?? []).map(mapRealtimeQuotationRow);
    }
    return [];
  }

  async createQuotationRequest(input: CreateQuotationInput): Promise<{
    ok: boolean;
    quotation?: BusinessChatQuotation;
    message?: BusinessChatMessage;
    error?: string;
  }> {
    const session = await this.getAuthenticatedSession();
    if (!session) return { ok: false, error: 'Authentication required.' };

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      quotation?: BusinessChatQuotation;
      message?: BusinessChatMessage;
    }>('new-business-chat', {
      action: 'create_quotation',
      ...input,
    });
    if (res.ok) {
      return {
        ok: true,
        quotation: res.data?.quotation,
        message: res.data?.message,
      };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const { data: convRow } = await supabase
        .from('new_business_conversations')
        .select('*')
        .eq('id', input.conversationId)
        .maybeSingle();
      if (!convRow || !canParticipantAccessConversation(session.userId, convRow)) {
        return { ok: false, error: 'Conversation not found or unauthorized.' };
      }

      const actorRole = resolveParticipantRole(session.userId, convRow) ?? 'manufacturer';
      const status: QuotationStatus =
        actorRole === 'supplier' && input.quotedPricePerUnit != null
          ? 'Quoted'
          : input.asDraft
          ? 'Draft'
          : 'Sent';
      const nowIso = new Date().toISOString();

      const { data: qRow, error } = await supabase
        .from('new_business_chat_quotations')
        .insert({
          conversation_id: input.conversationId,
          manufacturer_user_id: convRow.manufacturer_user_id,
          supplier_user_id: convRow.supplier_user_id,
          material_name: input.materialName.trim(),
          required_quantity: Number(input.requiredQuantity),
          unit: input.unit || 'kg',
          required_grade: input.requiredGrade || 'Grade A',
          expected_price: input.expectedPrice ?? null,
          purchase_date: input.purchaseDate ?? null,
          expected_delivery_date: input.expectedDeliveryDate ?? null,
          additional_requirements: input.additionalRequirements ?? null,
          spec_attachment_path: input.specAttachmentPath ?? null,
          spec_attachment_name: input.specAttachmentName ?? null,
          spec_attachment_mime_type: input.specAttachmentMimeType ?? null,
          spec_attachment_size: input.specAttachmentSize ?? null,
          quoted_price_per_unit: input.quotedPricePerUnit ?? null,
          available_quantity: input.availableQuantity ?? null,
          quoted_grade: input.quotedGrade ?? null,
          delivery_commitment: input.deliveryCommitment ?? null,
          additional_terms: input.additionalTerms ?? null,
          quote_pdf_path: input.quotePdfPath ?? null,
          quote_pdf_name: input.quotePdfName ?? null,
          quote_pdf_mime_type: input.quotePdfMimeType ?? null,
          quote_pdf_size: input.quotePdfSize ?? null,
          status,
          responded_at: status === 'Quoted' ? nowIso : null,
        })
        .select('*')
        .single();

      if (error || !qRow) {
        return { ok: false, error: error?.message || 'Unable to submit quotation request.' };
      }
      const quotation = mapRealtimeQuotationRow(qRow);

      let message: BusinessChatMessage | undefined;
      if (status !== 'Draft') {
        const msgId = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        const summary =
          status === 'Quoted'
            ? `Quotation submitted for ${quotation.materialName}: Rs. ${quotation.quotedPricePerUnit}/${quotation.unit}`
            : `Quotation requested for ${quotation.materialName} (${quotation.requiredQuantity} ${quotation.unit})`;
        const { data: msgRow } = await supabase
          .from('new_business_messages')
          .insert({
            id: msgId,
            conversation_id: input.conversationId,
            sender_id: session.userId,
            sender_role: actorRole,
            message_type: status === 'Quoted' ? 'quotation_response' : 'quotation_request',
            text: summary,
            content: summary,
            quotation_id: quotation.id,
            delivery_status: 'sent',
            timestamp: nowIso,
          })
          .select('*')
          .single();
        if (msgRow) {
          message = { ...mapRealtimeMessageRow(msgRow), quotation };
        }
      }

      return { ok: true, quotation, message };
    }

    return { ok: false, error: res.error || 'Unable to submit quotation request.' };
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

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      quotation?: BusinessChatQuotation;
      message?: BusinessChatMessage;
    }>('new-business-chat', {
      action: 'respond_quotation',
      quotationId,
      ...input,
    });
    if (res.ok) {
      return {
        ok: true,
        quotation: res.data?.quotation,
        message: res.data?.message,
      };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const { data: existing } = await supabase
        .from('new_business_chat_quotations')
        .select('*')
        .eq('id', quotationId)
        .maybeSingle();
      if (!existing) return { ok: false, error: 'Quotation not found.' };

      const check = validateQuotationTransition({
        currentStatus: normalizeQuotationStatus(existing.status),
        targetStatus: 'Quoted',
        actorRole: String(existing.supplier_user_id) === session.userId ? 'supplier' : 'manufacturer',
      });
      if (!check.ok) return { ok: false, error: check.error };

      const nowIso = new Date().toISOString();
      const { data: updated, error } = await supabase
        .from('new_business_chat_quotations')
        .update({
          quoted_price_per_unit: Number(input.quotedPricePerUnit),
          available_quantity: Number(input.availableQuantity),
          quoted_grade: input.quotedGrade ?? existing.required_grade,
          delivery_commitment: input.deliveryCommitment ?? null,
          additional_terms: input.additionalTerms ?? null,
          quote_pdf_path: input.quotePdfPath ?? null,
          quote_pdf_name: input.quotePdfName ?? null,
          quote_pdf_mime_type: input.quotePdfMimeType ?? null,
          quote_pdf_size: input.quotePdfSize ?? null,
          status: 'Quoted',
          responded_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', quotationId)
        .select('*')
        .single();

      if (error || !updated) {
        return { ok: false, error: error?.message || 'Unable to submit quotation response.' };
      }

      const quotation = mapRealtimeQuotationRow(updated);
      const msgId = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const summary = `Quoted Rs. ${quotation.quotedPricePerUnit}/${quotation.unit} for ${quotation.materialName} (${quotation.availableQuantity} ${quotation.unit} available)`;
      const { data: msgRow } = await supabase
        .from('new_business_messages')
        .insert({
          id: msgId,
          conversation_id: quotation.conversationId,
          sender_id: session.userId,
          sender_role: 'supplier',
          message_type: 'quotation_response',
          text: summary,
          content: summary,
          quotation_id: quotation.id,
          delivery_status: 'sent',
          timestamp: nowIso,
        })
        .select('*')
        .single();

      return {
        ok: true,
        quotation,
        message: msgRow ? { ...mapRealtimeMessageRow(msgRow), quotation } : undefined,
      };
    }

    return { ok: false, error: res.error || 'Unable to submit quotation response.' };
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

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      quotation?: BusinessChatQuotation;
      createdPurchaseOrderId?: string | null;
      message?: BusinessChatMessage;
    }>('new-business-chat', {
      action: 'update_quotation_status',
      quotationId,
      ...input,
    });
    if (res.ok) {
      return {
        ok: true,
        quotation: res.data?.quotation,
        createdPurchaseOrderId: res.data?.createdPurchaseOrderId ?? null,
        message: res.data?.message,
      };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const { data: existing } = await supabase
        .from('new_business_chat_quotations')
        .select('*')
        .eq('id', quotationId)
        .maybeSingle();
      if (!existing) return { ok: false, error: 'Quotation not found.' };

      const actorRole: ChatParticipantRole | null =
        String(existing.manufacturer_user_id) === session.userId
          ? 'manufacturer'
          : String(existing.supplier_user_id) === session.userId
          ? 'supplier'
          : null;
      if (!actorRole) return { ok: false, error: 'Forbidden.' };

      const check = validateQuotationTransition({
        currentStatus: normalizeQuotationStatus(existing.status),
        targetStatus: input.status,
        actorRole,
      });
      if (!check.ok) return { ok: false, error: check.error };

      const nowIso = new Date().toISOString();
      const { data: updated, error } = await supabase
        .from('new_business_chat_quotations')
        .update({
          status: input.status,
          decided_at: ['Accepted', 'Rejected'].includes(input.status) ? nowIso : existing.decided_at,
          updated_at: nowIso,
        })
        .eq('id', quotationId)
        .select('*')
        .single();

      if (error || !updated) {
        return { ok: false, error: error?.message || 'Unable to update quotation status.' };
      }
      const quotation = mapRealtimeQuotationRow(updated);
      return { ok: true, quotation, createdPurchaseOrderId: quotation.linkedPurchaseOrderId ?? null };
    }

    return { ok: false, error: res.error || 'Unable to update quotation status.' };
  }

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
