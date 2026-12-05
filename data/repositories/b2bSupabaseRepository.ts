import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  AppNotification,
  AuditLogEntry,
  ChatMessage,
  Conversation,
  FinishedGoodSku,
  InvoiceRecord,
  ManufacturerComplaint,
  ProductionBatch,
  QualityRecord,
  QuotationRequest,
  Role,
  ShipmentTracking,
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
}

function mapIngredient(r: any): SupplierIngredient {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    grade: r.grade,
    lotId: r.lot_id,
    availableKg: Number(r.available_kg),
    reservedKg: Number(r.reserved_kg),
    minOrderKg: Number(r.min_order_kg),
    pricePerKg: Number(r.price_per_kg),
    unit: r.unit,
    status: r.status,
    origin: r.origin,
    leadTime: r.lead_time,
    validUntil: r.valid_until,
    image: r.image,
    description: r.description,
    lastUpdated: r.last_updated,
  };
}

function mapQuotation(r: any): QuotationRequest {
  return {
    id: r.id,
    manufacturerName: r.manufacturer_name,
    location: r.location,
    ingredientName: r.ingredient_name,
    grade: r.grade,
    quantityKg: Number(r.quantity_kg),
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
    manufacturerName: r.manufacturer_name,
    address: r.address,
    createdDate: r.created_date,
    deliveryBy: r.delivery_by,
    ingredientName: r.ingredient_name,
    grade: r.grade,
    lotId: r.lot_id,
    quantityKg: Number(r.quantity_kg),
    pricePerKg: Number(r.price_per_kg),
    deliveryCharge: Number(r.delivery_charge),
    totalValue: Number(r.total_value),
    paymentTerms: r.payment_terms,
    status: r.status,
    image: r.image,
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
};
