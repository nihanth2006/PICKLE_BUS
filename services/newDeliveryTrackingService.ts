import { supabase } from '@/lib/supabase';
import {
  DeliveryShipmentRecord,
  DeliveryStage,
  DeliveryStatusHistoryRecord,
} from './newDeliveryTrackingRules';

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token ?? null;
  } catch {
    return null;
  }
}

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

export const newDeliveryTrackingService = {
  async listDeliveries(role: 'supplier' | 'manufacturer'): Promise<ListDeliveriesResult> {
    try {
      const token = await getAccessToken();
      if (!token) {
        return {
          ok: false,
          shipments: [],
          error: 'Please sign in to view live delivery tracking.',
        };
      }

      const res = await fetch(`/api/deliveries?role=${encodeURIComponent(role)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        return {
          ok: false,
          shipments: [],
          error: json?.error || `Failed to load deliveries (${res.status}).`,
        };
      }

      return {
        ok: true,
        shipments: Array.isArray(json.shipments) ? json.shipments : [],
        migrationPending: Boolean(json.migrationPending),
      };
    } catch (err: any) {
      return {
        ok: false,
        shipments: [],
        error: err?.message || 'Network error while loading deliveries.',
      };
    }
  },

  async getDeliveryById(shipmentId: string): Promise<DeliveryDetailResult> {
    try {
      const token = await getAccessToken();
      if (!token) {
        return {
          ok: false,
          history: [],
          canAdvance: false,
          error: 'Please sign in to view delivery details.',
        };
      }

      const res = await fetch(`/api/deliveries/${encodeURIComponent(shipmentId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok || !json.shipment) {
        return {
          ok: false,
          history: [],
          canAdvance: false,
          error: json?.error || `Delivery shipment not found (${res.status}).`,
        };
      }

      return {
        ok: true,
        shipment: json.shipment,
        history: Array.isArray(json.history) ? json.history : [],
        canAdvance: Boolean(json.canAdvance),
        migrationPending: Boolean(json.migrationPending),
      };
    } catch (err: any) {
      return {
        ok: false,
        history: [],
        canAdvance: false,
        error: err?.message || 'Unable to load delivery tracking details.',
      };
    }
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
    try {
      const token = await getAccessToken();
      if (!token) {
        return { ok: false, error: 'Authentication required.' };
      }

      const res = await fetch(`/api/deliveries/${encodeURIComponent(shipmentId)}/advance`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        return {
          ok: false,
          error: json?.error || `Unable to update delivery stage (${res.status}).`,
        };
      }

      return {
        ok: true,
        shipment: json.shipment,
        history: Array.isArray(json.history) ? json.history : [],
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Network error while advancing delivery stage.' };
    }
  },

  async updateDeliveryDetails(
    shipmentId: string,
    payload: UpdateDeliveryDetailsPayload
  ): Promise<{ ok: boolean; shipment?: DeliveryShipmentRecord; error?: string }> {
    try {
      const token = await getAccessToken();
      if (!token) {
        return { ok: false, error: 'Authentication required.' };
      }

      const res = await fetch(`/api/deliveries/${encodeURIComponent(shipmentId)}/details`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        return {
          ok: false,
          error: json?.error || `Unable to save vehicle/delivery details (${res.status}).`,
        };
      }

      return { ok: true, shipment: json.shipment };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Network error while updating shipment details.' };
    }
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
    try {
      const token = await getAccessToken();
      if (!token) return { ok: false, error: 'Authentication required.' };

      const res = await fetch('/api/deliveries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        return { ok: false, error: json?.error || 'Unable to create delivery shipment.' };
      }
      return { ok: true, shipment: json.shipment };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Network error while creating delivery shipment.' };
    }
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
