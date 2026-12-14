import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  AppNotification,
  AuditLogEntry,
  BatchDateHistoryEntry,
  BatchMaterialReturn,
  BatchPackagingLine,
  BatchQualityCheckItem,
  BatchStatusHistoryEntry,
  BatchTimelineEvent,
  ChatMessage,
  Conversation,
  FinishedBatchInventoryLot,
  FinishedGoodSku,
  FpoMarketplaceQuote,
  FpoProductListing,
  FpoQuoteStatus,
  FpoRankingResult,
  FpoRequestRecipient,
  InvoiceRecord,
  ManufacturerComplaint,
  ManufacturerInventoryLot,
  ManufacturerListingMatch,
  NotebookDigitizationRecord,
  PickleRecipe,
  PlantEmployee,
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
  WholesaleShopProspect,
  RepackagingJob,
  WholesaleOffer,
  WholesaleOrder,
} from '@/types';
import {
  dedupeById,
  extractMatchedListingId,
  mergeListingsIntoFpoInventory,
  selectDispatchableRankings,
} from '@/services/procurementWorkflow';

async function callProcurementApi<T = any>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {}
): Promise<{ ok: boolean; data?: T; error?: string; unavailable?: boolean }> {
  if (!supabase || typeof fetch !== 'function' || typeof window === 'undefined') {
    return { ok: false, unavailable: true };
  }
  try {
    const { data: sessionRes } = await supabase.auth.getSession();
    const token = sessionRes.session?.access_token;
    if (!token) {
      return { ok: false, error: 'Authenticated session required' };
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const payload = await res.json().catch(() => ({}));
    if (res.status === 404 || res.status === 503) {
      return { ok: false, unavailable: true, error: payload?.error };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: payload?.error ?? `Procurement API error (${res.status})`,
      };
    }
    return { ok: true, data: payload as T };
  } catch {
    return { ok: false, unavailable: true };
  }
}

export interface B2BSyncPayload {
  supplierIngredients?: SupplierIngredient[];
  quotations?: QuotationRequest[];
  supplierOrders?: SupplierOrder[];
  shipments?: ShipmentTracking[];
  qualityRecords?: QualityRecord[];
  invoices?: InvoiceRecord[];
  batches?: ProductionBatch[];
  pickleRecipes?: PickleRecipe[];
  inventoryLots?: ManufacturerInventoryLot[];
  plantEmployees?: PlantEmployee[];
  finishedGoods?: FinishedGoodSku[];
  finishedInventoryLots?: FinishedBatchInventoryLot[];
  digitizedNotebooks?: NotebookDigitizationRecord[];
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
    actualKg: Number(r.actual_kg ?? 0),
    operator: r.operator,
    startedAt: r.started_at,
    status: r.status,
    validations: Array.isArray(r.validations) ? r.validations : [],
    lotsUsed: Array.isArray(r.lots_used) ? r.lots_used : [],
    isDraft: r.is_draft != null ? Boolean(r.is_draft) : undefined,
    batchType: r.batch_type ?? undefined,
    productId: r.product_id ?? undefined,
    recipeId: r.recipe_id ?? undefined,
    productionLocation: r.production_location ?? undefined,
    productionNotes: r.production_notes ?? undefined,
    timezone: r.timezone ?? undefined,
    team: r.team && typeof r.team === 'object' && Object.keys(r.team).length > 0 ? r.team : undefined,
    allocations: Array.isArray(r.allocations) && r.allocations.length > 0 ? r.allocations : undefined,
    stages: Array.isArray(r.stages) && r.stages.length > 0 ? r.stages : undefined,
    curing: r.curing && typeof r.curing === 'object' && Object.keys(r.curing).length > 0 ? r.curing : undefined,
    qualityPlan: Array.isArray(r.quality_plan) && r.quality_plan.length > 0 ? r.quality_plan : undefined,
    packagingPlan:
      r.packaging_plan && typeof r.packaging_plan === 'object' && Object.keys(r.packaging_plan).length > 0
        ? r.packaging_plan
        : undefined,
    packagingLines: Array.isArray(r.packaging_lines) && r.packaging_lines.length > 0 ? r.packaging_lines : undefined,
    reconciliation:
      r.reconciliation && typeof r.reconciliation === 'object' && Object.keys(r.reconciliation).length > 0
        ? r.reconciliation
        : undefined,
    releaseRecord:
      r.release_record && typeof r.release_record === 'object' && Object.keys(r.release_record).length > 0
        ? r.release_record
        : undefined,
    manufacturingDate: r.manufacturing_date ? String(r.manufacturing_date).slice(0, 10) : undefined,
    expiryDate: r.expiry_date ? String(r.expiry_date).slice(0, 10) : undefined,
    releasedAt: r.released_at ?? undefined,
    releasedBy: r.released_by ?? undefined,
    publishedToShop: r.published_to_shop != null ? Boolean(r.published_to_shop) : undefined,
    materialReturns: Array.isArray(r.material_returns) && r.material_returns.length > 0 ? r.material_returns : undefined,
    timelineEvents: Array.isArray(r.timeline_events) && r.timeline_events.length > 0 ? r.timeline_events : undefined,
    dates: r.dates && typeof r.dates === 'object' && Object.keys(r.dates).length > 0 ? r.dates : undefined,
    statusHistory:
      Array.isArray(r.status_history) && r.status_history.length > 0 ? r.status_history : undefined,
  };
}

function mapFinishedInventoryLot(r: any): FinishedBatchInventoryLot {
  return {
    id: String(r.id),
    batchId: String(r.batch_id),
    productId: String(r.product_id),
    productName: r.product_name ?? '',
    jarSize: r.jar_size ?? '500 g',
    jarGrams: Number(r.jar_grams ?? 500),
    acceptedJars: Number(r.accepted_jars ?? 0),
    reservedJars: Number(r.reserved_jars ?? 0),
    soldJars: Number(r.sold_jars ?? 0),
    sellingPrice: Number(r.selling_price ?? 249),
    manufacturingDate: r.manufacturing_date ? String(r.manufacturing_date).slice(0, 10) : '',
    expiryDate: r.expiry_date ? String(r.expiry_date).slice(0, 10) : '',
    batchCode: r.batch_code ?? String(r.batch_id),
    labelVersion: r.label_version ?? '',
    storageInstructions: r.storage_instructions ?? '',
    shelfLifeLabel: r.shelf_life_label ?? '',
    releasedAt: r.released_at ?? new Date().toISOString(),
    releasedBy: r.released_by ?? '',
    publishedToShop: Boolean(r.published_to_shop),
    publishedAt: r.published_at ?? undefined,
    status: r.status ?? 'Released',
    statusReason: r.status_reason ?? undefined,
  };
}

