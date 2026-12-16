import {
  authenticateRequestUser,
  handleCors,
  isIgnorableSchemaError,
  jsonResponse,
  parseJsonBody,
  UUID_REGEX,
} from "../_shared/newSupabaseAuth.ts";

const CHAT_BUCKET = "business-chat-attachments";
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

function formatClock(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function validateMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 4) return false;
  if (mimeType === "application/pdf") {
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  if (mimeType === "image/png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

function decodeBase64(b64: string): Uint8Array {
  const cleaned = b64.includes(",") ? b64.split(",").pop() || "" : b64;
  const bin = atob(cleaned);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sanitizeFileName(name: string): string {
  return (name || "attachment")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_")
    .slice(0, 120);
}

function mapQuotationRow(row: any) {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    requirementId: row.requirement_id ? String(row.requirement_id) : null,
    manufacturerUserId: String(row.manufacturer_user_id),
    supplierUserId: String(row.supplier_user_id),
    materialName: String(row.material_name ?? ""),
    requiredQuantity: Number(row.required_quantity ?? 0),
    unit: String(row.unit ?? "kg"),
    requiredGrade: String(row.required_grade ?? "Premium"),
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
    status: String(row.status ?? "requested"),
    linkedPurchaseOrderId: row.linked_purchase_order_id ? String(row.linked_purchase_order_id) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    respondedAt: row.responded_at ? String(row.responded_at) : null,
    decidedAt: row.decided_at ? String(row.decided_at) : null,
  };
}

function mapPaymentRequestRow(row: any) {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    purchaseOrderId: String(row.purchase_order_id),
    supplierUserId: String(row.supplier_user_id),
    supplierName: String(row.supplier_name ?? "Verified Supplier"),
    manufacturerUserId: String(row.manufacturer_user_id),
    manufacturerName: String(row.manufacturer_name ?? "Manufacturer Partner"),
    productName: String(row.product_name ?? "Raw Material"),
    quantity: Number(row.quantity ?? 0),
    unit: String(row.unit ?? "kg"),
    agreedAmountInr: Number(row.agreed_amount_inr ?? 0),
    amountPaise: Number(row.amount_paise ?? 0),
    currency: "INR",
    description: String(row.description ?? ""),
    remarks: row.remarks ? String(row.remarks) : null,
    razorpayMode: row.razorpay_mode === "live" ? "live" : "test",
    razorpayOrderId: String(row.razorpay_order_id ?? ""),
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
    razorpaySignatureVerified: Boolean(row.razorpay_signature_verified),
    razorpayQrCodeId: row.razorpay_qr_code_id ? String(row.razorpay_qr_code_id) : null,
    razorpayQrImageUrl: row.razorpay_qr_image_url ? String(row.razorpay_qr_image_url) : null,
    paymentMethod: row.payment_method ? String(row.payment_method) : null,
    status: String(row.status ?? "PAYMENT_REQUESTED"),
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
    chatMessageId: row.chat_message_id ? String(row.chat_message_id) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    paidAt: row.paid_at ? String(row.paid_at) : null,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapMessageRow(row: any, quotationMap?: Map<string, any>) {
  const createdIso = String(row.created_at ?? new Date().toISOString());
  const content = String(row.content ?? row.text ?? "");
  const qId = row.quotation_id ? String(row.quotation_id) : null;
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    senderId: String(row.sender_id),
    senderRole: row.sender_role === "supplier" ? "supplier" : "manufacturer",
    messageType:
      meta.cardType === "payment_request"
        ? "payment_request"
        : String(row.message_type ?? "text"),
    text: content,
    content,
    attachmentPath: row.attachment_path ? String(row.attachment_path) : null,
    attachmentName: row.attachment_name ? String(row.attachment_name) : null,
    attachmentMimeType: row.attachment_mime_type ? String(row.attachment_mime_type) : null,
    attachmentSize: row.attachment_size != null ? Number(row.attachment_size) : null,
    metadata: meta,
    quotationId: qId,
    quotation: qId && quotationMap ? quotationMap.get(qId) ?? null : null,
    deliveryStatus: String(row.delivery_status ?? "sent"),
    timestamp: formatClock(createdIso),
    createdAtIso: createdIso,
    editedAt: row.edited_at ? String(row.edited_at) : null,
    deletedAt: row.deleted_at ? String(row.deleted_at) : null,
  };
}

async function resolveParticipantNames(supabaseAdmin: any, userIds: string[]) {
  const unique = Array.from(new Set(userIds.filter((id) => UUID_REGEX.test(id))));
  const mfgMap = new Map<string, string>();
  const suppMap = new Map<string, string>();
  const fullMap = new Map<string, string>();
  if (unique.length === 0) return { mfgMap, suppMap, fullMap };

  const [mfgRes, suppRes, custRes] = await Promise.all([
    supabaseAdmin
      .from("manufacturer_profiles")
      .select("id, user_id, business_name, company_name")
      .or(`id.in.(${unique.join(",")}),user_id.in.(${unique.join(",")})`),
    supabaseAdmin
      .from("supplier_profiles")
      .select("id, user_id, business_name, organization_name")
      .or(`id.in.(${unique.join(",")}),user_id.in.(${unique.join(",")})`),
    supabaseAdmin
      .from("customer_profiles")
      .select("id, full_name")
      .in("id", unique),
  ]);

  for (const r of mfgRes.data ?? []) {
    const name = String(r.business_name || r.company_name || "").trim();
    if (!name) continue;
    if (r.id) mfgMap.set(String(r.id), name);
    if (r.user_id) mfgMap.set(String(r.user_id), name);
  }
  for (const r of suppRes.data ?? []) {
    const name = String(r.business_name || r.organization_name || "").trim();
    if (!name) continue;
    if (r.id) suppMap.set(String(r.id), name);
    if (r.user_id) suppMap.set(String(r.user_id), name);
  }
  for (const r of custRes.data ?? []) {
    const name = String(r.full_name || "").trim();
    if (r.id && name) fullMap.set(String(r.id), name);
  }
  return { mfgMap, suppMap, fullMap };
}

function mapConversationRow(
  row: any,
  names: { mfgMap: Map<string, string>; suppMap: Map<string, string>; fullMap: Map<string, string> },
  viewerId?: string
) {
  const mfgId = String(row.manufacturer_user_id);
  const suppId = String(row.supplier_user_id);
  const manufacturerName =
    names.mfgMap.get(mfgId) ||
    String(row.manufacturer_name ?? "").trim() ||
    names.fullMap.get(mfgId) ||
    "Manufacturer Partner";
  const supplierName =
    names.suppMap.get(suppId) ||
    String(row.supplier_name ?? "").trim() ||
    names.fullMap.get(suppId) ||
    "Verified Supplier";

  const isManufacturerViewer = viewerId === mfgId;
  const unreadCount = isManufacturerViewer
    ? Number(row.manufacturer_unread_count ?? 0)
    : Number(row.supplier_unread_count ?? 0);

  return {
    id: String(row.id),
    requestId: String(row.request_id ?? "DIRECT"),
    ingredientListingId: row.ingredient_listing_id ? String(row.ingredient_listing_id) : null,
    requirementId: row.requirement_id ? String(row.requirement_id) : null,
    isDirectChat: Boolean(row.is_direct_chat || String(row.request_id ?? "").toUpperCase() === "DIRECT"),
    manufacturerUserId: mfgId,
    supplierUserId: suppId,
    manufacturerName,
    supplierName,
    ingredientName: String(row.ingredient_name ?? "Business Inquiry"),
    requiredQuantity: Number(row.required_quantity ?? 0),
    unit: String(row.unit ?? "kg"),
    deliveryLocation: String(row.delivery_location ?? ""),
    desiredPurchaseDate: row.desired_purchase_date ? String(row.desired_purchase_date) : null,
    desiredDeliveryDate: row.desired_delivery_date ? String(row.desired_delivery_date) : null,
    godownName: row.godown_name ? String(row.godown_name) : null,
    supplierCity: row.supplier_city ? String(row.supplier_city) : null,
    supplierState: row.supplier_state ? String(row.supplier_state) : null,
    conversationStatus: String(row.conversation_status ?? "active") === "archived" ? "archived" : "active",
    lastMessageText: String(row.last_message_text ?? ""),
    lastMessageAt: String(row.last_message_at ?? row.updated_at ?? row.created_at ?? new Date().toISOString()),
    lastMessageSenderRole: row.last_message_sender_role ? String(row.last_message_sender_role) : null,
    unreadCount,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

async function ensureChatBucket(supabaseAdmin: any) {
  try {
    const { data } = await supabaseAdmin.storage.getBucket(CHAT_BUCKET);
    if (!data) {
      await supabaseAdmin.storage.createBucket(CHAT_BUCKET, {
        public: false,
        fileSizeLimit: MAX_UPLOAD_BYTES,
      });
    }
  } catch {
    try {
      await supabaseAdmin.storage.createBucket(CHAT_BUCKET, {
        public: false,
        fileSizeLimit: MAX_UPLOAD_BYTES,
      });
    } catch {
      // Ignore if bucket already exists
    }
  }
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth.response;
  const { user, supabaseAdmin } = auth;

  const url = new URL(req.url);
  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  const queryAction = (url.searchParams.get("action") ?? "").trim();

  // Binary upload path for upload_attachment
  if (queryAction === "upload_attachment" && !contentType.includes("application/json")) {
    try {
      const conversationId = (url.searchParams.get("conversationId") ?? "").trim();
      const rawFileName = (url.searchParams.get("fileName") ?? "attachment").trim();
      const mimeType = (url.searchParams.get("mimeType") ?? contentType.split(";")[0] ?? "").trim().toLowerCase();
      const sendAsMessage = url.searchParams.get("sendAsMessage") !== "false";
      const caption = (url.searchParams.get("caption") ?? "").trim();
      const clientTempId = (url.searchParams.get("clientTempId") ?? "").trim();

      if (!conversationId || !UUID_REGEX.test(conversationId)) {
        return jsonResponse({ ok: false, error: "Valid conversationId is required." }, 400);
      }
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        return jsonResponse({ ok: false, error: "Only JPG, PNG, WEBP, and PDF files are permitted." }, 400);
      }

      const { data: conv } = await supabaseAdmin
        .from("new_business_conversations")
        .select("*")
        .eq("id", conversationId)
        .maybeSingle();
      if (!conv) return jsonResponse({ ok: false, error: "Conversation not found." }, 404);
      if (conv.manufacturer_user_id !== user.id && conv.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden: you are not a participant." }, 403);
      }

      const buf = new Uint8Array(await req.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > MAX_UPLOAD_BYTES) {
        return jsonResponse({ ok: false, error: "Attachment must be between 1 byte and 10 MB." }, 400);
      }
      if (!validateMagicBytes(buf, mimeType)) {
        return jsonResponse({ ok: false, error: "File contents do not match declared MIME type." }, 400);
      }

      await ensureChatBucket(supabaseAdmin);
      const safeName = sanitizeFileName(rawFileName);
      const path = `${conversationId}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}_${safeName}`;
      const { error: upErr } = await supabaseAdmin.storage.from(CHAT_BUCKET).upload(path, buf, {
        contentType: mimeType,
        upsert: false,
      });
      if (upErr) return jsonResponse({ ok: false, error: upErr.message }, 500);

      const { data: signed } = await supabaseAdmin.storage
        .from(CHAT_BUCKET)
        .createSignedUrl(path, 3600);

      const kind = mimeType === "application/pdf" ? "pdf" : "image";
      const attachment = {
        path,
        name: safeName,
        mimeType,
        size: buf.byteLength,
        kind,
        signedUrl: signed?.signedUrl ?? null,
      };

      let createdMessage: any = undefined;
      if (sendAsMessage) {
        const senderRole = conv.manufacturer_user_id === user.id ? "manufacturer" : "supplier";
        const nowIso = new Date().toISOString();
        const text = caption || (kind === "pdf" ? `Sent PDF: ${safeName}` : `Sent image: ${safeName}`);
        const { data: msgRow, error: msgErr } = await supabaseAdmin
          .from("new_business_messages")
          .insert({
            conversation_id: conversationId,
            sender_id: user.id,
            sender_role: senderRole,
            message_type: kind,
            content: text,
            attachment_path: path,
            attachment_name: safeName,
            attachment_mime_type: mimeType,
            attachment_size: buf.byteLength,
            metadata: clientTempId ? { clientTempId } : {},
            delivery_status: "sent",
          })
          .select("*")
          .single();
        if (!msgErr && msgRow) {
          createdMessage = mapMessageRow(msgRow);
          const unreadPatch =
            senderRole === "manufacturer"
              ? { supplier_unread_count: Number(conv.supplier_unread_count ?? 0) + 1 }
              : { manufacturer_unread_count: Number(conv.manufacturer_unread_count ?? 0) + 1 };
          await supabaseAdmin
            .from("new_business_conversations")
            .update({
              last_message_text: text.slice(0, 240),
              last_message_at: nowIso,
              last_message_sender_role: senderRole,
              updated_at: nowIso,
              ...unreadPatch,
            })
            .eq("id", conversationId);
        }
      }

      return jsonResponse({ ok: true, attachment, message: createdMessage }, 201);
    } catch (err: any) {
      return jsonResponse({ ok: false, error: err?.message || "Attachment upload failed." }, 500);
    }
  }

  const body = await parseJsonBody(req);
  const action = String(body.action || queryAction || "").trim();

  try {
    if (action === "open_requests") {
      const [reqRes, respCheck] = await Promise.all([
        supabaseAdmin
          .from("manufacturer_open_requests")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200),
        supabaseAdmin.from("manufacturer_open_request_responses").select("id").limit(1),
      ]);
      const tableAvailable = !reqRes.error || !isIgnorableSchemaError(reqRes.error);
      const responsesTableAvailable = !respCheck.error || !isIgnorableSchemaError(respCheck.error);
      return jsonResponse({
        ok: true,
        tableAvailable,
        responsesTableAvailable,
        requests: tableAvailable && Array.isArray(reqRes.data) ? reqRes.data : [],
      });
    }

    if (action === "resolve_manufacturers") {
      const ids = Array.isArray(body.manufacturerIds)
        ? body.manufacturerIds
            .slice(0, 100)
            .map((x: any) => String(x || "").trim())
            .filter((x: string) => UUID_REGEX.test(x))
        : [];
      const manufacturers: Record<string, { companyName: string; fullName: string }> = {};
      if (ids.length > 0) {
        const [mpRes, cpRes] = await Promise.all([
          supabaseAdmin
            .from("manufacturer_profiles")
            .select("id, user_id, business_name, company_name")
            .or(`id.in.(${ids.join(",")}),user_id.in.(${ids.join(",")})`),
          supabaseAdmin.from("customer_profiles").select("id, full_name").in("id", ids),
        ]);
        const mpMap = new Map<string, string>();
        for (const r of mpRes.data ?? []) {
          const name = String(r.business_name || r.company_name || "").trim();
          if (r.id && name) mpMap.set(String(r.id), name);
          if (r.user_id && name) mpMap.set(String(r.user_id), name);
        }
        const cpMap = new Map<string, string>();
        for (const r of cpRes.data ?? []) {
          if (r.id && r.full_name) cpMap.set(String(r.id), String(r.full_name).trim());
        }
        for (const id of ids) {
          manufacturers[id] = {
            companyName: mpMap.get(id) ?? "",
            fullName: cpMap.get(id) ?? "",
          };
        }
      }
      return jsonResponse({ ok: true, manufacturers });
    }

    if (action === "suppliers_directory") {
      const search = String(body.search ?? "").trim().toLowerCase();
      const { data: rows, error } = await supabaseAdmin
        .from("supplier_profiles")
        .select("*")
        .limit(200);
      if (error && !isIgnorableSchemaError(error)) {
        return jsonResponse({ ok: false, error: error.message }, 500);
      }
      const list = (rows ?? [])
        .map((r: any) => ({
          supplierUserId: String(r.user_id || r.id),
          businessName: String(r.business_name || r.organization_name || "Verified Supplier").trim(),
          contactPerson: String(r.contact_person || r.owner_name || "").trim(),
          city: String(r.city || r.district || "").trim(),
          state: String(r.state || "").trim(),
          supplierType: String(r.supplier_type || "FPO / Raw Material Supplier").trim(),
          verified: r.verified !== false,
        }))
        .filter((s: any) => s.supplierUserId !== user.id)
        .filter((s: any) => {
          if (!search) return true;
          return (
            s.businessName.toLowerCase().includes(search) ||
            s.city.toLowerCase().includes(search) ||
            s.state.toLowerCase().includes(search) ||
            s.supplierType.toLowerCase().includes(search)
          );
        });
      return jsonResponse({ ok: true, suppliers: list });
    }

    if (action === "list_conversations") {
      const role = body.role === "supplier" ? "supplier" : "manufacturer";
      const status = body.status === "archived" ? "archived" : "active";
      const col = role === "manufacturer" ? "manufacturer_user_id" : "supplier_user_id";

      let query = supabaseAdmin
        .from("new_business_conversations")
        .select("*")
        .eq(col, user.id)
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .limit(100);

      if (status === "archived") {
        query = query.eq("conversation_status", "archived");
      } else {
        query = query.or("conversation_status.is.null,conversation_status.neq.archived");
      }

      const { data: rows, error } = await query;
      if (error) {
        if (isIgnorableSchemaError(error)) return jsonResponse({ ok: true, conversations: [] });
        return jsonResponse({ ok: false, error: error.message }, 500);
      }

      const list = rows ?? [];
      const userIds: string[] = [];
      for (const r of list) {
        if (r.manufacturer_user_id) userIds.push(String(r.manufacturer_user_id));
        if (r.supplier_user_id) userIds.push(String(r.supplier_user_id));
      }
      const names = await resolveParticipantNames(supabaseAdmin, userIds);
      const conversations = list.map((r: any) => mapConversationRow(r, names, user.id));
      return jsonResponse({ ok: true, conversations });
    }

    if (action === "open_conversation") {
      const isDirectChat = Boolean(body.isDirectChat) || String(body.requestId ?? "").toUpperCase() === "DIRECT";
      const requestId = isDirectChat ? "DIRECT" : String(body.requestId ?? "DIRECT").trim() || "DIRECT";
      const ingredientListingId = body.ingredientListingId && UUID_REGEX.test(String(body.ingredientListingId))
        ? String(body.ingredientListingId)
        : null;
      const requirementId = body.requirementId && UUID_REGEX.test(String(body.requirementId))
        ? String(body.requirementId)
        : null;

      let manufacturerUserId = UUID_REGEX.test(String(body.manufacturerUserId ?? ""))
        ? String(body.manufacturerUserId)
        : "";
      let supplierUserId = UUID_REGEX.test(String(body.supplierUserId ?? ""))
        ? String(body.supplierUserId)
        : "";

      if (!manufacturerUserId && supplierUserId && supplierUserId !== user.id) {
        manufacturerUserId = user.id;
      } else if (!supplierUserId && manufacturerUserId && manufacturerUserId !== user.id) {
        supplierUserId = user.id;
      }

      if (!manufacturerUserId || !supplierUserId) {
        return jsonResponse({ ok: false, error: "Both manufacturerUserId and supplierUserId are required." }, 400);
      }
      if (manufacturerUserId !== user.id && supplierUserId !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden: caller must be a participant." }, 403);
      }
      if (manufacturerUserId === supplierUserId) {
        return jsonResponse({ ok: false, error: "Cannot open a business conversation with yourself." }, 400);
      }

      // Bind Open Request conversations strictly to the authoritative manufacturer who created the request
      if (!isDirectChat && UUID_REGEX.test(requestId)) {
        const { data: openReq } = await supabaseAdmin
          .from("manufacturer_open_requests")
          .select("id, manufacturer_user_id")
          .eq("id", requestId)
          .maybeSingle();
        if (openReq && openReq.manufacturer_user_id && String(openReq.manufacturer_user_id) !== manufacturerUserId) {
          return jsonResponse(
            { ok: false, error: "Forbidden: Open Request belongs to a different manufacturer." },
            403
          );
        }
      }

      let existingQuery = supabaseAdmin
        .from("new_business_conversations")
        .select("*")
        .eq("manufacturer_user_id", manufacturerUserId)
        .eq("supplier_user_id", supplierUserId);

      if (ingredientListingId) {
        existingQuery = existingQuery.eq("ingredient_listing_id", ingredientListingId);
      } else if (requirementId) {
        existingQuery = existingQuery.eq("requirement_id", requirementId);
      } else {
        existingQuery = existingQuery.eq("request_id", requestId);
      }

      const { data: existingList } = await existingQuery.order("updated_at", { ascending: false }).limit(1);
      const existing = existingList?.[0] ?? null;

      const names = await resolveParticipantNames(supabaseAdmin, [manufacturerUserId, supplierUserId]);

      if (existing) {
        if (existing.conversation_status === "archived") {
          await supabaseAdmin
            .from("new_business_conversations")
            .update({ conversation_status: "active", updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          existing.conversation_status = "active";
        }
        return jsonResponse({ ok: true, conversation: mapConversationRow(existing, names, user.id) });
      }

      const nowIso = new Date().toISOString();
      const insertPayload: Record<string, any> = {
        request_id: requestId,
        ingredient_listing_id: ingredientListingId,
        requirement_id: requirementId,
        is_direct_chat: isDirectChat,
        manufacturer_user_id: manufacturerUserId,
        supplier_user_id: supplierUserId,
        manufacturer_name: names.mfgMap.get(manufacturerUserId) || names.fullMap.get(manufacturerUserId) || "Manufacturer Partner",
        supplier_name: names.suppMap.get(supplierUserId) || names.fullMap.get(supplierUserId) || "Verified Supplier",
        ingredient_name: String(body.ingredientName ?? (isDirectChat ? "Direct Business Inquiry" : "Raw Ingredient")),
        required_quantity: Number(body.requiredQuantity ?? 0) || 0,
        unit: String(body.unit ?? "kg"),
        delivery_location: String(body.deliveryLocation ?? ""),
        desired_purchase_date: body.desiredPurchaseDate || null,
        desired_delivery_date: body.desiredDeliveryDate || null,
        godown_name: body.godownName || null,
        supplier_city: body.supplierCity || null,
        supplier_state: body.supplierState || null,
        conversation_status: "active",
        last_message_text: "",
        last_message_at: nowIso,
      };

      const { data: created, error: createErr } = await supabaseAdmin
        .from("new_business_conversations")
        .insert(insertPayload)
        .select("*")
        .single();
      if (createErr || !created) {
        return jsonResponse({ ok: false, error: createErr?.message || "Failed to create conversation." }, 500);
      }

      return jsonResponse({ ok: true, conversation: mapConversationRow(created, names, user.id) }, 201);
    }

    if (action === "archive_conversation") {
      const conversationId = String(body.conversationId ?? "").trim();
      const archived = Boolean(body.archived);
      if (!UUID_REGEX.test(conversationId)) {
        return jsonResponse({ ok: false, error: "Valid conversationId is required." }, 400);
      }
      const { data: conv } = await supabaseAdmin
        .from("new_business_conversations")
        .select("id, manufacturer_user_id, supplier_user_id")
        .eq("id", conversationId)
        .maybeSingle();
      if (!conv) return jsonResponse({ ok: false, error: "Conversation not found." }, 404);
      if (conv.manufacturer_user_id !== user.id && conv.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }
      const conversationStatus = archived ? "archived" : "active";
      const { error } = await supabaseAdmin
        .from("new_business_conversations")
        .update({ conversation_status: conversationStatus, updated_at: new Date().toISOString() })
        .eq("id", conversationId);
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      return jsonResponse({ ok: true, conversationStatus });
    }

    if (action === "list_messages") {
      const conversationId = String(body.conversationId ?? "").trim();
      const limit = Math.min(100, Math.max(10, Number(body.limit ?? 40) || 40));
      const beforeCreatedAt = body.beforeCreatedAt ? String(body.beforeCreatedAt) : null;

      if (!UUID_REGEX.test(conversationId)) {
        return jsonResponse({ ok: false, error: "Valid conversationId is required." }, 400);
      }
      const { data: conv } = await supabaseAdmin
        .from("new_business_conversations")
        .select("*")
        .eq("id", conversationId)
        .maybeSingle();
      if (!conv) return jsonResponse({ ok: false, error: "Conversation not found." }, 404);
      if (conv.manufacturer_user_id !== user.id && conv.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden: private conversation." }, 403);
      }

      let msgQuery = supabaseAdmin
        .from("new_business_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(limit + 1);

      if (beforeCreatedAt) {
        msgQuery = msgQuery.lt("created_at", beforeCreatedAt);
      }

      const [msgRes, quotRes, payRes, names] = await Promise.all([
        msgQuery,
        supabaseAdmin
          .from("new_business_chat_quotations")
          .select("*")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: false }),
        supabaseAdmin
          .from("new_supplier_payment_requests")
          .select("*")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: false }),
        resolveParticipantNames(supabaseAdmin, [
          String(conv.manufacturer_user_id),
          String(conv.supplier_user_id),
        ]),
      ]);

      if (msgRes.error) return jsonResponse({ ok: false, error: msgRes.error.message }, 500);

      const rawMsgs = msgRes.data ?? [];
      const hasMore = rawMsgs.length > limit;
      const sliced = hasMore ? rawMsgs.slice(0, limit) : rawMsgs;
      const chronological = [...sliced].reverse();

      const quotations = (quotRes.data ?? []).map(mapQuotationRow);
      const qMap = new Map<string, any>();
      for (const q of quotations) qMap.set(q.id, q);

      const messages = chronological.map((m: any) => mapMessageRow(m, qMap));
      const paymentRequests =
        payRes.error && isIgnorableSchemaError(payRes.error)
          ? []
          : (payRes.data ?? []).map(mapPaymentRequestRow);

      // Reset viewer unread count when reading latest page
      if (!beforeCreatedAt) {
        const patch =
          conv.manufacturer_user_id === user.id
            ? { manufacturer_unread_count: 0 }
            : { supplier_unread_count: 0 };
        await supabaseAdmin
          .from("new_business_conversations")
          .update(patch)
          .eq("id", conversationId);
      }

      const oldest = chronological[0];
      return jsonResponse({
        ok: true,
        conversation: mapConversationRow(conv, names, user.id),
        messages,
        quotations,
        paymentRequests,
        pagination: {
          hasMore,
          nextCursor:
            hasMore && oldest
              ? { beforeCreatedAt: String(oldest.created_at), beforeId: String(oldest.id) }
              : null,
        },
      });
    }

    if (action === "send_message") {
      const conversationId = String(body.conversationId ?? "").trim();
      const text = String(body.text ?? "").trim().slice(0, 4000);
      const rawMessageType = String(body.messageType ?? "text").trim().toLowerCase() || "text";
      const allowedMsgTypes = new Set([
        "text",
        "image",
        "pdf",
        "quotation_request",
        "quotation_response",
        "payment_request",
        "system",
      ]);
      const messageType = allowedMsgTypes.has(rawMessageType) ? rawMessageType : "text";
      if (!UUID_REGEX.test(conversationId)) {
        return jsonResponse({ ok: false, error: "Valid conversationId is required." }, 400);
      }
      if (!text) return jsonResponse({ ok: false, error: "Message text cannot be empty." }, 400);

      const { data: conv } = await supabaseAdmin
        .from("new_business_conversations")
        .select("*")
        .eq("id", conversationId)
        .maybeSingle();
      if (!conv) return jsonResponse({ ok: false, error: "Conversation not found." }, 404);
      if (conv.manufacturer_user_id !== user.id && conv.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }

      const senderRole = conv.manufacturer_user_id === user.id ? "manufacturer" : "supplier";
      const metadata =
        body.metadata && typeof body.metadata === "object"
          ? { ...body.metadata, ...(body.clientTempId ? { clientTempId: body.clientTempId } : {}) }
          : body.clientTempId
          ? { clientTempId: body.clientTempId }
          : {};

      const { data: msgRow, error: msgErr } = await supabaseAdmin
        .from("new_business_messages")
        .insert({
          conversation_id: conversationId,
          sender_id: user.id,
          sender_role: senderRole,
          message_type: messageType,
          content: text,
          metadata,
          delivery_status: "sent",
        })
        .select("*")
        .single();
      if (msgErr || !msgRow) {
        return jsonResponse({ ok: false, error: msgErr?.message || "Failed to send message." }, 500);
      }

      const nowIso = new Date().toISOString();
      const unreadPatch =
        senderRole === "manufacturer"
          ? { supplier_unread_count: Number(conv.supplier_unread_count ?? 0) + 1 }
          : { manufacturer_unread_count: Number(conv.manufacturer_unread_count ?? 0) + 1 };

      await supabaseAdmin
        .from("new_business_conversations")
        .update({
          last_message_text: text.slice(0, 240),
          last_message_at: nowIso,
          last_message_sender_role: senderRole,
          updated_at: nowIso,
          ...unreadPatch,
        })
        .eq("id", conversationId);

      const counterpartyId =
        senderRole === "manufacturer" ? conv.supplier_user_id : conv.manufacturer_user_id;
      try {
        await supabaseAdmin.from("notifications").insert({
          user_id: counterpartyId,
          title: `New Business Chat message (${conv.ingredient_name || "Inquiry"})`,
          message: text.slice(0, 180),
          type: "business_chat",
          read: false,
        });
      } catch {
        // Non-blocking notification
      }

      return jsonResponse({ ok: true, message: mapMessageRow(msgRow) }, 201);
    }

    if (action === "upload_attachment") {
      // JSON base64 fallback path
      const conversationId = String(body.conversationId ?? "").trim();
      const fileName = String(body.fileName ?? "attachment").trim();
      const mimeType = String(body.mimeType ?? "").trim().toLowerCase();
      const fileBase64 = String(body.fileBase64 ?? "");
      const sendAsMessage = body.sendAsMessage !== false;
      const caption = String(body.caption ?? "").trim();

      if (!UUID_REGEX.test(conversationId) || !ALLOWED_MIME_TYPES.has(mimeType) || !fileBase64) {
        return jsonResponse({ ok: false, error: "Invalid attachment upload payload." }, 400);
      }
      const { data: conv } = await supabaseAdmin
        .from("new_business_conversations")
        .select("*")
        .eq("id", conversationId)
        .maybeSingle();
      if (!conv) return jsonResponse({ ok: false, error: "Conversation not found." }, 404);
      if (conv.manufacturer_user_id !== user.id && conv.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }

      const bytes = decodeBase64(fileBase64);
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_BYTES || !validateMagicBytes(bytes, mimeType)) {
        return jsonResponse({ ok: false, error: "Invalid or oversized file." }, 400);
      }

      await ensureChatBucket(supabaseAdmin);
      const safeName = sanitizeFileName(fileName);
      const path = `${conversationId}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}_${safeName}`;
      const { error: upErr } = await supabaseAdmin.storage.from(CHAT_BUCKET).upload(path, bytes, {
        contentType: mimeType,
        upsert: false,
      });
      if (upErr) return jsonResponse({ ok: false, error: upErr.message }, 500);

      const { data: signed } = await supabaseAdmin.storage.from(CHAT_BUCKET).createSignedUrl(path, 3600);
      const kind = mimeType === "application/pdf" ? "pdf" : "image";
      const attachment = {
        path,
        name: safeName,
        mimeType,
        size: bytes.byteLength,
        kind,
        signedUrl: signed?.signedUrl ?? null,
      };

      let message: any = undefined;
      if (sendAsMessage) {
        const senderRole = conv.manufacturer_user_id === user.id ? "manufacturer" : "supplier";
        const text = caption || (kind === "pdf" ? `Sent PDF: ${safeName}` : `Sent image: ${safeName}`);
        const { data: msgRow } = await supabaseAdmin
          .from("new_business_messages")
          .insert({
            conversation_id: conversationId,
            sender_id: user.id,
            sender_role: senderRole,
            message_type: kind,
            content: text,
            attachment_path: path,
            attachment_name: safeName,
            attachment_mime_type: mimeType,
            attachment_size: bytes.byteLength,
            delivery_status: "sent",
          })
          .select("*")
          .single();
        if (msgRow) {
          message = mapMessageRow(msgRow);
          const nowIso = new Date().toISOString();
          const unreadPatch =
            senderRole === "manufacturer"
              ? { supplier_unread_count: Number(conv.supplier_unread_count ?? 0) + 1 }
              : { manufacturer_unread_count: Number(conv.manufacturer_unread_count ?? 0) + 1 };
          await supabaseAdmin
            .from("new_business_conversations")
            .update({
              last_message_text: text.slice(0, 240),
              last_message_at: nowIso,
              last_message_sender_role: senderRole,
              updated_at: nowIso,
              ...unreadPatch,
            })
            .eq("id", conversationId);
        }
      }

      return jsonResponse({ ok: true, attachment, message }, 201);
    }

    if (action === "signed_url") {
      const conversationId = String(body.conversationId ?? "").trim();
      const attachmentPath = String(body.attachmentPath ?? "").trim();
      const downloadName = body.downloadName ? String(body.downloadName).trim() : undefined;
      if (!UUID_REGEX.test(conversationId) || !attachmentPath) {
        return jsonResponse({ ok: false, error: "conversationId and attachmentPath are required." }, 400);
      }
      if (
        !attachmentPath.startsWith(`${conversationId}/`) ||
        attachmentPath.includes("..") ||
        attachmentPath.includes("\\") ||
        /[\x00-\x1f]/.test(attachmentPath)
      ) {
        return jsonResponse({ ok: false, error: "Attachment path does not belong to this conversation." }, 403);
      }
      const { data: conv } = await supabaseAdmin
        .from("new_business_conversations")
        .select("id, manufacturer_user_id, supplier_user_id")
        .eq("id", conversationId)
        .maybeSingle();
      if (!conv) return jsonResponse({ ok: false, error: "Conversation not found." }, 404);
      if (conv.manufacturer_user_id !== user.id && conv.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }

      const { data: signed, error: signErr } = await supabaseAdmin.storage
        .from(CHAT_BUCKET)
        .createSignedUrl(attachmentPath, 3600, downloadName ? { download: downloadName } : undefined);
      if (signErr || !signed?.signedUrl) {
        return jsonResponse({ ok: false, error: signErr?.message || "Unable to create signed URL." }, 500);
      }
      return jsonResponse({ ok: true, signedUrl: signed.signedUrl });
    }

    if (action === "list_quotations") {
      const conversationId = String(body.conversationId ?? "").trim();
      if (!UUID_REGEX.test(conversationId)) {
        return jsonResponse({ ok: false, error: "Valid conversationId is required." }, 400);
      }
      const { data: conv } = await supabaseAdmin
        .from("new_business_conversations")
        .select("id, manufacturer_user_id, supplier_user_id")
        .eq("id", conversationId)
        .maybeSingle();
      if (!conv) return jsonResponse({ ok: false, error: "Conversation not found." }, 404);
      if (conv.manufacturer_user_id !== user.id && conv.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }
      const { data: rows, error } = await supabaseAdmin
        .from("new_business_chat_quotations")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false });
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      return jsonResponse({ ok: true, quotations: (rows ?? []).map(mapQuotationRow) });
    }

    if (action === "create_quotation") {
      const conversationId = String(body.conversationId ?? "").trim();
      const materialName = String(body.materialName ?? "").trim();
      const requiredQuantity = Number(body.requiredQuantity ?? 0);
      if (!UUID_REGEX.test(conversationId) || !materialName || requiredQuantity <= 0) {
        return jsonResponse({ ok: false, error: "conversationId, materialName, and positive requiredQuantity are required." }, 400);
      }
      const { data: conv } = await supabaseAdmin
        .from("new_business_conversations")
        .select("*")
        .eq("id", conversationId)
        .maybeSingle();
      if (!conv) return jsonResponse({ ok: false, error: "Conversation not found." }, 404);
      if (conv.manufacturer_user_id !== user.id && conv.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }

      const senderRole = conv.manufacturer_user_id === user.id ? "manufacturer" : "supplier";
      const isDirectQuote = senderRole === "supplier" && Number(body.quotedPricePerUnit ?? 0) > 0;
      const status = body.asDraft ? "draft" : isDirectQuote ? "quoted" : "requested";

      const { data: qRow, error: qErr } = await supabaseAdmin
        .from("new_business_chat_quotations")
        .insert({
          conversation_id: conversationId,
          requirement_id: conv.requirement_id || null,
          manufacturer_user_id: conv.manufacturer_user_id,
          supplier_user_id: conv.supplier_user_id,
          material_name: materialName,
          required_quantity: requiredQuantity,
          unit: String(body.unit ?? "kg"),
          required_grade: String(body.requiredGrade ?? "Premium"),
          expected_price: body.expectedPrice != null ? Number(body.expectedPrice) : null,
          purchase_date: body.purchaseDate || null,
          expected_delivery_date: body.expectedDeliveryDate || null,
          additional_requirements: body.additionalRequirements || null,
          spec_attachment_path: body.specAttachmentPath || null,
          spec_attachment_name: body.specAttachmentName || null,
          spec_attachment_mime_type: body.specAttachmentMimeType || null,
          spec_attachment_size: body.specAttachmentSize ?? null,
          quoted_price_per_unit: isDirectQuote ? Number(body.quotedPricePerUnit) : null,
          available_quantity: isDirectQuote ? Number(body.availableQuantity ?? requiredQuantity) : null,
          quoted_grade: body.quotedGrade || null,
          delivery_commitment: body.deliveryCommitment || null,
          additional_terms: body.additionalTerms || null,
          quote_pdf_path: body.quotePdfPath || null,
          quote_pdf_name: body.quotePdfName || null,
          quote_pdf_mime_type: body.quotePdfMimeType || null,
          quote_pdf_size: body.quotePdfSize ?? null,
          status,
          responded_at: isDirectQuote ? new Date().toISOString() : null,
        })
        .select("*")
        .single();
      if (qErr || !qRow) {
        return jsonResponse({ ok: false, error: qErr?.message || "Unable to create quotation." }, 500);
      }

      const mappedQuotation = mapQuotationRow(qRow);
      const qMap = new Map([[mappedQuotation.id, mappedQuotation]]);
      const summaryText = isDirectQuote
        ? `Quotation submitted: ${materialName} (${requiredQuantity} ${mappedQuotation.unit}) @ ₹${mappedQuotation.quotedPricePerUnit}/${mappedQuotation.unit}`
        : `Quotation requested: ${materialName} (${requiredQuantity} ${mappedQuotation.unit})`;

      const { data: msgRow } = await supabaseAdmin
        .from("new_business_messages")
        .insert({
          conversation_id: conversationId,
          sender_id: user.id,
          sender_role: senderRole,
          message_type: isDirectQuote ? "quotation_response" : "quotation_request",
          content: summaryText,
          quotation_id: qRow.id,
          delivery_status: "sent",
        })
        .select("*")
        .single();

      const nowIso = new Date().toISOString();
      await supabaseAdmin
        .from("new_business_conversations")
        .update({
          last_message_text: summaryText.slice(0, 240),
          last_message_at: nowIso,
          last_message_sender_role: senderRole,
          updated_at: nowIso,
        })
        .eq("id", conversationId);

      return jsonResponse(
        {
          ok: true,
          quotation: mappedQuotation,
          message: msgRow ? mapMessageRow(msgRow, qMap) : undefined,
        },
        201
      );
    }

    if (action === "respond_quotation") {
      const quotationId = String(body.quotationId ?? "").trim();
      const quotedPricePerUnit = Number(body.quotedPricePerUnit ?? 0);
      const availableQuantity = Number(body.availableQuantity ?? 0);
      if (!UUID_REGEX.test(quotationId) || quotedPricePerUnit <= 0 || availableQuantity <= 0) {
        return jsonResponse({ ok: false, error: "Valid quotationId, quotedPricePerUnit, and availableQuantity are required." }, 400);
      }
      const { data: q } = await supabaseAdmin
        .from("new_business_chat_quotations")
        .select("*")
        .eq("id", quotationId)
        .maybeSingle();
      if (!q) return jsonResponse({ ok: false, error: "Quotation not found." }, 404);
      if (q.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Only the assigned supplier can respond to this quotation." }, 403);
      }

      const nowIso = new Date().toISOString();
      const { data: updated, error: updErr } = await supabaseAdmin
        .from("new_business_chat_quotations")
        .update({
          quoted_price_per_unit: quotedPricePerUnit,
          available_quantity: availableQuantity,
          quoted_grade: body.quotedGrade || q.required_grade,
          delivery_commitment: body.deliveryCommitment || null,
          additional_terms: body.additionalTerms || null,
          quote_pdf_path: body.quotePdfPath || null,
          quote_pdf_name: body.quotePdfName || null,
          quote_pdf_mime_type: body.quotePdfMimeType || null,
          quote_pdf_size: body.quotePdfSize ?? null,
          status: "quoted",
          responded_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", quotationId)
        .select("*")
        .single();
      if (updErr || !updated) {
        return jsonResponse({ ok: false, error: updErr?.message || "Unable to update quotation." }, 500);
      }

      const mappedQuotation = mapQuotationRow(updated);
      const qMap = new Map([[mappedQuotation.id, mappedQuotation]]);
      const text = `Supplier quoted ₹${quotedPricePerUnit}/${mappedQuotation.unit} for ${availableQuantity} ${mappedQuotation.unit} of ${mappedQuotation.materialName}.`;

      const { data: msgRow } = await supabaseAdmin
        .from("new_business_messages")
        .insert({
          conversation_id: q.conversation_id,
          sender_id: user.id,
          sender_role: "supplier",
          message_type: "quotation_response",
          content: text,
          quotation_id: quotationId,
          delivery_status: "sent",
        })
        .select("*")
        .single();

      await supabaseAdmin
        .from("new_business_conversations")
        .update({
          last_message_text: text.slice(0, 240),
          last_message_at: nowIso,
          last_message_sender_role: "supplier",
          updated_at: nowIso,
        })
        .eq("id", q.conversation_id);

      return jsonResponse({
        ok: true,
        quotation: mappedQuotation,
        message: msgRow ? mapMessageRow(msgRow, qMap) : undefined,
      });
    }

    if (action === "update_quotation_status") {
      const quotationId = String(body.quotationId ?? "").trim();
      const status = String(body.status ?? "").trim().toLowerCase();
      const createPurchaseOrder = Boolean(body.createPurchaseOrder);
      const note = String(body.note ?? "").trim();

      const allowedStatuses = new Set(["accepted", "rejected", "cancelled", "requested", "quoted", "draft"]);
      if (!UUID_REGEX.test(quotationId) || !allowedStatuses.has(status)) {
        return jsonResponse({ ok: false, error: "Valid quotationId and allowed status are required." }, 400);
      }
      const { data: q } = await supabaseAdmin
        .from("new_business_chat_quotations")
        .select("*")
        .eq("id", quotationId)
        .maybeSingle();
      if (!q) return jsonResponse({ ok: false, error: "Quotation not found." }, 404);
      if (q.manufacturer_user_id !== user.id && q.supplier_user_id !== user.id) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }
      if ((status === "accepted" || createPurchaseOrder) && q.manufacturer_user_id !== user.id) {
        return jsonResponse(
          { ok: false, error: "Forbidden: only the manufacturer may accept a quotation or create a purchase order." },
          403
        );
      }

      const nowIso = new Date().toISOString();
      let linkedPoId: string | null = q.linked_purchase_order_id ? String(q.linked_purchase_order_id) : null;

      if (status === "accepted" && createPurchaseOrder && !linkedPoId) {
        const names = await resolveParticipantNames(supabaseAdmin, [
          String(q.manufacturer_user_id),
          String(q.supplier_user_id),
        ]);
        const qty = Number(q.available_quantity ?? q.required_quantity ?? 0);
        const price = Number(q.quoted_price_per_unit ?? q.expected_price ?? 0);
        const totalValue = Number((qty * price).toFixed(2));
        const poCode = `PO-${nowIso.slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

        const { data: poRow } = await supabaseAdmin
          .from("purchase_orders")
          .insert({
            id: poCode,
            owner_id: q.manufacturer_user_id,
            fpo_id: q.supplier_user_id,
            supplier_user_id: q.supplier_user_id,
            fpo_name: names.suppMap.get(String(q.supplier_user_id)) || "Verified Supplier",
            manufacturer_name: names.mfgMap.get(String(q.manufacturer_user_id)) || "Manufacturer Partner",
            ingredient_name: q.material_name,
            quality_grade: q.quoted_grade || q.required_grade || "Grade A",
            quantity_kg: qty,
            unit: q.unit || "kg",
            price_per_kg: price,
            total_value: totalValue,
            expected_delivery_date: q.expected_delivery_date || nowIso.slice(0, 10),
            delivery_address: "Plant Warehouse",
            payment_terms: q.additional_terms || "Net 30",
            status: "CONFIRMED",
          })
          .select("id")
          .maybeSingle();

        if (poRow?.id) linkedPoId = String(poRow.id);
      }

      const { data: updated, error: updErr } = await supabaseAdmin
        .from("new_business_chat_quotations")
        .update({
          status,
          linked_purchase_order_id: linkedPoId,
          decided_at: ["accepted", "rejected", "cancelled"].includes(status) ? nowIso : q.decided_at,
          updated_at: nowIso,
        })
        .eq("id", quotationId)
        .select("*")
        .single();
      if (updErr || !updated) {
        return jsonResponse({ ok: false, error: updErr?.message || "Unable to update quotation status." }, 500);
      }

      const mappedQuotation = mapQuotationRow(updated);
      const qMap = new Map([[mappedQuotation.id, mappedQuotation]]);
      const senderRole = q.manufacturer_user_id === user.id ? "manufacturer" : "supplier";
      const statusText = `Quotation ${status.toUpperCase()}${linkedPoId ? ` • Linked PO ${linkedPoId}` : ""}${note ? ` — ${note}` : ""}`;

      const { data: msgRow } = await supabaseAdmin
        .from("new_business_messages")
        .insert({
          conversation_id: q.conversation_id,
          sender_id: user.id,
          sender_role: senderRole,
          message_type: "system",
          content: statusText,
          quotation_id: quotationId,
          delivery_status: "sent",
        })
        .select("*")
        .single();

      await supabaseAdmin
        .from("new_business_conversations")
        .update({
          last_message_text: statusText.slice(0, 240),
          last_message_at: nowIso,
          last_message_sender_role: senderRole,
          updated_at: nowIso,
        })
        .eq("id", q.conversation_id);

      return jsonResponse({
        ok: true,
        quotation: mappedQuotation,
        createdPurchaseOrderId: linkedPoId,
        message: msgRow ? mapMessageRow(msgRow, qMap) : undefined,
      });
    }

    return jsonResponse({ ok: false, error: `Unsupported business chat action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || "Business chat request failed." }, 500);
  }
});
