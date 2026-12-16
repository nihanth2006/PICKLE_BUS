export type ChatParticipantRole = 'manufacturer' | 'supplier';

export type ChatMessageType =
  | 'text'
  | 'image'
  | 'pdf'
  | 'quotation_request'
  | 'quotation_response'
  | 'payment_request'
  | 'system';

export type ChatDeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export type QuotationStatus =
  | 'Draft'
  | 'Sent'
  | 'Viewed'
  | 'Quoted'
  | 'Negotiating'
  | 'Accepted'
  | 'Rejected'
  | 'Expired';

export const QUOTATION_STATUSES: readonly QuotationStatus[] = [
  'Draft',
  'Sent',
  'Viewed',
  'Quoted',
  'Negotiating',
  'Accepted',
  'Rejected',
  'Expired',
] as const;

export const BUSINESS_CHAT_BUCKET = 'business-chat-attachments';

// Confirmed Phase 1 Limits: Images up to 10 MB, PDFs up to 25 MB
export const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_CHAT_PDF_BYTES = 25 * 1024 * 1024;
export const DEFAULT_CHAT_PAGE_SIZE = 30;
export const MAX_CHAT_PAGE_SIZE = 50;

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
export const ALLOWED_PDF_MIME_TYPES = new Set(['application/pdf']);

export interface BusinessChatQuotation {
  id: string;
  conversationId: string;
  requirementId?: string | null;
  manufacturerUserId: string;
  supplierUserId: string;
  materialName: string;
  requiredQuantity: number;
  unit: string;
  requiredGrade: string;
  expectedPrice?: number | null;
  purchaseDate?: string | null;
  expectedDeliveryDate?: string | null;
  additionalRequirements?: string | null;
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
  status: QuotationStatus;
  linkedPurchaseOrderId?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
  respondedAt?: string | null;
  decidedAt?: string | null;
}

export interface BusinessChatMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: ChatParticipantRole;
  messageType: ChatMessageType;
  text: string;
  content: string;
  attachmentPath?: string | null;
  attachmentName?: string | null;
  attachmentMimeType?: string | null;
  attachmentSize?: number | null;
  metadata?: Record<string, any>;
  quotationId?: string | null;
  quotation?: BusinessChatQuotation | null;
  deliveryStatus: ChatDeliveryStatus;
  timestamp: string;
  createdAtIso: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  clientTempId?: string;
}

export interface BusinessConversationRecord {
  id: string;
  manufacturerUserId: string;
  manufacturerName: string;
  manufacturerVerified?: boolean;
  supplierUserId: string;
  supplierName: string;
  supplierVerified?: boolean;
  requestId: string;
  isDirectChat?: boolean;
  ingredientName: string;
  requiredQuantity: number;
  unit: string;
  deliveryLocation: string;
  ingredientListingId?: string | null;
  requirementId?: string | null;
  desiredPurchaseDate?: string | null;
  desiredDeliveryDate?: string | null;
  godownName?: string | null;
  supplierCity?: string | null;
  supplierState?: string | null;
  conversationStatus: 'active' | 'archived';
  lastMessageId?: string | null;
  lastMessage?: string;
  lastMessagePreview?: string;
  lastMessageAt: string;
  updatedAt: string;
  createdAt?: string;
}

export interface ChatPaginationCursor {
  beforeCreatedAt: string;
  beforeId: string;
}

export interface AttachmentValidationResult {
  ok: boolean;
  kind?: 'image' | 'pdf';
  normalizedMime?: string;
  normalizedExt?: string;
  error?: string;
}

/**
 * Inspects actual binary magic bytes so spoofed file extensions (e.g., HTML/JS/EXE
 * renamed to .pdf or .jpg) are rejected before upload.
 */