function mapInventoryLot(r: any): ManufacturerInventoryLot {
  return {
    id: String(r.id),
    materialName: r.material_name,
    supplierName: r.supplier_name,
    lotId: r.lot_id,
    availableQty: Number(r.available_qty ?? 0),
    reservedQty: Number(r.reserved_qty ?? 0),
    unit: r.unit ?? 'kg',
    purchaseDate: r.purchase_date ? String(r.purchase_date).slice(0, 10) : '',
    dispatchDate: r.dispatch_date ? String(r.dispatch_date).slice(0, 10) : undefined,
    receivedDate: r.received_date ? String(r.received_date).slice(0, 10) : '',
    inspectionDate: r.inspection_date ? String(r.inspection_date).slice(0, 10) : '',
    acceptanceDate: r.acceptance_date ? String(r.acceptance_date).slice(0, 10) : undefined,
    expiryDate: r.expiry_date ? String(r.expiry_date).slice(0, 10) : undefined,
    qualityStatus: r.quality_status ?? 'Accepted',
    storageLocation: r.storage_location ?? 'Jeedimetla Store',
  };
}

function mapPlantEmployee(r: any): PlantEmployee {
  return {
    id: String(r.id),
    employeeCode: r.employee_code ?? '',
    fullName: r.full_name,
    role: r.role,
    shift: r.shift ?? 'Morning Shift (06:00 - 14:00)',
    unitName: r.unit_name ?? 'Jeedimetla Unit A',
    isActive: r.is_active != null ? Boolean(r.is_active) : true,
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
      const apiRes = await callProcurementApi<{ ok: boolean; notifications?: any[] }>(
        '/api/procurement/supplier-inbox',
        { method: 'GET' }
      );
      if (apiRes.ok && Array.isArray(apiRes.data?.notifications)) {
        return apiRes.data!.notifications.map(mapNotification);
      }
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userRes.user.id)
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

      // Optional Phase 1 & Phase 2 production tables (gracefully ignored if migration has not run yet)
      let pickleRecipes: PickleRecipe[] | undefined;
      let inventoryLots: ManufacturerInventoryLot[] | undefined;
      let plantEmployees: PlantEmployee[] | undefined;
      let finishedInventoryLots: FinishedBatchInventoryLot[] | undefined;
      let digitizedNotebooks: NotebookDigitizationRecord[] | undefined;
      let dateHistoryByBatch: Record<string, BatchDateHistoryEntry[]> = {};
      let timelineByBatch: Record<string, BatchTimelineEvent[]> = {};

      try {
        const [recRes, recIngRes, recStgRes, lotsRes, empRes, dhRes, finLotsRes, evtRes, nbRes] = await Promise.all([
          supabase.from('pickle_recipes').select('*').order('created_at', { ascending: true }),
          supabase.from('recipe_ingredients').select('*').order('sort_order', { ascending: true }),
          supabase.from('recipe_stages').select('*').order('stage_number', { ascending: true }),
          supabase.from('manufacturer_inventory_lots').select('*').order('material_name', { ascending: true }),
          supabase.from('manufacturer_employees').select('*').eq('is_active', true),
          supabase.from('batch_date_history').select('*').order('recorded_at', { ascending: false }),
          supabase.from('finished_inventory_lots').select('*').order('expiry_date', { ascending: true }),
          supabase.from('batch_timeline_events').select('*').order('recorded_at', { ascending: false }),
          supabase.from('notebook_digitizations').select('*').order('created_at', { ascending: false }),
        ]);

        if (!recRes.error && Array.isArray(recRes.data) && recRes.data.length > 0) {
          const ingRows = !recIngRes.error && Array.isArray(recIngRes.data) ? recIngRes.data : [];
          const stgRows = !recStgRes.error && Array.isArray(recStgRes.data) ? recStgRes.data : [];
          pickleRecipes = recRes.data.map((r: any) => ({
            id: String(r.id),
            productId: r.product_id,
            productName: r.product_name,
            recipeName: r.recipe_name,
            version: r.version,
            approvalStatus: r.approval_status,
            baseYieldKg: Number(r.base_yield_kg ?? 50),
            curingRequired: Boolean(r.curing_required),
            curingMethod: r.curing_method ?? 'Not Applicable',
            defaultCuringDays: Number(r.default_curing_days ?? 0),
            shelfLifeMonths: Number(r.shelf_life_months ?? 12),
            shelfLifeLabel: r.shelf_life_label ?? `${Number(r.shelf_life_months ?? 12)} months from packaging`,
            qualityChecks: Array.isArray(r.quality_checks) ? r.quality_checks : [],
            defaultPackaging: r.default_packaging ?? {},
            ingredients: ingRows
              .filter((ri: any) => ri.recipe_id === r.id)
              .map((ri: any) => ({
                id: String(ri.id),
                ingredientName: ri.ingredient_name,
                quantity: Number(ri.quantity),
                unit: ri.unit,
                isOptional: Boolean(ri.is_optional),
                sortOrder: Number(ri.sort_order ?? 0),
              })),
            stages: stgRows
              .filter((rs: any) => rs.recipe_id === r.id)
              .map((rs: any) => ({
                id: String(rs.id),
                stageNumber: Number(rs.stage_number),
                title: rs.title,
                description: rs.description ?? '',
                defaultDurationHours: Number(rs.default_duration_hours ?? 2),
                requiresSupervisorVerification: Boolean(rs.requires_supervisor_verification),
              })),
            notes: r.notes ?? '',
          }));
        }

        if (!lotsRes.error && Array.isArray(lotsRes.data) && lotsRes.data.length > 0) {
          inventoryLots = lotsRes.data.map(mapInventoryLot);
        }
        if (!empRes.error && Array.isArray(empRes.data) && empRes.data.length > 0) {
          plantEmployees = empRes.data.map(mapPlantEmployee);
        }
        if (!dhRes.error && Array.isArray(dhRes.data)) {
          for (const d of dhRes.data) {
            const bid = String(d.batch_id);
            if (!dateHistoryByBatch[bid]) dateHistoryByBatch[bid] = [];
            dateHistoryByBatch[bid].push({
              id: String(d.id),
              domain: d.domain,
              eventLabel: d.event_label,
              dateKind: d.date_kind,
              recordedAt: d.recorded_at,
              actorName: d.actor_name ?? '',
              note: d.note ?? undefined,
            });
          }
        }
        if (!finLotsRes.error && Array.isArray(finLotsRes.data)) {
          finishedInventoryLots = finLotsRes.data.map(mapFinishedInventoryLot);
        }
        if (!evtRes.error && Array.isArray(evtRes.data)) {
          for (const ev of evtRes.data) {
            const bid = String(ev.batch_id);
            if (!timelineByBatch[bid]) timelineByBatch[bid] = [];
            timelineByBatch[bid].push({
              id: String(ev.id),
              batchId: bid,
              eventType: ev.event_type ?? '',
              actorName: ev.actor_name ?? '',
              actorRole: ev.actor_role ?? '',
              recordedAt: ev.recorded_at ?? new Date().toISOString(),
              previousValue: ev.previous_value ?? '',
              newValue: ev.new_value ?? '',
              reason: ev.reason ?? '',
            });
          }
        }
        if (!nbRes.error && Array.isArray(nbRes.data)) {
          digitizedNotebooks = nbRes.data.map((r: any) => {
            const rawStatus = r.approval_status;
            const approvalStatus =
              rawStatus === 'Approved' || rawStatus === 'Rejected'
                ? rawStatus
                : 'Pending Approval';
            return {
              id: String(r.id),
              title: String(r.title ?? 'Handwritten Sales Register'),
              sourceFileName: String(r.source_file_name ?? ''),
              mimeType: String(r.mime_type ?? 'image/jpeg'),
              detectedColumns: Array.isArray(r.detected_columns) ? r.detected_columns : [],
              entries: Array.isArray(r.entries) ? r.entries : [],
              reportedTotalQty: r.reported_total_qty ?? '',
              reportedTotalSales: r.reported_total_sales ?? '',
              calculatedTotalQty: Number(r.calculated_total_qty ?? 0),
              calculatedTotalSales: Number(r.calculated_total_sales ?? 0),
              confirmedBy: String(r.confirmed_by ?? ''),
              createdAt: String(r.created_at ?? new Date().toISOString()),
              approvalStatus,
              approvedBy: r.approved_by ?? undefined,
              approvedAt: r.approved_at ?? undefined,
              approvalNote: r.approval_note ?? undefined,
              approvalHistory: Array.isArray(r.approval_history) ? r.approval_history : [],
              sourceFingerprint: r.source_fingerprint ?? undefined,
            };
          });
        }
      } catch {
        // Optional Phase 1/2 tables not migrated yet; client seed defaults remain active
      }

      const mappedBatches =
        !batRes.error && batRes.data && batRes.data.length > 0
          ? batRes.data.map((r: any) => {
              const b = mapBatch(r);
              if (dateHistoryByBatch[b.id]?.length) {
                b.dateHistory = dateHistoryByBatch[b.id];
              }
              if (timelineByBatch[b.id]?.length) {
                b.timelineEvents = timelineByBatch[b.id];
              }
              return b;
            })
          : undefined;

      return {
        supplierIngredients: !ingRes.error && ingRes.data && ingRes.data.length > 0 ? ingRes.data.map(mapIngredient) : undefined,
        quotations: !qtRes.error && qtRes.data && qtRes.data.length > 0 ? qtRes.data.map(mapQuotation) : undefined,
        supplierOrders: !poRes.error && poRes.data && poRes.data.length > 0 ? poRes.data.map(mapSupplierOrder) : undefined,
        shipments: !shpRes.error && shpRes.data && shpRes.data.length > 0 ? shpRes.data.map(mapShipment) : undefined,
        qualityRecords: !qcRes.error && qcRes.data && qcRes.data.length > 0 ? qcRes.data.map(mapQuality) : undefined,
        invoices: !invRes.error && invRes.data && invRes.data.length > 0 ? invRes.data.map(mapInvoice) : undefined,
        batches: mappedBatches,
        pickleRecipes,
        inventoryLots,
        plantEmployees,
        finishedGoods: !fgRes.error && fgRes.data && fgRes.data.length > 0 ? fgRes.data.map(mapFinishedGood) : undefined,
        finishedInventoryLots,
        digitizedNotebooks,
        manufacturerComplaints: !cmpRes.error && cmpRes.data && cmpRes.data.length > 0 ? cmpRes.data.map(mapMfgComplaint) : undefined,
        auditLogs: !audRes.error && audRes.data && audRes.data.length > 0 ? audRes.data.map(mapAuditLog) : undefined,
        conversations: !convRes.error && convRes.data && convRes.data.length > 0 ? convRes.data.map(mapConversation) : undefined,
        chatMessages: !msgRes.error && msgRes.data && msgRes.data.length > 0 ? msgRes.data.map(mapChatMessage) : undefined,
        notifications: !notifRes.error && Array.isArray(notifRes.data) ? notifRes.data.map(mapNotification) : undefined,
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
    const row = {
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
    };
    const { error } = await supabase.from('supplier_ingredients').upsert(row);
    if (error) {
      // Fallback if supplier_profiles FK or optional columns differ in an older schema
      const { fpo_id: _omitFpo, ...fallbackRow } = row;
      await supabase.from('supplier_ingredients').upsert(fallbackRow);
    }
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
    const basePayload = {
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
    };

    const phase1Payload = {
      ...basePayload,
      is_draft: Boolean(batch.isDraft),
      batch_type: batch.batchType ?? 'Regular',
      product_id: batch.productId ?? null,
      recipe_id: batch.recipeId ?? null,
      production_location: batch.productionLocation ?? 'Jeedimetla Plant · Unit A',
      production_notes: batch.productionNotes ?? '',
      timezone: batch.timezone ?? 'Asia/Kolkata',
      team: batch.team ?? {},
      allocations: batch.allocations ?? [],
      stages: batch.stages ?? [],
      curing: batch.curing ?? {},
      quality_plan: batch.qualityPlan ?? [],
      packaging_plan: batch.packagingPlan ?? {},
      dates: batch.dates ?? {},
      status_history: batch.statusHistory ?? [],
      updated_at: new Date().toISOString(),
    };

    const phase2Res = await supabase.from('production_batches').upsert({
      ...phase1Payload,
      packaging_lines: batch.packagingLines ?? [],
      reconciliation: batch.reconciliation ?? {},
      release_record: batch.releaseRecord ?? {},
      manufacturing_date: batch.manufacturingDate ?? null,
      expiry_date: batch.expiryDate ?? null,
      released_at: batch.releasedAt ?? null,
      released_by: batch.releasedBy ?? null,
      published_to_shop: Boolean(batch.publishedToShop),
      material_returns: batch.materialReturns ?? [],
      timeline_events: batch.timelineEvents ?? [],
    });

    if (phase2Res.error) {
      const phase1Res = await supabase.from('production_batches').upsert(phase1Payload);
      if (phase1Res.error) {
        await supabase.from('production_batches').upsert(basePayload);
      }
    }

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

  async saveStructuredProductionBatch(
    batch: ProductionBatch,
    audit: AuditLogEntry,
    newDateEntries: BatchDateHistoryEntry[] = [],
    newStatusEntry?: BatchStatusHistoryEntry,
    updatedLots: ManufacturerInventoryLot[] = [],
    newTimelineEvent?: BatchTimelineEvent,
    newMaterialReturn?: BatchMaterialReturn
  ): Promise<{ persistedToDb: boolean; error?: string }> {
    if (!supabase) return { persistedToDb: false };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { persistedToDb: false };
      const ownerId = userRes.user.id;

      await this.upsertProductionBatch(batch, audit);

      if (batch.allocations && batch.allocations.length > 0) {
        await supabase.from('batch_allocations').upsert(
          batch.allocations.map((a) => ({
            id: `${batch.id}-${a.id}`,
            batch_id: batch.id,
            owner_id: ownerId,
            ingredient_name: a.ingredientName,
            required_qty: a.requiredQty,
            planned_qty: a.plannedQty,
            allocated_qty: a.allocatedQty,
            actual_consumed_qty: a.actualConsumedQty ?? null,
            unit: a.unit,
            lot_record_id: a.selectedLots[0]?.lotRecordId ?? null,
            lot_code: a.selectedLots.map((l) => l.lotId).join(', '),
            available_qty_snapshot: a.selectedLots.reduce((s, l) => s + l.availableSnapshot, 0),
            variance_qty: a.varianceQty,
            allocation_status: a.allocationStatus,
            deviation_reason: a.deviationReason,
            deviation_approved: a.deviationApproved,
            deviation_approved_by: a.deviationApprovedBy,
            allocated_at: batch.isDraft ? null : new Date().toISOString(),
          }))
        );
      }

      if (batch.stages && batch.stages.length > 0) {
        await supabase.from('batch_process_stages').upsert(
          batch.stages.map((st) => ({
            id: `${batch.id}-${st.id}`,
            batch_id: batch.id,
            owner_id: ownerId,
            stage_number: st.stageNumber,
            title: st.title,
            assigned_operator: st.assignedOperator,
            planned_start_at: st.plannedStartAt,
            actual_start_at: st.actualStartAt ?? null,
            expected_completion_at: st.expectedCompletionAt,
            actual_completion_at: st.actualCompletionAt ?? null,
            actual_quantity_kg: st.actualQuantityKg ?? null,
            rejected_quantity_kg: st.rejectedQuantityKg ?? null,
            wastage_quantity_kg: st.wastageQuantityKg ?? null,
            equipment_used: st.equipmentUsed ?? '',
            status: st.status,
            observations: st.observations,
            photo_uri: st.photoUri ?? '',
            supervisor_verified: st.supervisorVerified,
            verified_by: st.verifiedBy ?? '',
            verified_at: st.verifiedAt ?? null,
          }))
        );
      }

      if (batch.curing) {
        await supabase.from('batch_curing_plans').upsert({
          batch_id: batch.id,
          owner_id: ownerId,
          curing_required: batch.curing.curingRequired,
          method: batch.curing.method,
          vessel_id: batch.curing.vesselId,
          start_at: batch.curing.startDateTime || null,
          expected_duration_days: batch.curing.expectedDurationDays,
          expected_completion_at: batch.curing.expectedCompletionDate || null,
          planned_inspection_dates: batch.curing.plannedInspectionDates,
          actual_inspection_dates: batch.curing.actualInspectionDates,
          revised_completion_at: batch.curing.revisedCompletionDate ?? null,
          extension_reason: batch.curing.extensionReason ?? '',
          extended_by: batch.curing.extendedBy ?? '',
          extended_at: batch.curing.extendedAt ?? null,
          actual_completion_at: batch.curing.actualCompletionDate ?? null,
          final_approval_at: batch.curing.finalApprovalDate ?? null,
          approved_by: batch.curing.approvedBy ?? '',
          status: batch.curing.status,
        });
      }

      if (batch.qualityPlan && batch.qualityPlan.length > 0) {
        await supabase.from('batch_quality_checks').upsert(
          batch.qualityPlan.map((q: BatchQualityCheckItem) => ({
            id: `${batch.id}-${q.id}`,
            batch_id: batch.id,
            owner_id: ownerId,
            name: q.name,
            applicable: q.applicable,
            expected_criteria: q.expectedCriteria || q.acceptanceCriteria,
            actual_result: q.actualResult ?? '',
            status: q.status,
            inspector_name: q.checkedBy ?? '',
            inspected_at: q.checkedAt ?? null,
            observations: q.notes ?? '',
            evidence_uri: q.evidenceUri ?? '',
            corrective_action: q.correctiveAction ?? '',
            reinspection_result: q.reinspectionResult ?? '',
            reinspected_at: q.reinspectedAt ?? null,
            approval_status: q.approvalStatus ?? 'Pending',
          }))
        );
      }

      if (batch.packagingPlan) {
        await supabase.from('batch_packaging_plans').upsert({
          batch_id: batch.id,
          owner_id: ownerId,
          packaging_type: batch.packagingPlan.packagingType,
          jar_material: batch.packagingPlan.jarMaterial,
          jar_size: batch.packagingPlan.jarSize,
          planned_jars: batch.packagingPlan.plannedJars,
          packaging_material_lot: batch.packagingPlan.packagingMaterialLot,
          label_version: batch.packagingPlan.labelVersion,
          batch_code: batch.packagingPlan.batchCode,
          storage_instructions: batch.packagingPlan.storageInstructions,
          planned_date: batch.packagingPlan.plannedDate || null,
          start_date: batch.packagingPlan.startDate ?? null,
          completion_date: batch.packagingPlan.completionDate ?? null,
          filling_date: batch.packagingPlan.fillingDate ?? null,
          final_inspection_date: batch.packagingPlan.finalInspectionDate ?? null,
        });
      }

      if (batch.packagingLines && batch.packagingLines.length > 0) {
        await supabase.from('batch_packaging_lines').upsert(
          batch.packagingLines.map((line: BatchPackagingLine) => ({
            id: `${batch.id}-${line.id}`,
            batch_id: batch.id,
            owner_id: ownerId,
            jar_size: line.jarSize,
            jar_grams: line.jarGrams,
            jars_filled: line.jarsFilled,
            accepted_jars: line.acceptedJars,
            rejected_jars: line.rejectedJars,
            packaging_wastage_kg: line.packagingWastageKg,
            material_lot: line.materialLot,
            label_version: line.labelVersion,
            batch_code: line.batchCode,
            packaging_start_at: line.packagingStartDate ?? null,
            filling_date: line.fillingDate ?? null,
            packaging_end_at: line.packagingCompletionDate ?? null,
            final_inspection_passed: line.finalInspectionPassed,
            final_inspection_at: line.finalInspectionDate ?? null,
            approved_date: line.approvedDate ?? null,
          }))
        );
      }

      if (batch.reconciliation) {
        await supabase.from('batch_reconciliations').upsert({
          batch_id: batch.id,
          owner_id: ownerId,
          target_kg: batch.reconciliation.targetKg,
          prepared_kg: batch.reconciliation.preparedKg,
          finished_kg: batch.reconciliation.finishedKg,
          samples_kg: batch.reconciliation.samplesKg,
          process_wastage_kg: batch.reconciliation.processWastageKg,
          packaging_loss_kg: batch.reconciliation.packagingLossKg,
          rejected_kg: batch.reconciliation.rejectedKg,
          accepted_kg: batch.reconciliation.acceptedKg,
          packaged_kg: batch.reconciliation.packagedKg,
          remaining_unpackaged_kg: batch.reconciliation.remainingUnpackagedKg,
          variance_kg: batch.reconciliation.varianceKg,
          variance_explanation: batch.reconciliation.varianceExplanation,
        });
      }

      if (newDateEntries.length > 0) {
        await supabase.from('batch_date_history').upsert(
          newDateEntries.map((d) => ({
            id: d.id,
            batch_id: batch.id,
            owner_id: ownerId,
            domain: d.domain,
            event_label: d.eventLabel,
            date_kind: d.dateKind,
            recorded_at: d.recordedAt,
            actor_name: d.actorName,
            note: d.note ?? '',
          }))
        );
      }

      if (newStatusEntry) {
        await supabase.from('batch_status_history').upsert({
          id: newStatusEntry.id,
          batch_id: batch.id,
          owner_id: ownerId,
          from_status: newStatusEntry.fromStatus,
          to_status: newStatusEntry.toStatus,
          changed_by: newStatusEntry.changedBy,
          reason: newStatusEntry.reason,
          created_at: newStatusEntry.createdAt,
        });
      }

      if (newTimelineEvent) {
        await supabase.from('batch_timeline_events').upsert({
          id: newTimelineEvent.id,
          batch_id: batch.id,
          owner_id: ownerId,
          event_type: newTimelineEvent.eventType,
          actor_name: newTimelineEvent.actorName,
          actor_role: newTimelineEvent.actorRole,
          recorded_at: newTimelineEvent.recordedAt,
          previous_value: newTimelineEvent.previousValue,
          new_value: newTimelineEvent.newValue,
          reason: newTimelineEvent.reason,
        });
      }

      if (newMaterialReturn) {
        await supabase.from('batch_material_returns').upsert({
          id: newMaterialReturn.id,
          batch_id: batch.id,
          owner_id: ownerId,
          allocation_id: newMaterialReturn.allocationId,
          lot_record_id: newMaterialReturn.lotRecordId,
          lot_code: newMaterialReturn.lotCode,
          ingredient_name: newMaterialReturn.ingredientName,
          returned_qty: newMaterialReturn.returnedQty,
          unit: newMaterialReturn.unit,
          reason: newMaterialReturn.reason,
          returned_by: newMaterialReturn.returnedBy,
          returned_at: newMaterialReturn.returnedAt,
        });
      }

      if (updatedLots.length > 0) {
        for (const lot of updatedLots) {
          await supabase
            .from('manufacturer_inventory_lots')
            .update({
              available_qty: lot.availableQty,
              reserved_qty: lot.reservedQty,
              updated_at: new Date().toISOString(),
            })
            .eq('id', lot.id);
        }
      }

      return { persistedToDb: true };
    } catch (err: any) {
      return { persistedToDb: false, error: err?.message };
    }
  },

  async releaseProductionBatchRemote(params: {
    batchId: string;
    approverName: string;
    approverRole: 'QA Inspector' | 'Supervisor';
    reason: string;
    manufacturingDate: string;
    expiryDate: string;
    lots: FinishedBatchInventoryLot[];
  }): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: true };
    try {
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session?.access_token) return { ok: true };
      const { error } = await supabase.rpc('release_production_batch', {
        p_batch_id: params.batchId,
        p_approver_name: params.approverName,
        p_approver_role: params.approverRole,
        p_reason: params.reason,
        p_manufacturing_date: params.manufacturingDate,
        p_expiry_date: params.expiryDate,
        p_lots: params.lots,
      });
      if (error && !error.message?.includes('release_production_batch')) {
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch {
      return { ok: true };
    }
  },

  async publishBatchToShopRemote(params: {
    batchId: string;
    actorName: string;
    actorRole: 'QA Inspector' | 'Supervisor';
  }): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: true };
    try {
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session?.access_token) return { ok: true };
      const { error } = await supabase.rpc('publish_batch_to_shop', {
        p_batch_id: params.batchId,
        p_actor_name: params.actorName,
        p_actor_role: params.actorRole,
      });
      if (error && !error.message?.includes('publish_batch_to_shop')) {
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch {
      return { ok: true };
    }
  },

  async updateFinishedLotStatusRemote(
    batchId: string,
    status: FinishedBatchInventoryLot['status'],
    reason: string
  ): Promise<void> {
    if (!supabase) return;
    try {
      await supabase
        .from('finished_inventory_lots')
        .update({
          status,
          published_to_shop: status === 'Published',
          status_reason: reason,
          updated_at: new Date().toISOString(),
        })
        .eq('batch_id', batchId);
    } catch {
      // Optional table fallback
    }
  },

  async consumeShopInventoryFefoRemote(
    items: Array<{ productId: string; sizeLabel: string; quantity: number }>
  ): Promise<void> {
    if (!supabase) return;
    try {
      for (const item of items) {
        await supabase.rpc('consume_shop_inventory_fefo', {
          p_product_id: item.productId,
          p_jar_size: item.sizeLabel,
          p_quantity: item.quantity,
        });
      }
    } catch {
      // Graceful fallback when RPC not yet migrated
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

      const mapRpcFpoRow = (row: any): RegisteredFpoRecord => {
        const city = row.city ?? '';
        const district = row.district ?? '';
        const state = row.state ?? '';
        const locationLabel = [city || district, state].filter(Boolean).join(', ') || 'Registered FPO';
        const baseInventory = Array.isArray(row.inventory) ? row.inventory.map(mapIngredient) : [];
        const activeListings = Array.isArray(row.listings) ? row.listings.map(mapFpoListing) : [];
        const mergedInventory = mergeListingsIntoFpoInventory(baseInventory, activeListings);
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
          inventory: mergedInventory,
          qualityRecords: Array.isArray(row.quality_records) ? row.quality_records.map(mapQuality) : [],
          shipments: Array.isArray(row.shipments) ? row.shipments.map(mapShipment) : [],
          quotations: Array.isArray(row.quotations) ? row.quotations.map(mapQuotation) : [],
        };
      };

      // Primary web path: authenticated server endpoint returns full FPO profiles + supplier_ingredients + active fpo_product_listings
      const apiRes = await callProcurementApi<{ ok: boolean; fpos?: any[] }>(
        '/api/procurement/registered-fpos',
        { method: 'GET' }
      );
      if (apiRes.ok && Array.isArray(apiRes.data?.fpos)) {
        return { fpos: apiRes.data!.fpos.map(mapRpcFpoRow) };
      }

      // Secondary path: SECURITY DEFINER RPC returning safe non-PII FPO directory + operational history
      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_registered_fpos_for_procurement');
      if (!rpcErr && Array.isArray(rpcData)) {
        return { fpos: rpcData.map(mapRpcFpoRow) };
      }

      // Fallback direct Supabase table query if the new RPC hasn't been deployed yet (never uses mock FPOs)
      const migrationPending =
        rpcErr?.code === 'PGRST202' ||
        rpcErr?.code === '42883' ||
        Boolean(rpcErr?.message?.includes('get_registered_fpos_for_procurement'));

      const [spRes, ingRes, lstRes, qcRes, shpRes, qtRes] = await Promise.all([
        supabase
          .from('supplier_profiles')
          .select('id, org_name, supplier_type, contact_person, email, mobile, verification_status, aadhaar_verified'),
        supabase.from('supplier_ingredients').select('*'),
        supabase.from('fpo_product_listings').select('*'),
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
      const listings = !lstRes.error && Array.isArray(lstRes.data) ? lstRes.data.map(mapFpoListing) : [];
      const qcs = (qcRes.data ?? []).map(mapQuality);
      const ships = (shpRes.data ?? []).map(mapShipment);
      const quotes = (qtRes.data ?? []).map(mapQuotation);
      const rawProfiles = spRes.data ?? [];

      const byFpo = new Map<string, RegisteredFpoRecord>();
      const listingsByFpo = new Map<string, FpoProductListing[]>();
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

      // Attach relational inventory/listings/QC/shipments/quotations by owner_id/fpo_id
      const ingRaw = ingRes.data ?? [];
      ingRaw.forEach((raw: any, i: number) => {
        const key = String(raw.fpo_id ?? raw.owner_id ?? '');
        if (key && byFpo.has(key)) {
          byFpo.get(key)!.inventory.push(ingredients[i]);
        }
      });

      listings.forEach((lst) => {
        const key = lst.fpoId;
        if (key && byFpo.has(key)) {
          const arr = listingsByFpo.get(key) ?? [];
          arr.push(lst);
          listingsByFpo.set(key, arr);
        }
      });

      for (const [fpoId, fpo] of byFpo.entries()) {
        const fpoListings = listingsByFpo.get(fpoId) ?? [];
        if (fpoListings.length > 0) {
          fpo.inventory = mergeListingsIntoFpoInventory(fpo.inventory, fpoListings);
        }
      }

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
        // Still attempt direct delivery to Supplier Incoming Requests (fpo_request_recipients)
        const directDispatch = await this.dispatchProcurementRequestToFpos(
          params.request.id,
          [params.ranking],
          { allowDirectInvite: true }
        );
        if (directDispatch.dispatchedCount > 0) {
          return {
            quotation: {
              id: qtId,
              manufacturerName: params.manufacturerName,
              location: params.request.deliveryCityState || params.request.deliveryAddress,
              ingredientName: params.request.rawMaterial,
              grade: params.request.qualityGrade,
              quantityKg: params.request.requiredQuantity,
              deliveryBy: params.request.requiredDeliveryDate,
              deadline: '48 hours',
              timeRemaining: '48h remaining',
              packaging: params.packaging || 'Standard food-grade crates / drums',
              status: 'NEW',
              qualityRequirements: [
                `Required grade: ${params.request.qualityGrade}`,
                `Target max budget: ₹${params.request.maxPricePerUnit}/${params.request.unit}`,
              ],
              manufacturerNote: params.note || params.request.notes || '',
            },
          };
        }
        return { error: error?.message ?? 'Unable to create quotation request' };
      }

      // Always deliver this RFQ into Supplier's Incoming Requests + Procurement Notifications too
      await this.dispatchProcurementRequestToFpos(params.request.id, [params.ranking], {
        allowDirectInvite: true,
      });

      await supabase.from('procurement_requests').update({ status: 'QUOTED' }).eq('id', params.request.id);
      await supabase.from('notifications').upsert(
        {
          id: `notif-qt-${qtId}`,
          user_id: params.ranking.fpoId,
          role: 'supplier',
          icon: 'document-text-outline',
          title: 'New RFQ from manufacturer',
          body: `${params.manufacturerName} requested a quote for ${params.request.requiredQuantity} ${params.request.unit} ${params.request.rawMaterial}.`,
          time_label: 'Just now',
          target_route: `/supplier/incoming-requests?recipientId=rec-${params.request.id}-${params.ranking.fpoId}`,
          unread: true,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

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
    rankings: FpoRankingResult[],
    options?: { allowDirectInvite?: boolean }
  ): Promise<{ dispatchedCount: number; error?: string; migrationPending?: boolean }> {
    if (!supabase) return { dispatchedCount: 0, error: 'Supabase not configured' };
    try {
      const targetPeers = options?.allowDirectInvite
        ? rankings.filter((r) => Boolean(r.fpoId) && r.verificationStatus !== 'Rejected')
        : selectDispatchableRankings(rankings);
      if (targetPeers.length === 0) return { dispatchedCount: 0 };

      const payload = targetPeers.map((r) => ({
        fpo_id: r.fpoId,
        fpo_name: r.fpoName,
        matched_ingredient_id: r.matchedIngredientId ?? null,
        matched_listing_id: extractMatchedListingId(r.matchedIngredientId),
        match_score: r.breakdown.totalScore,
        eligibility_status:
          options?.allowDirectInvite && r.eligibilityStatus === 'ineligible'
            ? 'partially_eligible'
            : r.eligibilityStatus,
        eligibility_summary: r.eligibilitySummary,
      }));

      // Primary web path: authenticated server route validates listing FKs & delivers immediately
      const apiRes = await callProcurementApi<{ ok: boolean; dispatchedCount?: number }>(
        '/api/procurement/dispatch',
        {
          method: 'POST',
          body: {
            requestId,
            recipients: payload,
            allowDirectInvite: Boolean(options?.allowDirectInvite),
          },
        }
      );
      if (apiRes.ok) {
        return { dispatchedCount: Number(apiRes.data?.dispatchedCount ?? targetPeers.length) };
      }
      if (!apiRes.unavailable && apiRes.error) {
        return { dispatchedCount: 0, error: apiRes.error };
      }

      const { data, error } = await supabase.rpc('dispatch_procurement_request_to_fpos', {
        p_request_id: requestId,
        p_recipients: payload,
      });

      if (error) {
        const migrationPending =
          error.code === 'PGRST202' || error.code === '42883' || error.code === '42P01';
        return { dispatchedCount: 0, error: error.message, migrationPending };
      }

      return { dispatchedCount: Number(data ?? targetPeers.length) };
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
      if (!userRes.user) {
        return {
          requests: [],
          error: 'Sign in with your Supplier / FPO account to load incoming requests.',
        };
      }

      const apiRes = await callProcurementApi<{ ok: boolean; recipients?: any[] }>(
        '/api/procurement/supplier-inbox',
        { method: 'GET' }
      );
      if (apiRes.ok && Array.isArray(apiRes.data?.recipients)) {
        return { requests: dedupeById(apiRes.data!.recipients.map(mapFpoRequestRecipient)) };
      }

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
      return { requests: dedupeById((data ?? []).map(mapFpoRequestRecipient)) };
    } catch (e: any) {
      return { requests: [], error: e?.message ?? 'Unable to load incoming manufacturer requests' };
    }
  },

  async markIncomingRequestViewed(recipientId: string): Promise<void> {
    if (!supabase || !recipientId) return;
    try {
      const apiRes = await callProcurementApi('/api/procurement/mark-viewed', {
        method: 'POST',
        body: { recipientId },
      });
      if (apiRes.ok) return;

      const { error } = await supabase.rpc('mark_incoming_request_viewed', {
        p_recipient_id: recipientId,
      });
      if (error && (error.code === 'PGRST202' || error.code === '42883')) {
        const { data: userRes } = await supabase.auth.getUser();
        if (!userRes.user) return;
        await supabase
          .from('fpo_request_recipients')
          .update({ status: 'VIEWED', updated_at: new Date().toISOString() })
          .eq('id', recipientId)
          .eq('fpo_id', userRes.user.id)
          .eq('status', 'NEW');
      }
    } catch {
      // Non-blocking status sync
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

      const apiRes = await callProcurementApi<{ ok: boolean; quotes?: any[] }>(
        '/api/procurement/supplier-inbox',
        { method: 'GET' }
      );
      if (apiRes.ok && Array.isArray(apiRes.data?.quotes)) {
        return { quotes: dedupeById(apiRes.data!.quotes.map(mapFpoQuote)) };
      }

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

      const apiRes = await callProcurementApi<{
        ok: boolean;
        procurementNotifications?: any[];
      }>('/api/procurement/supplier-inbox', { method: 'GET' });
      if (apiRes.ok && Array.isArray(apiRes.data?.procurementNotifications)) {
        return {
          notifications: dedupeById(
            apiRes.data!.procurementNotifications.map(mapProcurementNotification)
          ),
        };
      }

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
      const apiRes = await callProcurementApi<{ ok: boolean; quote?: any }>(
        '/api/procurement/respond',
        {
          method: 'POST',
          body: params,
        }
      );
      if (apiRes.ok && apiRes.data?.quote) {
        return { quote: mapFpoQuote(apiRes.data.quote) };
      }
      if (!apiRes.unavailable && apiRes.error) {
        return { error: apiRes.error };
      }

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
      const apiRes = await callProcurementApi<{ ok: boolean; quote?: any }>(
        '/api/procurement/listing-respond',
        {
          method: 'POST',
          body: params,
        }
      );
      if (apiRes.ok && apiRes.data?.quote) {
        return { quote: mapFpoQuote(apiRes.data.quote) };
      }
      if (!apiRes.unavailable && apiRes.error) {
        return { error: apiRes.error };
      }

      // Secondary path: SECURITY DEFINER RPC (works under hardened procurement_notifications RLS)
      const { data: rpcData, error: rpcErr } = await supabase.rpc('respond_to_listing_quote', {
        p_quote_id: params.quoteId,
        p_action: params.action,
        p_quoted_price: params.quotedPrice != null ? Math.round(params.quotedPrice) : null,
        p_delivery_charge: Math.round(params.deliveryCharge ?? 0),
        p_payment_terms: params.paymentTerms || '50% advance · Balance within 15 days',
        p_note: params.note || '',
      });

      if (!rpcErr && rpcData) {
        return { quote: mapFpoQuote(rpcData) };
      }

      const rpcMissing = rpcErr?.code === 'PGRST202' || rpcErr?.code === '42883';
      if (rpcErr && !rpcMissing) {
        return { error: rpcErr.message ?? 'Unable to update quotation' };
      }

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
      eventType?: string;
      notification?: ProcurementNotification;
    }) => void
  ): () => void {
    if (!supabase || !userId) return () => {};

    const seenNotifIds = new Set<string>();
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingTable = '';

    const emitDebounced = (table: string, eventType?: string, notification?: ProcurementNotification) => {
      if (notification?.id) {
        if (seenNotifIds.has(notification.id)) {
          notification = undefined;
        } else {
          seenNotifIds.add(notification.id);
        }
      }
      pendingTable = table;
      if (notification) {
        onEvent({ table, eventType, notification });
        return;
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        onEvent({ table: pendingTable, eventType });
      }, 200);
    };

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
            payload.eventType === 'INSERT' &&
            payload.new &&
            typeof payload.new === 'object'
              ? mapProcurementNotification(payload.new)
              : undefined;
          emitDebounced('procurement_notifications', payload.eventType, notif);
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
        (payload) => emitDebounced('fpo_request_recipients', payload.eventType)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'fpo_request_recipients',
          filter: `manufacturer_id=eq.${userId}`,
        },
        (payload) => emitDebounced('fpo_request_recipients', payload.eventType)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'fpo_product_listings',
        },
        (payload) => emitDebounced('fpo_product_listings', payload.eventType)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'fpo_quotes',
        },
        (payload) => emitDebounced('fpo_quotes', payload.eventType)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'purchase_orders',
        },
        (payload) => emitDebounced('purchase_orders', payload.eventType)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'manufacturer_listing_matches',
          filter: `manufacturer_id=eq.${userId}`,
        },
        (payload) => emitDebounced('manufacturer_listing_matches', payload.eventType)
      )
      .subscribe();

    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (supabase) {
        supabase.removeChannel(channel).catch(() => {});
      }
    };
  },

  async upsertNotebookDigitization(record: NotebookDigitizationRecord): Promise<void> {
    if (!supabase) return;
    const baseRow = {
      id: record.id,
      title: record.title,
      source_file_name: record.sourceFileName,
      mime_type: record.mimeType,
      detected_columns: record.detectedColumns,
      entries: record.entries,
      reported_total_qty: record.reportedTotalQty ?? '',
      reported_total_sales: record.reportedTotalSales ?? '',
      calculated_total_qty: record.calculatedTotalQty,
      calculated_total_sales: record.calculatedTotalSales,
      confirmed_by: record.confirmedBy,
      created_at: record.createdAt,
    };
    const { error } = await supabase.from('notebook_digitizations').upsert({
      ...baseRow,
      approval_status: record.approvalStatus,
      approved_by: record.approvedBy ?? '',
      approved_at: record.approvedAt ?? null,
      approval_note: record.approvalNote ?? '',
      approval_history: record.approvalHistory ?? [],
      source_fingerprint: record.sourceFingerprint ?? '',
    });
    if (error && (error.code === '42703' || error.code === 'PGRST204')) {
      await supabase.from('notebook_digitizations').upsert(baseRow);
    }
  },

  async upsertWholesaleShop(shop: WholesaleShopProspect): Promise<void> {
    if (!supabase) return;
    await supabase.from('wholesale_shops').upsert({
      id: shop.id,
      shop_name: shop.shopName,
      owner_name: shop.ownerName,
      phone: shop.phone,
      address: shop.address,
      city: shop.city,
      district: shop.district,
      state: shop.state,
      pin_code: shop.pinCode,
      lat: shop.lat,
      lng: shop.lng,
      category: shop.category,
      preferred_packet_sizes: shop.preferredPacketSizes,
      preferred_products: shop.preferredProducts,
      expected_order_qty: shop.expectedOrderQty,
      payment_terms: shop.paymentTerms,
      notes: shop.notes,
      last_contact_date: shop.lastContactDate,
      relationship_status: shop.relationshipStatus,
      contact_history: shop.contactHistory,
    });
  },

  async upsertRepackagingJob(job: RepackagingJob): Promise<void> {
    if (!supabase) return;
    await supabase.from('repackaging_jobs').upsert({
      id: job.id,
      batch_id: job.batchId,
      product_id: job.productId,
      product_name: job.productName,
      bulk_qty_used_kg: job.bulkQtyUsedKg,
      packet_size_grams: job.packetSizeGrams,
      planned_packets: job.plannedPackets,
      actual_packets: job.actualPackets,
      rejected_packets: job.rejectedPackets,
      packaging_wastage_kg: job.packagingWastageKg,
      remaining_bulk_kg: job.remainingBulkKg,
      packaging_material_lot: job.packagingMaterialLot,
      label_version: job.labelVersion,
      batch_code: job.batchCode,
      start_date: job.startDate,
      completion_date: job.completionDate,
      operator: job.operator,
      supervisor: job.supervisor,
      status: job.status,
    });
  },

  async upsertWholesaleOffer(offer: WholesaleOffer): Promise<void> {
    if (!supabase) return;
    await supabase.from('wholesale_offers').upsert({
      id: offer.id,
      shop_id: offer.shopId,
      shop_name: offer.shopName,
      product_id: offer.productId,
      product_name: offer.productName,
      batch_id: offer.batchId,
      packet_size: offer.packetSize,
      packet_count: offer.packetCount,
      total_quantity_kg: offer.totalQuantityKg,
      wholesale_price_per_packet: offer.wholesalePricePerPacket,
      total_offer_value_inr: offer.totalOfferValueInr,
      min_order_quantity: offer.minOrderQuantity,
      validity_date: offer.validityDate,
      delivery_estimate: offer.deliveryEstimate,
      notes: offer.notes,
      status: offer.status,
    });
  },

  async upsertWholesaleOrder(order: WholesaleOrder): Promise<void> {
    if (!supabase) return;
    await supabase.from('wholesale_orders').upsert({
      id: order.id,
      offer_id: order.offerId ?? null,
      shop_id: order.shopId,
      shop_name: order.shopName,
      product_id: order.productId,
      product_name: order.productName,
      batch_id: order.batchId,
      packet_size: order.packetSize,
      packet_count: order.packetCount,
      total_quantity_kg: order.totalQuantityKg,
      agreed_price_per_packet: order.agreedPricePerPacket,
      total_value_inr: order.totalValueInr,
      expected_delivery_date: order.expectedDeliveryDate,
      status: order.status,
      payment_terms: order.paymentTerms,
      timeline: order.timeline,
      updated_at: new Date().toISOString(),
    });
  },
};


