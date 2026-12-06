import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  AppNotification,
  AuditLogEntry,
  ChatMessage,
  Conversation,
  FinishedGoodSku,
  FpoMarketplaceQuote,
  FpoProductListing,
  FpoQuoteStatus,
  FpoRankingResult,
  FpoRequestRecipient,
  InvoiceRecord,
  ManufacturerComplaint,
  ManufacturerListingMatch,
  ProcurementNotification,
  ProcurementRequirement,
  ProductionBatch,
  QualityRecord,
  QuotationRequest,
  RegisteredFpoRecord,
  Role,
  ShipmentTracking,
  SplitAllocationPlan,
  SupplierIngredient,
  SupplierOrder,
} from '@/types';

export interface B2BSyncPayload {
  supplierIngredients?: SupplierIngredient[];
  quotations?: QuotationRequest[];
  supplierOrders?: SupplierOrder[];
  shipments?: ShipmentTracking[];
  qualityRecords?: QualityRecord[];
  invoices?: InvoiceRecord[];
  batches?: ProductionBatch[];
  finishedGoods?: FinishedGoodSku[];
  manufacturerComplaints?: ManufacturerComplaint[];
  auditLogs?: AuditLogEntry[];
  conversations?: Conversation[];
  chatMessages?: ChatMessage[];
  notifications?: AppNotification[];
  procurementRequests?: ProcurementRequirement[];
  myFpoListings?: FpoProductListing[];
  marketplaceListings?: FpoProductListing[];
  incomingRequests?: FpoRequestRecipient[];
  listingMatches?: ManufacturerListingMatch[];
  fpoQuotes?: FpoMarketplaceQuote[];
  procurementNotifications?: ProcurementNotification[];
}

function mapIngredient(r: any): SupplierIngredient {
  return {
    id: r.id,
    ownerId: r.owner_id ?? undefined,
    fpoId: r.fpo_id ?? r.owner_id ?? undefined,
    name: r.name,
    category: r.category,
    grade: r.grade,
    lotId: r.lot_id,
    availableKg: Number(r.available_kg ?? 0),
    reservedKg: Number(r.reserved_kg ?? 0),
    minOrderKg: Number(r.min_order_kg ?? 0),
    pricePerKg: Number(r.price_per_kg ?? 0),
    unit: r.unit ?? 'kg',
    status: r.status ?? 'Available',
    origin: r.origin ?? '',
    leadTime: r.lead_time ?? '2–3 working days',
    estimatedDeliveryDays: r.estimated_delivery_days != null ? Number(r.estimated_delivery_days) : undefined,
    serviceableLocations: Array.isArray(r.serviceable_locations) ? r.serviceable_locations : undefined,
    validUntil: r.valid_until ?? '',
    image: r.image ?? '',
    description: r.description ?? '',
    lastUpdated: r.last_updated ?? '',
  };
}

function mapQuotation(r: any): QuotationRequest {
  return {
    id: r.id,
    ownerId: r.owner_id ?? undefined,
    fpoId: r.fpo_id ?? r.owner_id ?? undefined,
    requestId: r.request_id ?? undefined,
    ingredientId: r.ingredient_id ?? undefined,
    manufacturerName: r.manufacturer_name,
    location: r.location,
    ingredientName: r.ingredient_name,
    grade: r.grade,
    quantityKg: Number(r.quantity_kg),
    unit: r.unit ?? undefined,
    maxBudgetPerUnit: r.max_budget_per_unit != null ? Number(r.max_budget_per_unit) : undefined,
    deliveryBy: r.delivery_by,
    deadline: r.deadline,
    timeRemaining: r.time_remaining,
    packaging: r.packaging,
    status: r.status,
    qualityRequirements: Array.isArray(r.quality_requirements) ? r.quality_requirements : [],
    manufacturerNote: r.manufacturer_note ?? '',
    offeredPricePerKg: r.offered_price_per_kg != null ? Number(r.offered_price_per_kg) : undefined,
    deliveryCharge: r.delivery_charge != null ? Number(r.delivery_charge) : undefined,
    paymentTerms: r.payment_terms ?? undefined,
  };
}

function mapSupplierOrder(r: any): SupplierOrder {
  return {
    id: r.id,
    ownerId: r.owner_id ?? undefined,
    fpoId: r.fpo_id ?? undefined,
    fpoName: r.fpo_name ?? undefined,
    requestId: r.request_id ?? undefined,
    ingredientId: r.ingredient_id ?? undefined,
    manufacturerName: r.manufacturer_name,
    address: r.address,
    createdDate: r.created_date,
    deliveryBy: r.delivery_by,
    ingredientName: r.ingredient_name,
    grade: r.grade,
    lotId: r.lot_id,
    quantityKg: Number(r.quantity_kg),
    unit: r.unit ?? undefined,
    pricePerKg: Number(r.price_per_kg),
    deliveryCharge: Number(r.delivery_charge),
    totalValue: Number(r.total_value),
    paymentTerms: r.payment_terms,
    status: r.status,
    image: r.image,
    splitGroupId: r.split_group_id ?? undefined,
    idempotencyKey: r.idempotency_key ?? undefined,
  };
}

function mapProcurementRequest(r: any): ProcurementRequirement {
  return {
    id: r.id,
    manufacturerId: r.manufacturer_id ?? undefined,
    rawMaterial: r.raw_material,
    unit: r.unit === 'L' ? 'L' : 'kg',
    requiredQuantity: Number(r.required_quantity),
    qualityGrade: r.quality_grade,
    maxPricePerUnit: Number(r.max_price_per_unit),
    requiredDeliveryDate: r.required_delivery_date,
    deliveryAddress: r.delivery_address,
    deliveryCityState: r.delivery_city_state ?? '',
    notes: r.notes ?? '',
    status: r.status ?? 'EVALUATED',
    createdAt: r.created_at ?? undefined,
    updatedAt: r.updated_at ?? undefined,
  };
}

function mapShipment(r: any): ShipmentTracking {
  return {
    id: r.id,
    orderId: r.order_id,
    buyerName: r.buyer_name,
    ingredientSummary: r.ingredient_summary,
    origin: r.origin,
    destination: r.destination,
    dispatchedDate: r.dispatched_date,
    expectedDate: r.expected_date,
    vehicleRef: r.vehicle_ref,
    packages: r.packages,
    status: r.status,
    currentStepIndex: Number(r.current_step_index ?? 0),
    steps: Array.isArray(r.steps) ? r.steps : [],
  };
}

function mapQuality(r: any): QualityRecord {
  return {
    id: r.id,
    ingredientName: r.ingredient_name,
    lotId: r.lot_id,
    origin: r.origin,
    inspectionDate: r.inspection_date,
    moisturePct: r.moisture_pct,
    gradeResult: r.grade_result,
    certificateNo: r.certificate_no,
    status: r.status,
    image: r.image,
    inspector: r.inspector,
    notes: r.notes,
  };
}

function mapInvoice(r: any): InvoiceRecord {
  return {
    id: r.id,
    buyerName: r.buyer_name,
    poId: r.po_id,
    amount: Number(r.amount),
    dueLabel: r.due_label,
    status: r.status,
    issuedDate: r.issued_date,
    gstin: r.gstin,
  };
}

