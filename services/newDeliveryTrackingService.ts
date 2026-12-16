import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  buildDeliveryStageNotification,
  buildShipmentIdFromPo,
  canActorViewDelivery,
  DeliveryShipmentRecord,
  DeliveryStage,
  DeliveryStatusHistoryRecord,
  getStageDefinition,
  normalizeDeliveryStage,
  validateDeliveryTransition,
} from './newDeliveryTrackingRules';
import {
  invokeSupabaseEdgeFunction,
  isEdgeFunctionUnavailable,
} from './newSupabaseEdgeClient';

export async function getAuthenticatedUserId(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export interface ListDeliveriesResult {
  ok: boolean;
  shipments: DeliveryShipmentRecord[];
  migrationPending?: boolean;
  error?: string;
}

export interface DeliveryDetailResult {
  ok: boolean;
  shipment?: DeliveryShipmentRecord;
  history: DeliveryStatusHistoryRecord[];
  canAdvance: boolean;
  migrationPending?: boolean;
  error?: string;
}

export interface AdvanceDeliveryPayload {
  expectedNextStatus?: DeliveryStage;
  vehicleDetails?: string;
  transporterName?: string;
  driverContact?: string;
  packagesInfo?: string;
  notes?: string;
}

export interface UpdateDeliveryDetailsPayload {
  vehicleDetails?: string;
  transporterName?: string;
  driverContact?: string;
  packagesInfo?: string;
  originAddress?: string;
  deliveryAddress?: string;
  notes?: string;
}

function mapShipmentRow(row: any): DeliveryShipmentRecord {
  return {
    id: String(row.id),
    purchaseOrderId: String(row.purchase_order_id ?? ''),
    purchaseOrderItemId: row.purchase_order_item_id ? String(row.purchase_order_item_id) : null,
    supplierUserId: String(row.supplier_user_id ?? ''),
    manufacturerUserId: String(row.manufacturer_user_id ?? ''),
    supplierBusinessName: String(row.supplier_business_name ?? 'Verified Supplier'),
    manufacturerBusinessName: String(row.manufacturer_business_name ?? 'Manufacturer Partner'),
    productId: row.product_id ? String(row.product_id) : null,
    productName: String(row.product_name ?? 'Raw Material'),
    qualityGrade: row.quality_grade ? String(row.quality_grade) : null,
    orderedQuantity: Number(row.ordered_quantity ?? 0),
    unit: String(row.unit ?? 'kg'),
    currentStatus: normalizeDeliveryStage(row.current_status),
    vehicleDetails: row.vehicle_details ? String(row.vehicle_details) : null,
    transporterName: row.transporter_name ? String(row.transporter_name) : null,
    driverContact: row.driver_contact ? String(row.driver_contact) : null,
    packagesInfo: row.packages_info ? String(row.packages_info) : null,
    originAddress: row.origin_address ? String(row.origin_address) : null,
    deliveryAddress: row.delivery_address ? String(row.delivery_address) : null,
    orderDate: row.order_date ? String(row.order_date) : null,
    expectedDeliveryDate: row.expected_delivery_date ? String(row.expected_delivery_date) : null,
    notes: row.notes ? String(row.notes) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    confirmedAt: row.confirmed_at ? String(row.confirmed_at) : null,
    preparingAt: row.preparing_at ? String(row.preparing_at) : null,
    readyForDispatchAt: row.ready_for_dispatch_at ? String(row.ready_for_dispatch_at) : null,
    inTransitAt: row.in_transit_at ? String(row.in_transit_at) : null,
    deliveredAt: row.delivered_at ? String(row.delivered_at) : null,
  };
}

function mapHistoryRow(row: any): DeliveryStatusHistoryRecord {
  return {
    id: String(row.id),
    shipmentId: String(row.shipment_id),
    previousStatus: row.previous_status ? normalizeDeliveryStage(row.previous_status) : null,
    newStatus: normalizeDeliveryStage(row.new_status),
    updatedBy: String(row.updated_by ?? ''),
    updatedByName: row.updated_by_name ? String(row.updated_by_name) : null,
    notes: row.notes ? String(row.notes) : null,
    vehicleDetails: row.vehicle_details ? String(row.vehicle_details) : null,
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

export const newDeliveryTrackingService = {
  async listDeliveries(role: 'supplier' | 'manufacturer'): Promise<ListDeliveriesResult> {
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      shipments?: DeliveryShipmentRecord[];
      migrationPending?: boolean;
    }>('new-deliveries', { action: 'list', role });

    if (res.ok) {
      return {
        ok: true,
        shipments: Array.isArray(res.data?.shipments) ? res.data.shipments : [],
        migrationPending: Boolean(res.data?.migrationPending),
      };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const userId = await getAuthenticatedUserId();
      if (!userId) return { ok: false, shipments: [], error: 'Authentication required.' };
      const col = role === 'supplier' ? 'supplier_user_id' : 'manufacturer_user_id';
      const { data, error } = await supabase
        .from('new_delivery_shipments')
        .select('*')
        .eq(col, userId)
        .order('updated_at', { ascending: false });

      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          return { ok: true, shipments: [], migrationPending: true };
        }
        return { ok: false, shipments: [], error: error.message };
      }
      return { ok: true, shipments: (data ?? []).map(mapShipmentRow), migrationPending: false };
    }

    return {
      ok: false,
      shipments: [],
      error: res.error || 'Failed to load deliveries.',
    };
  },

  async getDeliveryById(shipmentId: string): Promise<DeliveryDetailResult> {
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      shipment?: DeliveryShipmentRecord;
      history?: DeliveryStatusHistoryRecord[];
      canAdvance?: boolean;
      migrationPending?: boolean;
    }>('new-deliveries', { action: 'get', shipmentId });

    if (res.ok && res.data?.shipment) {
      return {
        ok: true,
        shipment: res.data.shipment,
        history: Array.isArray(res.data.history) ? res.data.history : [],
        canAdvance: Boolean(res.data.canAdvance),
        migrationPending: Boolean(res.data.migrationPending),
      };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const userId = await getAuthenticatedUserId();
      if (!userId) {
        return { ok: false, history: [], canAdvance: false, error: 'Authentication required.' };
      }

      const [{ data: row, error }, { data: histRows }] = await Promise.all([
        supabase.from('new_delivery_shipments').select('*').eq('id', shipmentId).maybeSingle(),
        supabase
          .from('new_delivery_status_history')
          .select('*')
          .eq('shipment_id', shipmentId)
          .order('updated_at', { ascending: true }),
      ]);

      if (error || !row) {
        return {
          ok: false,
          history: [],
          canAdvance: false,
          error: error?.message || 'Delivery shipment not found.',
        };
      }

      const shipment = mapShipmentRow(row);
      if (
        !canActorViewDelivery({
          actorUserId: userId,
          supplierUserId: shipment.supplierUserId,
          manufacturerUserId: shipment.manufacturerUserId,
        })
      ) {
        return { ok: false, history: [], canAdvance: false, error: 'Forbidden.' };
      }

      return {
        ok: true,
        shipment,
        history: (histRows ?? []).map(mapHistoryRow),
        canAdvance: shipment.supplierUserId === userId && shipment.currentStatus !== 'DELIVERED',
        migrationPending: false,
      };
    }

    return {
      ok: false,
      history: [],
      canAdvance: false,
      error: res.error || 'Delivery shipment not found.',
    };
  },

  async advanceDeliveryStage(
    shipmentId: string,
    payload: AdvanceDeliveryPayload = {}
  ): Promise<{
    ok: boolean;
    shipment?: DeliveryShipmentRecord;
    history?: DeliveryStatusHistoryRecord[];
    error?: string;
  }> {
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      shipment?: DeliveryShipmentRecord;
      history?: DeliveryStatusHistoryRecord[];
    }>('new-deliveries', { action: 'advance', shipmentId, ...payload });

    if (res.ok) {
      return {
        ok: true,
        shipment: res.data?.shipment,
        history: Array.isArray(res.data?.history) ? res.data.history : [],
      };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const userId = await getAuthenticatedUserId();
      if (!userId) return { ok: false, error: 'Authentication required.' };

      const { data: existing, error: fetchErr } = await supabase
        .from('new_delivery_shipments')
        .select('*')
        .eq('id', shipmentId)
        .maybeSingle();
      if (fetchErr || !existing) {
        return { ok: false, error: fetchErr?.message || 'Shipment not found.' };
      }

      const currentShipment = mapShipmentRow(existing);
      const check = validateDeliveryTransition({
        currentStatus: currentShipment.currentStatus,
        targetStatus: payload.expectedNextStatus,
        actorRole: currentShipment.supplierUserId === userId ? 'supplier' : 'manufacturer',
        actorUserId: userId,
        supplierUserId: currentShipment.supplierUserId,
        manufacturerUserId: currentShipment.manufacturerUserId,
      });

      if (!check.ok || !check.nextStatus) {
        return { ok: false, error: check.error || 'Invalid delivery stage transition.' };
      }

      const nextStage = check.nextStatus;
      const stageDef = getStageDefinition(nextStage);
      const nowIso = new Date().toISOString();

      const updateFields: Record<string, any> = {
        current_status: nextStage,
        [stageDef.dbTimestampColumn]: nowIso,
        updated_at: nowIso,
      };
      if (payload.vehicleDetails !== undefined) updateFields.vehicle_details = payload.vehicleDetails;
      if (payload.transporterName !== undefined) updateFields.transporter_name = payload.transporterName;
      if (payload.driverContact !== undefined) updateFields.driver_contact = payload.driverContact;
      if (payload.packagesInfo !== undefined) updateFields.packages_info = payload.packagesInfo;
      if (payload.notes !== undefined) updateFields.notes = payload.notes;

      const { data: updated, error: updErr } = await supabase
        .from('new_delivery_shipments')
        .update(updateFields)
        .eq('id', shipmentId)
        .eq('supplier_user_id', userId)
        .select('*')
        .single();

      if (updErr || !updated) {
        return { ok: false, error: updErr?.message || 'Unable to advance delivery stage.' };
      }

      await supabase.from('new_delivery_status_history').insert({
        shipment_id: shipmentId,
        previous_status: currentShipment.currentStatus,
        new_status: nextStage,
        updated_by: userId,
        notes: payload.notes ?? null,
        vehicle_details: payload.vehicleDetails ?? updated.vehicle_details ?? null,
      });

      const mapped = mapShipmentRow(updated);
      try {
        const notif = buildDeliveryStageNotification(mapped, nextStage);
        await supabase.from('notifications').insert({
          id: `DELIV-${shipmentId}-${nextStage}-${Date.now()}`,
          user_id: notif.recipientUserId,
          role: 'manufacturer',
          icon: notif.icon,
          title: notif.title,
          body: notif.body,
          time_label: 'Just now',
          target_route: notif.targetRoute,
          unread: true,
        });
      } catch {
        // Non-blocking notification insert
      }

      const { data: histRows } = await supabase
        .from('new_delivery_status_history')
        .select('*')
        .eq('shipment_id', shipmentId)
        .order('updated_at', { ascending: true });

      return {
        ok: true,
        shipment: mapped,
        history: (histRows ?? []).map(mapHistoryRow),
      };
    }

    return {
      ok: false,
      error: res.error || 'Unable to update delivery stage.',
    };
  },

  async updateDeliveryDetails(
    shipmentId: string,
    payload: UpdateDeliveryDetailsPayload
  ): Promise<{ ok: boolean; shipment?: DeliveryShipmentRecord; error?: string }> {
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      shipment?: DeliveryShipmentRecord;
    }>('new-deliveries', { action: 'update_details', shipmentId, ...payload });

    if (res.ok) {
      return { ok: true, shipment: res.data?.shipment };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const userId = await getAuthenticatedUserId();
      if (!userId) return { ok: false, error: 'Authentication required.' };

      const updateFields: Record<string, any> = { updated_at: new Date().toISOString() };
      if (payload.vehicleDetails !== undefined) updateFields.vehicle_details = payload.vehicleDetails;
      if (payload.transporterName !== undefined) updateFields.transporter_name = payload.transporterName;
      if (payload.driverContact !== undefined) updateFields.driver_contact = payload.driverContact;
      if (payload.packagesInfo !== undefined) updateFields.packages_info = payload.packagesInfo;
      if (payload.originAddress !== undefined) updateFields.origin_address = payload.originAddress;
      if (payload.deliveryAddress !== undefined) updateFields.delivery_address = payload.deliveryAddress;
      if (payload.notes !== undefined) updateFields.notes = payload.notes;

      const { data, error } = await supabase
        .from('new_delivery_shipments')
        .update(updateFields)
        .eq('id', shipmentId)
        .eq('supplier_user_id', userId)
        .select('*')
        .maybeSingle();

      if (error || !data) {
        return { ok: false, error: error?.message || 'Unable to save vehicle/delivery details.' };
      }
      return { ok: true, shipment: mapShipmentRow(data) };
    }

    return {
      ok: false,
      error: res.error || 'Unable to save vehicle/delivery details.',
    };
  },

  async createDeliveryShipment(payload: {
    purchaseOrderId: string;
    purchaseOrderItemId?: string;
    productId?: string;
    productName?: string;
    orderedQuantity?: number;
    unit?: string;
    deliveryAddress?: string;
    originAddress?: string;
  }): Promise<{ ok: boolean; shipment?: DeliveryShipmentRecord; error?: string }> {
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      shipment?: DeliveryShipmentRecord;
    }>('new-deliveries', { action: 'create', ...payload });

    if (res.ok) {
      return { ok: true, shipment: res.data?.shipment };
    }

    if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
      const userId = await getAuthenticatedUserId();
      if (!userId) return { ok: false, error: 'Authentication required.' };

      const { data: po } = await supabase
        .from('purchase_orders')
        .select('*')
        .eq('id', payload.purchaseOrderId)
        .maybeSingle();

      if (!po) {
        return { ok: false, error: 'Linked purchase order not found.' };
      }

      const shipmentId = buildShipmentIdFromPo(payload.purchaseOrderId, payload.purchaseOrderItemId);
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('new_delivery_shipments')
        .upsert(
          {
            id: shipmentId,
            purchase_order_id: payload.purchaseOrderId,
            purchase_order_item_id: payload.purchaseOrderItemId ?? null,
            supplier_user_id: po.supplier_user_id || userId,
            manufacturer_user_id: po.manufacturer_id || userId,
            supplier_business_name: po.supplier_name || 'Verified Supplier',
            manufacturer_business_name: po.manufacturer_name || 'Manufacturer Partner',
            product_id: payload.productId ?? null,
            product_name: payload.productName || 'Raw Material Shipment',
            ordered_quantity: Number(payload.orderedQuantity ?? 1),
            unit: payload.unit || 'kg',
            current_status: 'ORDER_CONFIRMED',
            origin_address: payload.originAddress ?? null,
            delivery_address: payload.deliveryAddress ?? null,
            confirmed_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      if (error || !data) {
        return { ok: false, error: error?.message || 'Unable to create delivery shipment.' };
      }
      return { ok: true, shipment: mapShipmentRow(data) };
    }

    return { ok: false, error: res.error || 'Unable to create delivery shipment.' };
  },

  /**
   * Real-time Supabase subscription strictly scoped to the authenticated user's
   * supplier_user_id or manufacturer_user_id. Automatically cleans up on unmount.
   */
  subscribeToRoleDeliveries(
    role: 'supplier' | 'manufacturer',
    userId: string,
    onChange: () => void
  ): () => void {
    if (!supabase || !userId) return () => {};

    const client = supabase;
    const filterColumn = role === 'supplier' ? 'supplier_user_id' : 'manufacturer_user_id';
    const poFilterColumn = role === 'supplier' ? 'supplier_user_id' : 'manufacturer_id';
    const channelName = `live-deliveries-${role}-${userId}-${Date.now()}`;

    const channel = client
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'new_delivery_shipments',
          filter: `${filterColumn}=eq.${userId}`,
        },
        () => {
          onChange();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'purchase_orders',
          filter: `${poFilterColumn}=eq.${userId}`,
        },
        () => {
          onChange();
        }
      )
      .subscribe();

    return () => {
      try {
        client.removeChannel(channel);
      } catch {
        // Ignore teardown errors
      }
    };
  },

  /**
   * Real-time Supabase subscription for a single shipment detail screen
   * (watches both the shipment record and its immutable audit trail).
   */
  subscribeToShipmentDetail(
    shipmentId: string,
    purchaseOrderId: string | undefined,
    onChange: () => void
  ): () => void {
    if (!supabase || !shipmentId) return () => {};

    const client = supabase;
    const channelName = `live-shipment-${shipmentId}-${Date.now()}`;
    let channel = client
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'new_delivery_shipments',
          filter: `id=eq.${shipmentId}`,
        },
        () => {
          onChange();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'new_delivery_status_history',
          filter: `shipment_id=eq.${shipmentId}`,
        },
        () => {
          onChange();
        }
      );

    if (purchaseOrderId) {
      channel = channel.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'purchase_orders',
          filter: `id=eq.${purchaseOrderId}`,
        },
        () => {
          onChange();
        }
      );
    }

    channel.subscribe();

    return () => {
      try {
        client.removeChannel(channel);
      } catch {
        // Ignore teardown errors
      }
    };
  },
};