export function detectBinaryFileKind(
  bytes: Uint8Array
): { kind: 'image' | 'pdf'; mime: string; ext: string } | null {
  if (!bytes || bytes.length < 5) return null;

  // PDF: "%PDF-" (25 50 44 46 2D)
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return { kind: 'pdf', mime: 'application/pdf', ext: 'pdf' };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { kind: 'image', mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { kind: 'image', mime: 'image/png', ext: 'png' };
  }

  // WEBP: "RIFF" + 4 bytes + "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { kind: 'image', mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

export function validateChatAttachmentUpload(input: {
  bytes: Uint8Array;
  fileName: string;
  mimeType?: string | null;
  expectedKind?: 'image' | 'pdf';
}): AttachmentValidationResult {
  const { bytes, fileName, expectedKind } = input;
  const declaredMime = String(input.mimeType ?? '').trim().toLowerCase();
  const extMatch = String(fileName ?? '')
    .trim()
    .toLowerCase()
    .match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';

  if (!bytes || bytes.length === 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }

  const detected = detectBinaryFileKind(bytes);
  if (!detected) {
    return {
      ok: false,
      error:
        'Unsupported or corrupted file content. Only valid JPG, JPEG, PNG, WEBP images and PDF documents are permitted.',
    };
  }

  if (expectedKind && detected.kind !== expectedKind) {
    return {
      ok: false,
      error:
        expectedKind === 'pdf'
          ? 'File content is not a valid PDF document.'
          : 'File content is not a valid JPG, PNG, or WEBP image.',
    };
  }

  if (detected.kind === 'pdf') {
    if (ext && ext !== 'pdf') {
      return { ok: false, error: 'PDF uploads must use the .pdf extension.' };
    }
    if (declaredMime && !ALLOWED_PDF_MIME_TYPES.has(declaredMime) && declaredMime !== 'application/octet-stream') {
      return { ok: false, error: `Invalid PDF MIME type: ${declaredMime}.` };
    }
    if (bytes.length > MAX_CHAT_PDF_BYTES) {
      return { ok: false, error: 'PDF file exceeds the 25 MB maximum upload limit.' };
    }
    return {
      ok: true,
      kind: 'pdf',
      normalizedMime: 'application/pdf',
      normalizedExt: 'pdf',
    };
  }

  // Image validation
  if (ext && !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return { ok: false, error: 'Only JPG, JPEG, PNG, and WEBP image extensions are allowed.' };
  }
  if (declaredMime && !ALLOWED_IMAGE_MIME_TYPES.has(declaredMime) && declaredMime !== 'application/octet-stream') {
    return { ok: false, error: `Invalid image MIME type: ${declaredMime}.` };
  }
  if (bytes.length > MAX_CHAT_IMAGE_BYTES) {
    return { ok: false, error: 'Image file exceeds the 10 MB maximum upload limit.' };
  }

  return {
    ok: true,
    kind: 'image',
    normalizedMime: detected.mime,
    normalizedExt: detected.ext,
  };
}

export function sanitizeStorageFileName(fileName: string, fallbackExt: string): string {
  const base = String(fileName ?? '')
    .trim()
    .replace(/[/\\]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
  if (!base || base === '.' || base === '..') {
    return `attachment.${fallbackExt}`;
  }
  return base;
}

export function buildChatAttachmentStoragePath(params: {
  conversationId: string;
  kind: 'image' | 'pdf';
  uniqueId: string;
  ext: string;
}): string {
  const safeConv = String(params.conversationId)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const folder = params.kind === 'pdf' ? 'documents' : 'images';
  const cleanId = String(params.uniqueId)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanExt = String(params.ext).trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  return `${safeConv}/${folder}/${cleanId}.${cleanExt}`;
}

export function formatFileSize(bytes?: number | null): string {
  const b = Number(bytes ?? 0);
  if (!Number.isFinite(b) || b <= 0) return '0 KB';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeQuotationStatus(raw: unknown): QuotationStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  const map: Record<string, QuotationStatus> = {
    draft: 'Draft',
    sent: 'Sent',
    viewed: 'Viewed',
    quoted: 'Quoted',
    negotiating: 'Negotiating',
    accepted: 'Accepted',
    rejected: 'Rejected',
    expired: 'Expired',
  };
  return map[s] ?? 'Sent';
}

export function validateQuotationTransition(input: {
  currentStatus: QuotationStatus;
  targetStatus: QuotationStatus;
  actorRole: ChatParticipantRole;
}): { ok: boolean; httpStatus: number; error?: string } {
  const { currentStatus, targetStatus, actorRole } = input;

  if (['Accepted', 'Rejected', 'Expired'].includes(currentStatus)) {
    return {
      ok: false,
      httpStatus: 409,
      error: `Quotation is already in final status "${currentStatus}" and cannot be changed.`,
    };
  }

  if (targetStatus === 'Viewed') {
    if (actorRole !== 'supplier') {
      return { ok: false, httpStatus: 403, error: 'Only the supplier marks a received quotation request as Viewed.' };
    }
    if (currentStatus !== 'Sent') {
      return { ok: false, httpStatus: 409, error: `Cannot mark quotation Viewed from "${currentStatus}".` };
    }
    return { ok: true, httpStatus: 200 };
  }

  if (targetStatus === 'Quoted') {
    if (actorRole !== 'supplier') {
      return { ok: false, httpStatus: 403, error: 'Only the supplier can submit a quotation price response.' };
    }
    if (!['Sent', 'Viewed', 'Quoted', 'Negotiating'].includes(currentStatus)) {
      return { ok: false, httpStatus: 409, error: `Cannot submit quote from status "${currentStatus}".` };
    }
    return { ok: true, httpStatus: 200 };
  }

  if (targetStatus === 'Negotiating') {
    if (!['Sent', 'Viewed', 'Quoted', 'Negotiating'].includes(currentStatus)) {
      return { ok: false, httpStatus: 409, error: `Cannot negotiate quotation from status "${currentStatus}".` };
    }
    return { ok: true, httpStatus: 200 };
  }

  if (targetStatus === 'Accepted') {
    if (actorRole !== 'manufacturer') {
      return { ok: false, httpStatus: 403, error: 'Only the manufacturer can accept a supplier quotation.' };
    }
    if (!['Quoted', 'Negotiating'].includes(currentStatus)) {
      return {
        ok: false,
        httpStatus: 409,
        error: 'Supplier must submit a quotation before the manufacturer can accept it.',
      };
    }
    return { ok: true, httpStatus: 200 };
  }

  if (targetStatus === 'Rejected') {
    return { ok: true, httpStatus: 200 };
  }

  if (targetStatus === 'Expired') {
    return { ok: true, httpStatus: 200 };
  }

  if (targetStatus === 'Sent' && currentStatus === 'Draft' && actorRole === 'manufacturer') {
    return { ok: true, httpStatus: 200 };
  }

  return {
    ok: false,
    httpStatus: 409,
    error: `Invalid quotation transition from "${currentStatus}" to "${targetStatus}".`,
  };
}

export function canParticipantAccessConversation(
  actorUserId: string,
  conv: { manufacturerUserId?: string; manufacturer_user_id?: string; supplierUserId?: string; supplier_user_id?: string }
): boolean {
  const actor = String(actorUserId ?? '').trim();
  if (!actor) return false;
  const mfg = String(conv.manufacturerUserId ?? conv.manufacturer_user_id ?? '').trim();
  const sup = String(conv.supplierUserId ?? conv.supplier_user_id ?? '').trim();
  return actor === mfg || actor === sup;
}

export function resolveParticipantRole(
  actorUserId: string,
  conv: { manufacturerUserId?: string; manufacturer_user_id?: string; supplierUserId?: string; supplier_user_id?: string }
): ChatParticipantRole | null {
  const actor = String(actorUserId ?? '').trim();
  const mfg = String(conv.manufacturerUserId ?? conv.manufacturer_user_id ?? '').trim();
  const sup = String(conv.supplierUserId ?? conv.supplier_user_id ?? '').trim();
  if (actor && actor === mfg) return 'manufacturer';
  if (actor && actor === sup) return 'supplier';
  return null;
}

export function buildConversationPreview(params: {
  messageType: ChatMessageType;
  content?: string | null;
  attachmentName?: string | null;
}): string {
  const cleanContent = String(params.content ?? '').trim();
  const cleanFile = String(params.attachmentName ?? '').trim();
  switch (params.messageType) {
    case 'image':
      return cleanContent
        ? `Photo: ${cleanContent}`
        : `Photo: ${cleanFile || 'Image attachment'}`;
    case 'pdf':
      return cleanFile ? `PDF: ${cleanFile}` : 'PDF document shared';
    case 'quotation_request':
      return cleanContent || 'Quotation request sent';
    case 'quotation_response':
      return cleanContent || 'Supplier quotation submitted';
    case 'payment_request':
      return cleanContent || 'Razorpay payment requested';
    case 'system':
      return cleanContent || 'Conversation updated';
    default:
      return cleanContent.slice(0, 160) || 'New message';
  }
}

/**
 * Merges paginated pages and realtime/optimistic messages deterministically
 * without duplicates, preserving chronological ascending order (createdAtIso, id).
 */
export function mergeAndDedupeMessages(
  existing: readonly BusinessChatMessageRecord[],
  incoming: readonly BusinessChatMessageRecord[]
): BusinessChatMessageRecord[] {
  const byId = new Map<string, BusinessChatMessageRecord>();

  for (const m of existing) {
    byId.set(m.id, m);
  }
  for (const m of incoming) {
    // Reconcile optimistic clientTempId if the server echoed back the confirmed row
    if (m.clientTempId && byId.has(m.clientTempId) && m.clientTempId !== m.id) {
      byId.delete(m.clientTempId);
    }
    byId.set(m.id, m);
  }

  return Array.from(byId.values()).sort((a, b) => {
    const tA = Date.parse(a.createdAtIso || '') || 0;
    const tB = Date.parse(b.createdAtIso || '') || 0;
    if (tA !== tB) return tA - tB;
    return a.id.localeCompare(b.id);
  });
}

export function extractOldestCursor(
  messages: readonly BusinessChatMessageRecord[]
): ChatPaginationCursor | null {
  if (messages.length === 0) return null;
  const oldest = messages[0];
  if (!oldest.createdAtIso || !oldest.id) return null;
  return {
    beforeCreatedAt: oldest.createdAtIso,
    beforeId: oldest.id,
  };
}