function mapBatch(r: any): ProductionBatch {
  return {
    id: r.id,
    productName: r.product_name,
    recipeVersion: r.recipe_version,
    targetKg: Number(r.target_kg),
    actualKg: Number(r.actual_kg),
    operator: r.operator,
    startedAt: r.started_at,
    status: r.status,
    validations: Array.isArray(r.validations) ? r.validations : [],
    lotsUsed: Array.isArray(r.lots_used) ? r.lots_used : [],
  };
}

function mapFinishedGood(r: any): FinishedGoodSku {
  return {
    id: r.id,
    name: r.name,
    sku: r.sku,
    jarSize: r.jar_size,
    inStockJars: Number(r.in_stock_jars),
    reservedJars: Number(r.reserved_jars),
    sellingPrice: Number(r.selling_price),
    batchRef: r.batch_ref,
    status: r.status,
  };
}

function mapMfgComplaint(r: any): ManufacturerComplaint {
  return {
    id: r.id,
    productName: r.product_name,
    quote: r.quote,
    suggestedCategory: r.suggested_category,
    linkedBatch: r.linked_batch,
    severity: r.severity,
    customerCity: r.customer_city,
    date: r.date_label,
  };
}

function mapAuditLog(r: any): AuditLogEntry {
  return {
    id: r.id,
    actor: r.actor,
    action: r.action,
    targetId: r.target_id,
    timestamp: r.timestamp_label,
  };
}

function mapConversation(r: any): Conversation {
  return {
    id: r.id,
    initials: r.initials,
    partyName: r.party_name,
    lastMessage: r.last_message,
    timestamp: r.timestamp_label,
    unreadCount: Number(r.unread_count ?? 0),
    linkedRecordId: r.linked_record_id,
    linkedRecordType: r.linked_record_type,
    roleContext: r.role_context,
  };
}

function mapChatMessage(r: any): ChatMessage {
  return {
    id: r.id,
    conversationId: r.conversation_id,
    from: r.sender_side,
    text: r.text,
    time: r.time_label,
    state: r.state ?? undefined,
    attachmentType: r.attachment_type ?? undefined,
    attachmentTitle: r.attachment_title ?? undefined,
    attachmentSubtitle: r.attachment_subtitle ?? undefined,
    attachmentImage: r.attachment_image ?? undefined,
  };
}

function mapNotification(r: any): AppNotification {
  return {
    id: r.id,
    role: r.role,
    icon: r.icon,
    title: r.title,
    body: r.body,
    time: r.time_label,
    targetRoute: r.target_route,
    unread: Boolean(r.unread),
  };
}

function mapFpoListing(r: any): FpoProductListing {
  return {
    id: String(r.id),
    fpoId: String(r.fpo_id),
    fpoName: r.fpo_name ?? 'Registered FPO',
    rawMaterial: r.raw_material ?? '',
    category: r.category ?? 'Fruit & vegetables',
    qualityGrade: r.quality_grade ?? 'Grade A',
    unit: r.unit === 'L' || r.unit === 'quintal' ? r.unit : 'kg',
    availableQuantity: Number(r.available_quantity ?? 0),
    reservedQuantity: Number(r.reserved_quantity ?? 0),
    minOrderQuantity: Number(r.min_order_quantity ?? 25),
    pricePerUnit: Number(r.price_per_unit ?? 0),
    harvestAvailableDate: r.harvest_available_date ?? '',
    expectedDeliveryDays: Number(r.expected_delivery_days ?? 3),
    expectedDeliveryLabel: r.expected_delivery_label ?? '2–3 working days',
    pickupDeliveryLocations: Array.isArray(r.pickup_delivery_locations) ? r.pickup_delivery_locations : [],
    origin: r.origin ?? '',
    lotId: r.lot_id ?? '',
    description: r.description ?? '',
    productImages: Array.isArray(r.product_images) ? r.product_images : [],
    qualityCertificates: Array.isArray(r.quality_certificates) ? r.quality_certificates : [],
    expiresAt: r.expires_at ? String(r.expires_at).slice(0, 10) : '',
    status: r.status ?? 'ACTIVE',
    linkedIngredientId: r.linked_ingredient_id ?? undefined,
    verificationStatus: r.verification_status ?? undefined,
    docsVerified: r.docs_verified != null ? Boolean(r.docs_verified) : undefined,
    fpoCity: r.fpo_city ?? undefined,
    fpoDistrict: r.fpo_district ?? undefined,
    fpoState: r.fpo_state ?? undefined,
    fssaiOrRegNo: r.fssai_or_reg_no ?? undefined,
    contactPerson: r.contact_person ?? undefined,
    mobile: r.mobile ?? undefined,
    createdAt: r.created_at ?? undefined,
    updatedAt: r.updated_at ?? undefined,
  };
}

function mapFpoRequestRecipient(r: any): FpoRequestRecipient {
  return {
    id: String(r.id),
    requestId: String(r.request_id),
    manufacturerId: String(r.manufacturer_id),
    manufacturerName: r.manufacturer_name ?? 'Manufacturer',
    fpoId: String(r.fpo_id),
    fpoName: r.fpo_name ?? 'Registered FPO',
    matchedListingId: r.matched_listing_id ?? undefined,
    matchedIngredientId: r.matched_ingredient_id ?? undefined,
    rawMaterial: r.raw_material ?? '',
    qualityGrade: r.quality_grade ?? 'Grade A',
    requiredQuantity: Number(r.required_quantity ?? 0),
    unit: r.unit === 'L' ? 'L' : 'kg',
    maxPricePerUnit: Number(r.max_price_per_unit ?? 0),
    requiredDeliveryDate: r.required_delivery_date ?? '',
    deliveryAddress: r.delivery_address ?? '',
    deliveryCityState: r.delivery_city_state ?? '',
    notes: r.notes ?? '',
    matchScore: Number(r.match_score ?? 0),
    eligibilityStatus: r.eligibility_status ?? 'eligible',
    eligibilitySummary: r.eligibility_summary ?? '',
    status: r.status ?? 'NEW',
    supplierNote: r.supplier_note ?? '',
    createdAt: r.created_at ?? undefined,
    updatedAt: r.updated_at ?? undefined,
  };
}

function mapListingMatch(r: any): ManufacturerListingMatch {
  return {
    id: String(r.id),
    listingId: String(r.listing_id),
    fpoId: String(r.fpo_id),
    fpoName: r.fpo_name ?? 'Registered FPO',
    requestId: String(r.request_id),
    manufacturerId: String(r.manufacturer_id),
    rawMaterial: r.raw_material ?? '',
    matchScore: Number(r.match_score ?? 0),
    eligibilityStatus: r.eligibility_status ?? 'eligible',
    matchSummary: r.match_summary ?? '',
    notified: Boolean(r.notified),
    createdAt: r.created_at ?? undefined,
  };
}

function mapFpoQuote(r: any): FpoMarketplaceQuote {
  return {
    id: String(r.id),
    requestId: r.request_id ?? undefined,
    recipientId: r.recipient_id ?? undefined,
    listingId: r.listing_id ?? undefined,
    manufacturerId: String(r.manufacturer_id),
    manufacturerName: r.manufacturer_name ?? 'Manufacturer',
    fpoId: String(r.fpo_id),
    fpoName: r.fpo_name ?? 'Registered FPO',
    initiatedBy: r.initiated_by === 'supplier' ? 'supplier' : 'manufacturer',
    rawMaterial: r.raw_material ?? '',
    qualityGrade: r.quality_grade ?? 'Grade A',
    quantity: Number(r.quantity ?? 0),
    unit: r.unit === 'L' || r.unit === 'quintal' ? r.unit : 'kg',
    targetPricePerUnit: r.target_price_per_unit != null ? Number(r.target_price_per_unit) : undefined,
    quotedPricePerUnit: r.quoted_price_per_unit != null ? Number(r.quoted_price_per_unit) : undefined,
    deliveryCharge: Number(r.delivery_charge ?? 0),
    deliveryBy: r.delivery_by ?? '',
    packaging: r.packaging ?? '',
    paymentTerms: r.payment_terms ?? '',
    notes: r.notes ?? '',
    status: r.status ?? 'REQUESTED',
    createdAt: r.created_at ?? undefined,
    updatedAt: r.updated_at ?? undefined,
  };
}

function mapProcurementNotification(r: any): ProcurementNotification {
  return {
    id: String(r.id),
    recipientUserId: String(r.recipient_user_id),
    recipientRole: r.recipient_role === 'supplier' ? 'supplier' : 'manufacturer',
    eventType: r.event_type,
    title: r.title ?? '',
    body: r.body ?? '',
    targetRoute: r.target_route ?? '/shared/notifications',
    referenceId: r.reference_id ?? undefined,
    isRead: Boolean(r.is_read),
    createdAt: r.created_at ?? new Date().toISOString(),
  };
}

export const b2bSupabaseRepository = {
  isConfigured(): boolean {
    return isSupabaseConfigured();
  },

  async hydrateNotifications(): Promise<AppNotification[] | null> {
    if (!supabase) return null;
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return null;
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false });
      if (error || !data) return null;
      return data.map(mapNotification);
    } catch {
      return null;
    }
  },

  async hydrateB2BState(): Promise<B2BSyncPayload> {
    if (!supabase) return {};
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return {};

      const [
        ingRes,
        qtRes,
        poRes,
        shpRes,
        qcRes,
        invRes,
        batRes,
        fgRes,
        cmpRes,
        audRes,
        convRes,
        msgRes,
        notifRes,
        procReqRes,
      ] = await Promise.all([
        supabase.from('supplier_ingredients').select('*').order('created_at', { ascending: false }),
        supabase.from('quotations').select('*').order('created_at', { ascending: false }),
        supabase.from('supplier_orders').select('*').order('created_at', { ascending: false }),
        supabase.from('shipments').select('*').order('created_at', { ascending: false }),
        supabase.from('quality_records').select('*').order('created_at', { ascending: false }),
        supabase.from('invoices').select('*').order('created_at', { ascending: false }),
        supabase.from('production_batches').select('*').order('created_at', { ascending: false }),
        supabase.from('finished_goods').select('*').order('created_at', { ascending: false }),
        supabase.from('manufacturer_complaints').select('*').order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }),
        supabase.from('conversations').select('*').order('created_at', { ascending: true }),
        supabase.from('chat_messages').select('*').order('created_at', { ascending: true }),
        supabase.from('notifications').select('*').order('created_at', { ascending: false }),
        supabase.from('procurement_requests').select('*').order('created_at', { ascending: false }),
      ]);

      return {
        supplierIngredients: !ingRes.error && ingRes.data && ingRes.data.length > 0 ? ingRes.data.map(mapIngredient) : undefined,
        quotations: !qtRes.error && qtRes.data && qtRes.data.length > 0 ? qtRes.data.map(mapQuotation) : undefined,
        supplierOrders: !poRes.error && poRes.data && poRes.data.length > 0 ? poRes.data.map(mapSupplierOrder) : undefined,
        shipments: !shpRes.error && shpRes.data && shpRes.data.length > 0 ? shpRes.data.map(mapShipment) : undefined,
        qualityRecords: !qcRes.error && qcRes.data && qcRes.data.length > 0 ? qcRes.data.map(mapQuality) : undefined,
        invoices: !invRes.error && invRes.data && invRes.data.length > 0 ? invRes.data.map(mapInvoice) : undefined,
        batches: !batRes.error && batRes.data && batRes.data.length > 0 ? batRes.data.map(mapBatch) : undefined,
        finishedGoods: !fgRes.error && fgRes.data && fgRes.data.length > 0 ? fgRes.data.map(mapFinishedGood) : undefined,
        manufacturerComplaints: !cmpRes.error && cmpRes.data && cmpRes.data.length > 0 ? cmpRes.data.map(mapMfgComplaint) : undefined,
        auditLogs: !audRes.error && audRes.data && audRes.data.length > 0 ? audRes.data.map(mapAuditLog) : undefined,
        conversations: !convRes.error && convRes.data && convRes.data.length > 0 ? convRes.data.map(mapConversation) : undefined,
        chatMessages: !msgRes.error && msgRes.data && msgRes.data.length > 0 ? msgRes.data.map(mapChatMessage) : undefined,
        notifications: !notifRes.error && notifRes.data && notifRes.data.length > 0 ? notifRes.data.map(mapNotification) : undefined,
        procurementRequests:
          !procReqRes.error && procReqRes.data ? procReqRes.data.map(mapProcurementRequest) : undefined,
      };
    } catch {
      return {};
    }
  },

  async upsertIngredient(item: SupplierIngredient): Promise<void> {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    await supabase.from('supplier_ingredients').upsert({
      id: item.id,
      owner_id: userRes.user.id,
      fpo_id: item.fpoId ?? userRes.user.id,
      name: item.name,
      category: item.category,
      grade: item.grade,
      lot_id: item.lotId,
      available_kg: item.availableKg,
      reserved_kg: item.reservedKg,
      min_order_kg: item.minOrderKg,
      price_per_kg: item.pricePerKg,
      unit: item.unit,
      status: item.status,
      origin: item.origin,
      lead_time: item.leadTime,
      estimated_delivery_days: item.estimatedDeliveryDays ?? 3,
      serviceable_locations: item.serviceableLocations ?? [],
      valid_until: item.validUntil,
      image: item.image,
      description: item.description,
      last_updated: item.lastUpdated,
    });
  },

  async updateQuotation(q: QuotationRequest): Promise<void> {
    if (!supabase) return;
    await supabase
      .from('quotations')
      .update({
        offered_price_per_kg: q.offeredPricePerKg ?? null,
        delivery_charge: q.deliveryCharge ?? null,
        payment_terms: q.paymentTerms ?? null,
        status: q.status,
        time_remaining: q.timeRemaining,
      })
      .eq('id', q.id);
  },

  async upsertSupplierOrder(order: SupplierOrder): Promise<void> {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    await supabase.from('supplier_orders').upsert({
      id: order.id,
      owner_id: userRes.user.id,
      manufacturer_name: order.manufacturerName,
      address: order.address,
      created_date: order.createdDate,
      delivery_by: order.deliveryBy,
      ingredient_name: order.ingredientName,
      grade: order.grade,
      lot_id: order.lotId,
      quantity_kg: order.quantityKg,
      price_per_kg: order.pricePerKg,
      delivery_charge: order.deliveryCharge,
      total_value: order.totalValue,
      payment_terms: order.paymentTerms,
      status: order.status,
      image: order.image,
    });
  },

  async upsertShipment(shp: ShipmentTracking): Promise<void> {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    await supabase.from('shipments').upsert({
      id: shp.id,
      owner_id: userRes.user.id,
      order_id: shp.orderId,
      buyer_name: shp.buyerName,
      ingredient_summary: shp.ingredientSummary,
      origin: shp.origin,
      destination: shp.destination,
      dispatched_date: shp.dispatchedDate,
      expected_date: shp.expectedDate,
      vehicle_ref: shp.vehicleRef,
      packages: shp.packages,
      status: shp.status,
      current_step_index: shp.currentStepIndex,
      steps: shp.steps,
    });
  },

  async upsertInvoice(inv: InvoiceRecord): Promise<void> {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    await supabase.from('invoices').upsert({
      id: inv.id,
      owner_id: userRes.user.id,
      buyer_name: inv.buyerName,
      po_id: inv.poId,
      amount: inv.amount,
      due_label: inv.dueLabel,
      status: inv.status,
      issued_date: inv.issuedDate,
      gstin: inv.gstin,
    });
  },

  async upsertQualityRecord(rec: QualityRecord): Promise<void> {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    await supabase.from('quality_records').upsert({
      id: rec.id,
      owner_id: userRes.user.id,
      ingredient_name: rec.ingredientName,
      lot_id: rec.lotId,
      origin: rec.origin,
      inspection_date: rec.inspectionDate,
      moisture_pct: rec.moisturePct,
      grade_result: rec.gradeResult,
      certificate_no: rec.certificateNo,
      status: rec.status,
      image: rec.image,
      inspector: rec.inspector,
      notes: rec.notes,
    });
  },

  async upsertProductionBatch(batch: ProductionBatch, audit?: AuditLogEntry): Promise<void> {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    await supabase.from('production_batches').upsert({
      id: batch.id,
      owner_id: userRes.user.id,
      product_name: batch.productName,
      recipe_version: batch.recipeVersion,
      target_kg: batch.targetKg,
      actual_kg: batch.actualKg,
      operator: batch.operator,
      started_at: batch.startedAt,
      status: batch.status,
      validations: batch.validations,
      lots_used: batch.lotsUsed,
    });
    if (audit) {
      await supabase.from('audit_logs').insert({
        id: audit.id,
        actor_user_id: userRes.user.id,
        actor: audit.actor,
        action: audit.action,
        target_id: audit.targetId,
        timestamp_label: audit.timestamp,
      });
    }
  },

  async updateComplaintSeverity(
    id: string,
    severity: ManufacturerComplaint['severity'],
    suggestedCategory?: string
  ): Promise<void> {
    if (!supabase) return;
    const patch: Record<string, unknown> = { severity };
    if (suggestedCategory) patch.suggested_category = suggestedCategory;
    await supabase.from('manufacturer_complaints').update(patch).eq('id', id);
  },

  async sendChatMessage(msg: ChatMessage): Promise<void> {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    await supabase.from('chat_messages').insert({
      id: msg.id,
      conversation_id: msg.conversationId,
      sender_user_id: userRes.user.id,
      sender_side: msg.from,
      text: msg.text,
      time_label: msg.time,
      state: msg.state ?? 'Sent',
      attachment_type: msg.attachmentType ?? null,
      attachment_title: msg.attachmentTitle ?? null,
      attachment_subtitle: msg.attachmentSubtitle ?? null,
      attachment_image: msg.attachmentImage ?? null,
    });
    await supabase
      .from('conversations')
      .update({ last_message: msg.text, timestamp_label: msg.time, unread_count: 0 })
      .eq('id', msg.conversationId);
  },

  async markNotificationRead(id: string): Promise<void> {
    if (!supabase) return;
    await supabase.from('notifications').update({ unread: false }).eq('id', id);
  },

  async markAllNotificationsRead(role: Role): Promise<void> {
    if (!supabase) return;
    await supabase.from('notifications').update({ unread: false }).eq('role', role);
  },

  async fetchRegisteredFposForProcurement(): Promise<{
    fpos: RegisteredFpoRecord[];
    error?: string;
    migrationPending?: boolean;
  }> {
    if (!supabase) {
      return { fpos: [], error: 'Supabase is not configured' };
    }
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) {
        return { fpos: [], error: 'Authenticated session required to query registered FPOs' };
      }

      // Primary path: SECURITY DEFINER RPC returning safe non-PII FPO directory + operational history
      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_registered_fpos_for_procurement');
      if (!rpcErr && Array.isArray(rpcData)) {
        const mapped: RegisteredFpoRecord[] = rpcData.map((row: any) => {
          const city = row.city ?? '';
          const district = row.district ?? '';
          const state = row.state ?? '';
          const locationLabel = [city || district, state].filter(Boolean).join(', ') || 'Registered FPO';
          return {
            id: String(row.id),
            orgName: row.org_name ?? 'Registered FPO',
            supplierType: row.supplier_type ?? 'Farmer Producer Organization',
            contactPerson: row.contact_person ?? '',
            email: row.email ?? '',
            mobile: row.mobile ?? '',
            city,
            district,
            state,
            pinCode: row.pin_code ?? '',
            locationLabel,
            serviceableLocations: Array.isArray(row.serviceable_locations) ? row.serviceable_locations : [],
            estimatedLeadDays: Number(row.estimated_lead_days ?? 3),
            fssaiOrRegNo: row.fssai_or_reg_no ?? '',
            verificationStatus: row.verification_status ?? 'Pending',
            aadhaarVerified: Boolean(row.aadhaar_verified),
            docsVerified: Boolean(row.docs_verified || row.verification_status === 'Verified'),
            description: row.description ?? '',
            inventory: Array.isArray(row.inventory) ? row.inventory.map(mapIngredient) : [],
            qualityRecords: Array.isArray(row.quality_records) ? row.quality_records.map(mapQuality) : [],
            shipments: Array.isArray(row.shipments) ? row.shipments.map(mapShipment) : [],
            quotations: Array.isArray(row.quotations) ? row.quotations.map(mapQuotation) : [],
          };
        });
        return { fpos: mapped };
      }

      // Fallback direct Supabase table query if the new RPC hasn't been deployed yet (never uses mock FPOs)
      const migrationPending =
        rpcErr?.code === 'PGRST202' ||
        rpcErr?.code === '42883' ||
        Boolean(rpcErr?.message?.includes('get_registered_fpos_for_procurement'));

      const [spRes, ingRes, qcRes, shpRes, qtRes] = await Promise.all([
        supabase
          .from('supplier_profiles')
          .select('id, org_name, supplier_type, contact_person, email, mobile, verification_status, aadhaar_verified'),
        supabase.from('supplier_ingredients').select('*'),
        supabase.from('quality_records').select('*'),
        supabase.from('shipments').select('*'),
        supabase.from('quotations').select('*'),
      ]);

      if (spRes.error && ingRes.error) {
        return {
          fpos: [],
          error: rpcErr?.message || spRes.error.message || 'Unable to load FPO records from Supabase',
          migrationPending,
        };
      }

      const ingredients = (ingRes.data ?? []).map(mapIngredient);
      const qcs = (qcRes.data ?? []).map(mapQuality);
      const ships = (shpRes.data ?? []).map(mapShipment);
      const quotes = (qtRes.data ?? []).map(mapQuotation);
      const rawProfiles = spRes.data ?? [];

      const byFpo = new Map<string, RegisteredFpoRecord>();
      for (const sp of rawProfiles) {
        byFpo.set(String(sp.id), {
          id: String(sp.id),
          orgName: sp.org_name ?? 'Registered FPO',
          supplierType: sp.supplier_type ?? 'Farmer Producer Organization',
          contactPerson: sp.contact_person ?? '',
          email: sp.email ?? '',
          mobile: sp.mobile ?? '',
          city: '',
          district: '',
          state: '',
          pinCode: '',
          locationLabel: 'Registered FPO',
          serviceableLocations: [],
          estimatedLeadDays: 3,
          fssaiOrRegNo: '',
          verificationStatus: sp.verification_status ?? 'Pending',
          aadhaarVerified: Boolean(sp.aadhaar_verified),
          docsVerified: sp.verification_status === 'Verified',
          description: '',
          inventory: [],
          qualityRecords: [],
          shipments: [],
          quotations: [],
        });
      }

      // Attach relational inventory/QC/shipments/quotations by owner_id/fpo_id
      const ingRaw = ingRes.data ?? [];
      ingRaw.forEach((raw: any, i: number) => {
        const key = String(raw.fpo_id ?? raw.owner_id ?? '');
        if (key && byFpo.has(key)) {
          byFpo.get(key)!.inventory.push(ingredients[i]);
        }
      });

      const qcRaw = qcRes.data ?? [];
      qcRaw.forEach((raw: any, i: number) => {
        const key = String(raw.fpo_id ?? raw.owner_id ?? '');
        if (key && byFpo.has(key)) {
          byFpo.get(key)!.qualityRecords.push(qcs[i]);
        }
      });

      const shpRaw = shpRes.data ?? [];
      shpRaw.forEach((raw: any, i: number) => {
        const key = String(raw.fpo_id ?? raw.owner_id ?? '');
        if (key && byFpo.has(key)) {
          byFpo.get(key)!.shipments.push(ships[i]);
        }
      });

      const qtRaw = qtRes.data ?? [];
      qtRaw.forEach((raw: any, i: number) => {
        const key = String(raw.fpo_id ?? raw.owner_id ?? '');
        if (key && byFpo.has(key)) {
          byFpo.get(key)!.quotations.push(quotes[i]);
        }
      });

      return { fpos: Array.from(byFpo.values()), migrationPending };
    } catch (e: any) {
      return { fpos: [], error: e?.message ?? 'Failed to fetch FPO records' };
    }
  },

  async saveProcurementRequest(
    req: ProcurementRequirement,
    manufacturerName?: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { ok: false, error: 'Authenticated session required' };

      const payload: Record<string, unknown> = {
        id: req.id,
        manufacturer_id: req.manufacturerId ?? userRes.user.id,
        raw_material: req.rawMaterial,
        unit: req.unit,
        required_quantity: req.requiredQuantity,
        quality_grade: req.qualityGrade,
        max_price_per_unit: req.maxPricePerUnit,
        required_delivery_date: req.requiredDeliveryDate,
        delivery_address: req.deliveryAddress,
        delivery_city_state: req.deliveryCityState ?? '',
        notes: req.notes ?? '',
        status: req.status,
      };
      if (manufacturerName && manufacturerName.trim().length > 0) {
        payload.manufacturer_name = manufacturerName.trim();
      }

      const { error } = await supabase.from('procurement_requests').upsert(payload);
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message ?? 'Unable to save procurement request' };
    }
  },

  async deleteProcurementRequest(id: string): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    try {
      const { error } = await supabase.from('procurement_requests').delete().eq('id', id);
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message ?? 'Unable to delete procurement request' };
    }
  },

  async saveFpoRankingResults(
    requestId: string,
    results: FpoRankingResult[]
  ): Promise<{ ok: boolean; error?: string }> {
    if (!supabase || results.length === 0) return { ok: true };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { ok: false, error: 'Authenticated session required' };

      const payload = results.map((r) => ({
        id: r.id,
        request_id: requestId,
        manufacturer_id: userRes.user!.id,
        fpo_id: r.fpoId,
        fpo_name: r.fpoName,
        ingredient_id: r.matchedIngredientId ?? null,
        eligibility_status: r.eligibilityStatus,
        eligibility_checks: r.eligibilityChecks,
        eligibility_summary: r.eligibilitySummary,
        rank_position: r.rankPosition,
        total_score: r.breakdown.totalScore,
        quality_score: r.breakdown.qualityScore,
        delivery_score: r.breakdown.deliveryScore,
        price_score: r.breakdown.priceScore,
        availability_score: r.breakdown.availabilityScore,
        price_per_unit: r.pricePerUnit,
        available_quantity: r.availableQuantity,
        estimated_delivery_days: r.estimatedDeliveryDays,
        docs_verified: r.docsVerified,
        explanation_points: r.explanationPoints,
      }));

      const { error } = await supabase
        .from('fpo_ranking_results')
        .upsert(payload, { onConflict: 'request_id,fpo_id' });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message ?? 'Unable to persist ranking results' };
    }
  },

  async requestFpoQuote(params: {
    request: ProcurementRequirement;
    ranking: FpoRankingResult;
    manufacturerName: string;
    packaging: string;
    note: string;
  }): Promise<{ quotation?: QuotationRequest; error?: string }> {
    if (!supabase) return { error: 'Supabase not configured' };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { error: 'Authenticated session required' };

      const qtId = `QT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
      const { data, error } = await supabase
        .from('quotations')
        .insert({
          id: qtId,
          owner_id: params.ranking.fpoId,
          fpo_id: params.ranking.fpoId,
          request_id: params.request.id,
          ingredient_id: params.ranking.matchedIngredientId ?? null,
          manufacturer_name: params.manufacturerName,
          location: params.request.deliveryCityState || params.request.deliveryAddress,
          ingredient_name: params.request.rawMaterial,
          grade: params.request.qualityGrade,
          quantity_kg: params.request.requiredQuantity,
          unit: params.request.unit,
          max_budget_per_unit: params.request.maxPricePerUnit,
          delivery_by: params.request.requiredDeliveryDate,
          deadline: '48 hours',
          time_remaining: '48h remaining',
          packaging: params.packaging || 'Standard food-grade crates / drums',
          status: 'NEW',
          quality_requirements: [
            `Required grade: ${params.request.qualityGrade}`,
            `Target max budget: ₹${params.request.maxPricePerUnit}/${params.request.unit}`,
            'Lot traceability & moisture/COA certificate required',
          ],
          manufacturer_note: params.note || params.request.notes || '',
        })
        .select('*')
        .single();

      if (error || !data) {
        return { error: error?.message ?? 'Unable to create quotation request' };
      }

      await supabase.from('procurement_requests').update({ status: 'QUOTED' }).eq('id', params.request.id);
      await supabase.from('notifications').insert({
        id: `notif-qt-${qtId}`,
        user_id: params.ranking.fpoId,
        role: 'supplier',
        icon: 'document-text-outline',
        title: 'New RFQ from manufacturer',
        body: `${params.manufacturerName} requested a quote for ${params.request.requiredQuantity} ${params.request.unit} ${params.request.rawMaterial}.`,
        time_label: 'Just now',
        target_route: `/supplier/quotation/${qtId}`,
        unread: true,
      });

      return { quotation: mapQuotation(data) };
    } catch (e: any) {
      return { error: e?.message ?? 'Failed to send quote request' };
    }
  },

  async issueFpoPurchaseOrder(params: {
    request: ProcurementRequirement;
    ranking: FpoRankingResult;
    quantity: number;
    deliveryCharge?: number;
    paymentTerms?: string;
    idempotencyKey?: string;
  }): Promise<{ order?: SupplierOrder; error?: string }> {
    if (!supabase) return { error: 'Supabase not configured' };
    if (!params.ranking.matchedIngredientId) {
      return { error: 'Selected FPO does not have an active inventory lot for this raw material' };
    }
    if (!Number.isFinite(params.quantity) || params.quantity <= 0) {
      return { error: 'Purchase order quantity must be greater than zero' };
    }
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { error: 'Authenticated session required' };

      const idemKey =
        params.idempotencyKey ||
        `po-${params.request.id}-${params.ranking.fpoId}-${params.ranking.matchedIngredientId}`;

      const { data, error } = await supabase.rpc('issue_fpo_purchase_order', {
        p_request_id: params.request.id,
        p_fpo_id: params.ranking.fpoId,
        p_fpo_name: params.ranking.fpoName,
        p_ingredient_id: params.ranking.matchedIngredientId,
        p_quantity: Math.round(params.quantity),
        p_unit: params.request.unit,
        p_price_per_unit: Math.round(params.ranking.pricePerUnit),
        p_delivery_charge: Math.round(params.deliveryCharge ?? 2500),
        p_delivery_by: params.request.requiredDeliveryDate,
        p_delivery_address: params.request.deliveryAddress,
        p_payment_terms: params.paymentTerms || '50% advance · Balance within 15 days of receipt',
        p_idempotency_key: idemKey,
        p_split_group_id: null,
      });

      if (error || !data) {
        return { error: error?.message ?? 'Unable to issue purchase order' };
      }

      return { order: mapSupplierOrder(data) };
    } catch (e: any) {
      return { error: e?.message ?? 'Purchase order transaction failed' };
    }
  },

  async issueSplitFpoPurchaseOrders(params: {
    request: ProcurementRequirement;
    plan: SplitAllocationPlan;
    paymentTerms?: string;
    splitGroupId?: string;
  }): Promise<{ orders?: SupplierOrder[]; error?: string }> {
    if (!supabase) return { error: 'Supabase not configured' };
    if (!params.plan.allocations || params.plan.allocations.length === 0) {
      return { error: 'At least one FPO allocation is required' };
    }
    if (params.plan.allocations.some((a) => a.allocatedQuantity <= 0)) {
      return { error: 'All split allocations must have positive quantities' };
    }
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { error: 'Authenticated session required' };

      const splitGroupId =
        params.splitGroupId || `SPL-${params.request.id}-${Date.now()}`;

      const payload = params.plan.allocations.map((item) => ({
        fpo_id: item.fpoId,
        fpo_name: item.fpoName,
        ingredient_id: item.ingredientId,
        quantity: Math.round(item.allocatedQuantity),
        unit: item.unit,
        price_per_unit: Math.round(item.pricePerUnit),
        delivery_charge: 2000,
      }));

      const { data, error } = await supabase.rpc('issue_split_fpo_purchase_orders', {
        p_request_id: params.request.id,
        p_delivery_by: params.request.requiredDeliveryDate,
        p_delivery_address: params.request.deliveryAddress,
        p_payment_terms: params.paymentTerms || '50% advance · Balance within 15 days of receipt',
        p_split_group_id: splitGroupId,
        p_allocations: payload,
      });

      if (error || !Array.isArray(data)) {
        return { error: error?.message ?? 'Unable to issue split purchase orders' };
      }

      return { orders: data.map(mapSupplierOrder) };
    } catch (e: any) {
      return { error: e?.message ?? 'Split purchase order transaction failed' };
    }
  },

  /* ============================================================================
   * TWO-WAY MARKETPLACE REPOSITORY METHODS & REALTIME
   * ============================================================================ */
  async dispatchProcurementRequestToFpos(
    requestId: string,
    rankings: FpoRankingResult[]
  ): Promise<{ dispatchedCount: number; error?: string; migrationPending?: boolean }> {
    if (!supabase) return { dispatchedCount: 0, error: 'Supabase not configured' };
    try {
      const eligiblePeers = rankings.filter((r) => r.eligibilityStatus !== 'ineligible');
      if (eligiblePeers.length === 0) return { dispatchedCount: 0 };

      const payload = eligiblePeers.map((r) => ({
        fpo_id: r.fpoId,
        fpo_name: r.fpoName,
        matched_ingredient_id: r.matchedIngredientId ?? null,
        matched_listing_id:
          r.matchedIngredientId?.startsWith('ing-lst-')
            ? r.matchedIngredientId.slice(4)
            : null,
        match_score: r.breakdown.totalScore,
        eligibility_status: r.eligibilityStatus,
        eligibility_summary: r.eligibilitySummary,
      }));

      const { data, error } = await supabase.rpc('dispatch_procurement_request_to_fpos', {
        p_request_id: requestId,
        p_recipients: payload,
      });

      if (error) {
        const migrationPending =
          error.code === 'PGRST202' || error.code === '42883' || error.code === '42P01';
        return { dispatchedCount: 0, error: error.message, migrationPending };
      }

      return { dispatchedCount: Number(data ?? eligiblePeers.length) };
    } catch (e: any) {
      return { dispatchedCount: 0, error: e?.message ?? 'Failed to dispatch request to FPOs' };
    }
  },

  async fetchOpenRequestsForMatching(): Promise<ProcurementRequirement[]> {
    if (!supabase) return [];
    try {
      const { data, error } = await supabase.rpc('get_open_requests_for_matching');
      if (error || !Array.isArray(data)) return [];
      return data.map(mapProcurementRequest);
    } catch {
      return [];
    }
  },

  async publishFpoListingAndMatch(params: {
    listing: Omit<
      FpoProductListing,
      'id' | 'fpoId' | 'fpoName' | 'reservedQuantity' | 'status' | 'createdAt' | 'updatedAt'
    > & { id?: string; fallbackImage?: string };
    matches: ManufacturerListingMatch[];
  }): Promise<{ listing?: FpoProductListing; error?: string; migrationPending?: boolean }> {
    if (!supabase) return { error: 'Supabase not configured' };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { error: 'Authenticated supplier session required' };

      const pListing = {
        id: params.listing.id ?? null,
        raw_material: params.listing.rawMaterial,
        category: params.listing.category,
        quality_grade: params.listing.qualityGrade,
        unit: params.listing.unit,
        available_quantity: Math.round(params.listing.availableQuantity),
        min_order_quantity: Math.max(1, Math.round(params.listing.minOrderQuantity)),
        price_per_unit: Math.round(params.listing.pricePerUnit),
        harvest_available_date: params.listing.harvestAvailableDate,
        expected_delivery_days: Math.max(1, Math.round(params.listing.expectedDeliveryDays)),
        expected_delivery_label: params.listing.expectedDeliveryLabel,
        pickup_delivery_locations: params.listing.pickupDeliveryLocations,
        origin: params.listing.origin,
        lot_id: params.listing.lotId,
        description: params.listing.description,
        product_images: params.listing.productImages,
        quality_certificates: params.listing.qualityCertificates,
        expires_at: params.listing.expiresAt,
        linked_ingredient_id: params.listing.linkedIngredientId ?? null,
        fallback_image: params.listing.fallbackImage ?? '',
      };

      const pMatches = params.matches.map((m) => ({
        request_id: m.requestId,
        manufacturer_id: m.manufacturerId,
        match_score: m.matchScore,
        eligibility_status: m.eligibilityStatus,
        match_summary: m.matchSummary,
      }));

      const { data, error } = await supabase.rpc('publish_fpo_listing_and_match', {
        p_listing: pListing,
        p_matches: pMatches,
      });

      if (error || !data) {
        const migrationPending =
          error?.code === 'PGRST202' || error?.code === '42883' || error?.code === '42P01';
        return {
          error: error?.message ?? 'Unable to publish raw material listing',
          migrationPending,
        };
      }

      return { listing: mapFpoListing(data) };
    } catch (e: any) {
      return { error: e?.message ?? 'Failed to publish FPO raw material listing' };
    }
  },

  async fetchMyFpoListings(): Promise<{
    listings: FpoProductListing[];
    error?: string;
    migrationPending?: boolean;
  }> {
    if (!supabase) return { listings: [], error: 'Supabase not configured' };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { listings: [] };

      const { data, error } = await supabase
        .from('fpo_product_listings')
        .select('*')
        .eq('fpo_id', userRes.user.id)
        .order('created_at', { ascending: false });

      if (error) {
        return {
          listings: [],
          error: error.message,
          migrationPending: error.code === '42P01' || error.code === 'PGRST205',
        };
      }
      return { listings: (data ?? []).map(mapFpoListing) };
    } catch (e: any) {
      return { listings: [], error: e?.message ?? 'Unable to load FPO listings' };
    }
  },

  async fetchActiveMarketplaceListings(): Promise<{
    listings: FpoProductListing[];
    error?: string;
    migrationPending?: boolean;
  }> {
    if (!supabase) return { listings: [], error: 'Supabase not configured' };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) {
        return { listings: [], error: 'Authenticated session required to browse marketplace' };
      }

      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_active_marketplace_listings');
      if (!rpcErr && Array.isArray(rpcData)) {
        return { listings: rpcData.map(mapFpoListing) };
      }

      const migrationPending =
        rpcErr?.code === 'PGRST202' ||
        rpcErr?.code === '42883' ||
        rpcErr?.code === '42P01' ||
        Boolean(rpcErr?.message?.includes('get_active_marketplace_listings'));

      // Never hide real authorization / RLS errors behind a silent empty table select
      if (rpcErr && !migrationPending) {
        return {
          listings: [],
          error: rpcErr.message || 'Unable to verify marketplace access',
          migrationPending: false,
        };
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from('fpo_product_listings')
        .select('*')
        .in('status', ['ACTIVE', 'LOW_STOCK'])
        .gt('available_quantity', 0)
        .gte('expires_at', todayIso)
        .order('created_at', { ascending: false });

      if (error) {
        return {
          listings: [],
          error: error.message || rpcErr?.message,
          migrationPending: migrationPending || error.code === '42P01',
        };
      }

      return { listings: (data ?? []).map(mapFpoListing), migrationPending };
    } catch (e: any) {
      return { listings: [], error: e?.message ?? 'Unable to load marketplace listings' };
    }
  },

  async fetchIncomingManufacturerRequests(): Promise<{
    requests: FpoRequestRecipient[];
    error?: string;
    migrationPending?: boolean;
  }> {
    if (!supabase) return { requests: [], error: 'Supabase not configured' };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { requests: [] };

      const { data, error } = await supabase
        .from('fpo_request_recipients')
        .select('*')
        .eq('fpo_id', userRes.user.id)
        .order('created_at', { ascending: false });

      if (error) {
        return {
          requests: [],
          error: error.message,
          migrationPending: error.code === '42P01' || error.code === 'PGRST205',
        };
      }
      return { requests: (data ?? []).map(mapFpoRequestRecipient) };
    } catch (e: any) {
      return { requests: [], error: e?.message ?? 'Unable to load incoming manufacturer requests' };
    }
  },

  async fetchManufacturerListingMatches(): Promise<{
    matches: ManufacturerListingMatch[];
    error?: string;
  }> {
    if (!supabase) return { matches: [] };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { matches: [] };

      const { data, error } = await supabase
        .from('manufacturer_listing_matches')
        .select('*')
        .eq('manufacturer_id', userRes.user.id)
        .order('created_at', { ascending: false });

      if (error) return { matches: [], error: error.message };
      return { matches: (data ?? []).map(mapListingMatch) };
    } catch (e: any) {
      return { matches: [], error: e?.message ?? 'Unable to load listing matches' };
    }
  },

  async fetchFpoQuotes(): Promise<{ quotes: FpoMarketplaceQuote[]; error?: string }> {
    if (!supabase) return { quotes: [] };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { quotes: [] };

      const { data, error } = await supabase
        .from('fpo_quotes')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) return { quotes: [], error: error.message };
      return { quotes: (data ?? []).map(mapFpoQuote) };
    } catch (e: any) {
      return { quotes: [], error: e?.message ?? 'Unable to load FPO quotes' };
    }
  },

  async fetchProcurementNotifications(): Promise<{
    notifications: ProcurementNotification[];
    error?: string;
  }> {
    if (!supabase) return { notifications: [] };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { notifications: [] };

      const { data, error } = await supabase
        .from('procurement_notifications')
        .select('*')
        .eq('recipient_user_id', userRes.user.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) return { notifications: [], error: error.message };
      return { notifications: (data ?? []).map(mapProcurementNotification) };
    } catch (e: any) {
      return { notifications: [], error: e?.message ?? 'Unable to load procurement notifications' };
    }
  },

  async markProcurementNotificationRead(id: string): Promise<void> {
    if (!supabase) return;
    await supabase.from('procurement_notifications').update({ is_read: true }).eq('id', id);
  },

  async markAllProcurementNotificationsRead(role: 'supplier' | 'manufacturer'): Promise<void> {
    if (!supabase) return;
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    await supabase
      .from('procurement_notifications')
      .update({ is_read: true })
      .eq('recipient_user_id', userRes.user.id)
      .eq('recipient_role', role);
  },

  async respondToIncomingRequest(params: {
    recipientId: string;
    action: 'QUOTE' | 'ACCEPT' | 'DECLINE' | 'DRAFT';
    quotedPrice?: number;
    deliveryCharge?: number;
    paymentTerms?: string;
    note?: string;
  }): Promise<{ quote?: FpoMarketplaceQuote; error?: string }> {
    if (!supabase) return { error: 'Supabase not configured' };
    try {
      const { data, error } = await supabase.rpc('respond_to_incoming_request', {
        p_recipient_id: params.recipientId,
        p_action: params.action,
        p_quoted_price: params.quotedPrice != null ? Math.round(params.quotedPrice) : null,
        p_delivery_charge: Math.round(params.deliveryCharge ?? 0),
        p_payment_terms: params.paymentTerms || '50% advance · Balance within 15 days',
        p_note: params.note || '',
      });

      if (error || !data) {
        return { error: error?.message ?? 'Unable to respond to manufacturer request' };
      }
      return { quote: mapFpoQuote(data) };
    } catch (e: any) {
      return { error: e?.message ?? 'Failed to respond to request' };
    }
  },

  async respondToListingQuote(params: {
    quoteId: string;
    action: 'QUOTE' | 'ACCEPT' | 'DECLINE';
    quotedPrice?: number;
    deliveryCharge?: number;
    paymentTerms?: string;
    note?: string;
  }): Promise<{ quote?: FpoMarketplaceQuote; error?: string }> {
    if (!supabase) return { error: 'Supabase not configured' };
    try {
      const nextStatus: FpoQuoteStatus =
        params.action === 'DECLINE'
          ? 'DECLINED'
          : params.action === 'ACCEPT'
          ? 'ACCEPTED'
          : 'QUOTED';

      const patch: Record<string, unknown> = {
        status: nextStatus,
        delivery_charge: Math.round(params.deliveryCharge ?? 0),
        payment_terms: params.paymentTerms || '50% advance · Balance within 15 days',
      };
      if (params.quotedPrice && params.quotedPrice > 0) {
        patch.quoted_price_per_unit = Math.round(params.quotedPrice);
      }
      if (params.note !== undefined) {
        patch.notes = params.note;
      }

      const { data, error } = await supabase
        .from('fpo_quotes')
        .update(patch)
        .eq('id', params.quoteId)
        .select('*')
        .single();

      if (error || !data) {
        return { error: error?.message ?? 'Unable to update quotation' };
      }

      await supabase.from('procurement_notifications').insert({
        id: `pn-qt-${params.quoteId}-${Date.now()}`,
        recipient_user_id: data.manufacturer_id,
        recipient_role: 'manufacturer',
        event_type: 'QUOTE_SUBMITTED',
        title:
          nextStatus === 'DECLINED'
            ? 'Supplier Declined Supply Inquiry'
            : nextStatus === 'ACCEPTED'
            ? 'Supplier Accepted Supply Request'
            : 'FPO Submitted Counter-Quote',
        body: `${data.fpo_name} ${
          nextStatus === 'DECLINED'
            ? 'declined'
            : nextStatus === 'ACCEPTED'
            ? 'accepted'
            : `quoted ₹${data.quoted_price_per_unit}/${data.unit} for`
        } ${data.quantity} ${data.unit} ${data.raw_material}.`,
        target_route: '/manufacturer/supplier-marketplace',
        reference_id: params.quoteId,
      });

      return { quote: mapFpoQuote(data) };
    } catch (e: any) {
      return { error: e?.message ?? 'Failed to update listing quotation' };
    }
  },

  async requestSupplyFromListing(params: {
    listingId: string;
    quantity: number;
    targetPrice: number;
    deliveryBy: string;
    paymentTerms?: string;
    notes?: string;
    requestId?: string;
  }): Promise<{ quote?: FpoMarketplaceQuote; error?: string }> {
    if (!supabase) return { error: 'Supabase not configured' };
    try {
      const { data, error } = await supabase.rpc('request_supply_from_listing', {
        p_listing_id: params.listingId,
        p_quantity: Math.round(params.quantity),
        p_target_price: Math.round(params.targetPrice),
        p_delivery_by: params.deliveryBy,
        p_payment_terms: params.paymentTerms || '50% advance · Balance within 15 days',
        p_notes: params.notes || '',
        p_request_id: params.requestId ?? null,
      });

      if (error || !data) {
        return { error: error?.message ?? 'Unable to send supply request' };
      }
      return { quote: mapFpoQuote(data) };
    } catch (e: any) {
      return { error: e?.message ?? 'Failed to send supply request' };
    }
  },

  async createPoFromMarketplaceListing(params: {
    listingId: string;
    quantity: number;
    deliveryBy: string;
    deliveryAddress: string;
    deliveryCharge?: number;
    paymentTerms?: string;
    requestId?: string;
    idempotencyKey?: string;
  }): Promise<{ order?: SupplierOrder; error?: string }> {
    if (!supabase) return { error: 'Supabase not configured' };
    try {
      const { data, error } = await supabase.rpc('create_po_from_marketplace_listing', {
        p_listing_id: params.listingId,
        p_quantity: Math.round(params.quantity),
        p_delivery_by: params.deliveryBy,
        p_delivery_address: params.deliveryAddress,
        p_delivery_charge: Math.round(params.deliveryCharge ?? 2500),
        p_payment_terms: params.paymentTerms || '50% advance · Balance within 15 days',
        p_request_id: params.requestId ?? null,
        p_idempotency_key: params.idempotencyKey || `po-lst-${params.listingId}-${Date.now()}`,
      });

      if (error || !data) {
        return { error: error?.message ?? 'Unable to create purchase order from listing' };
      }
      return { order: mapSupplierOrder(data) };
    } catch (e: any) {
      return { error: e?.message ?? 'Failed to create purchase order from listing' };
    }
  },

  async updateMarketplacePoStatus(
    orderId: string,
    nextStatus: 'CONFIRMED' | 'PREPARING' | 'DISPATCHED' | 'COMPLETED'
  ): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('update_marketplace_po_status', {
      p_order_id: orderId,
      p_next_status: nextStatus,
    });
  },

  subscribeToMarketplaceRealtime(
    userId: string,
    onEvent: (event: {
      table: string;
      notification?: ProcurementNotification;
    }) => void
  ): () => void {
    if (!supabase || !userId) return () => {};

    const channel = supabase
      .channel(`picklepro-marketplace-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'procurement_notifications',
          filter: `recipient_user_id=eq.${userId}`,
        },
        (payload) => {
          const notif =
            payload.new && typeof payload.new === 'object'
              ? mapProcurementNotification(payload.new)
              : undefined;
          onEvent({ table: 'procurement_notifications', notification: notif });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'fpo_request_recipients',
          filter: `fpo_id=eq.${userId}`,
        },
        () => onEvent({ table: 'fpo_request_recipients' })
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'fpo_product_listings',
        },
        () => onEvent({ table: 'fpo_product_listings' })
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'fpo_quotes',
        },
        () => onEvent({ table: 'fpo_quotes' })
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'purchase_orders',
        },
        () => onEvent({ table: 'purchase_orders' })
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'manufacturer_listing_matches',
          filter: `manufacturer_id=eq.${userId}`,
        },
        () => onEvent({ table: 'manufacturer_listing_matches' })
      )
      .subscribe();

    return () => {
      if (supabase) {
        supabase.removeChannel(channel).catch(() => {});
      }
    };
  },
};

