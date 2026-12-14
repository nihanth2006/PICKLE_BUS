import { supabase } from '@/lib/supabase';
import { SupplierOrder, ManufacturerInventoryLot } from '@/types';
import { buildReceiptIdempotencyKey } from './newProcurementChainRules';

export interface MaterialReceiptInput {
  purchaseOrderId: string;
  supplierId?: string;
  supplierName?: string;
  ingredientName: string;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  unit: string;
  purchasePrice: number;
  supplierLotNumber?: string;
  expiryDate?: string;
  qualityInspectionStatus: 'Accepted' | 'Partially Accepted' | 'Rejected' | 'Awaiting Inspection';
  storageLocation: string;
  receivedBy: string;
  rejectionReason?: string;
  inspectionNotes?: string;
  idempotencyKey?: string;
}

export interface ReceivingQueueOrder extends SupplierOrder {
  supplierUserId?: string;
  sourceRequirementId?: string | null;
  hasPurchaseOrder: boolean;
  canConfirmPo: boolean;
  canConfirmArrival: boolean;
  canInspectAndReceive: boolean;
  receivingMode: string;
  receivingStatusLabel: string;
  receivedQuantity?: number;
  acceptedQuantity?: number;
  rejectedQuantity?: number;
  materialReceivingStatus?: string;
  storageLocation?: string;
  remainingPendingQuantity: number;
  dispatchVehicleRef?: string | null;
  dispatchNotes?: string | null;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  receipts?: Array<{
    id: string;
    receivedQuantity: number;
    acceptedQuantity: number;
    rejectedQuantity: number;
    remainingPendingQuantity: number;
    inspectionStatus: string;
    rejectionReason?: string | null;
    inspectionNotes?: string;
    inspectorName?: string;
    receivedAt: string;
  }>;
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token ?? null;
}

function mapServerOrderToClient(o: any): ReceivingQueueOrder {
  return {
    id: String(o.id),
    ownerId: String(o.manufacturerId ?? ''),
    fpoId: String(o.supplierUserId ?? o.fpoId ?? ''),
    supplierUserId: String(o.supplierUserId ?? o.fpoId ?? ''),
    fpoName: String(o.fpoName ?? 'Verified Supplier'),
    requestId: o.requestId ? String(o.requestId) : undefined,
    sourceRequirementId: o.sourceRequirementId ? String(o.sourceRequirementId) : (o.requestId ? String(o.requestId) : null),
    ingredientId: undefined,
    manufacturerName: String(o.manufacturerName ?? 'Manufacturer Partner'),
    address: String(o.deliveryAddress ?? 'Plant Warehouse'),
    createdDate: o.createdAt ? String(o.createdAt).slice(0, 10) : new Date().toISOString().slice(0, 10),
    deliveryBy: String(o.expectedDeliveryDate ?? ''),
    ingredientName: String(o.ingredientName ?? ''),
    grade: String(o.qualityGrade ?? 'Grade A'),
    lotId: String(o.lotId ?? ''),
    quantityKg: Number(o.quantityOrdered ?? 0),
    unit: (o.unit || 'kg') as any,
    pricePerKg: Number(o.agreedPricePerUnit ?? 0),
    deliveryCharge: 0,
    totalValue: Number(o.totalValue ?? 0),
    paymentTerms: String(o.paymentTerms ?? 'Net 30'),
    status: String(o.status ?? 'CONFIRMED') as any,
    image: '',
    receivedQuantity: Number(o.quantityReceived ?? 0),
    acceptedQuantity: Number(o.quantityAccepted ?? 0),
    rejectedQuantity: Number(o.quantityRejected ?? 0),
    remainingPendingQuantity: Number(
      o.remainingPendingQuantity ?? Math.max(0, Number(o.quantityOrdered ?? 0) - Number(o.quantityReceived ?? 0))
    ),
    materialReceivingStatus: String(o.receivingStatusLabel ?? 'Awaiting Inspection') as any,
    storageLocation: String(o.storageLocation ?? 'Main Raw Material Store'),
    hasPurchaseOrder: o.hasPurchaseOrder !== false,
    canConfirmPo: Boolean(o.canConfirmPo),
    canConfirmArrival: Boolean(o.canConfirmArrival),
    canInspectAndReceive: Boolean(o.canInspectAndReceive),
    receivingMode: String(o.receivingMode ?? 'AWAITING_SUPPLIER_DISPATCH'),
    receivingStatusLabel: String(o.receivingStatusLabel ?? o.status ?? 'CONFIRMED'),
    dispatchVehicleRef: o.dispatchVehicleRef ?? null,
    dispatchNotes: o.dispatchNotes ?? null,
    dispatchedAt: o.dispatchedAt ?? null,
    deliveredAt: o.deliveredAt ?? null,
    receipts: Array.isArray(o.receipts) ? o.receipts : [],
  };
}

export const newPhase1InventoryService = {
  async getPurchaseOrders(role: 'manufacturer' | 'supplier' = 'manufacturer'): Promise<ReceivingQueueOrder[]> {
    const token = await getAccessToken();
    if (!token) return [];
    try {
      const resp = await fetch(`/api/procurement/purchase-orders?role=${encodeURIComponent(role)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok || !Array.isArray(payload.orders)) return [];
      return payload.orders.map(mapServerOrderToClient);
    } catch {
      return [];
    }
  },

  async getReceivingQueue(): Promise<ReceivingQueueOrder[]> {
    const token = await getAccessToken();
    if (!token) return [];
    try {
      const resp = await fetch('/api/procurement/receiving-queue', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok || !Array.isArray(payload.items)) return [];
      return payload.items.map(mapServerOrderToClient);
    } catch {
      return [];
    }
  },

  async updatePurchaseOrderStatus(
    poId: string,
    status: string,
    meta?: { vehicleRef?: string; notes?: string }
  ): Promise<{ ok: boolean; error?: string; purchaseOrder?: ReceivingQueueOrder }> {
    const token = await getAccessToken();
    if (!token) return { ok: false, error: 'Authenticated session required.' };
    try {
      const resp = await fetch(`/api/procurement/purchase-orders/${encodeURIComponent(poId)}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          vehicleRef: meta?.vehicleRef,
          notes: meta?.notes,
        }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok) {
        return { ok: false, error: payload.error || `Failed to update status (${resp.status}).` };
      }
      return {
        ok: true,
        purchaseOrder: payload.purchaseOrder ? mapServerOrderToClient(payload.purchaseOrder) : undefined,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to update purchase order status.' };
    }
  },

  async receiveMaterial(
    input: MaterialReceiptInput
  ): Promise<{
    ok: boolean;
    error?: string;
    idempotentReplay?: boolean;
    addedInventoryQty?: number;
    remainingPendingQty?: number;
    lotCode?: string | null;
    purchaseOrder?: ReceivingQueueOrder;
  }> {
    const token = await getAccessToken();
    if (!token) return { ok: false, error: 'Authenticated Supabase session required.' };
    try {
      const idempotencyKey =
        input.idempotencyKey ||
        buildReceiptIdempotencyKey({
          purchaseOrderId: input.purchaseOrderId,
          alreadyReceivedQuantity: 0,
          deliveredNowQuantity: input.receivedQuantity,
          acceptedNowQuantity: input.acceptedQuantity,
          rejectedNowQuantity: input.rejectedQuantity,
          submissionNonce: input.supplierLotNumber || 'manual',
        });

      const resp = await fetch(
        `/api/procurement/purchase-orders/${encodeURIComponent(input.purchaseOrderId)}/receive`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            receivedQuantity: input.receivedQuantity,
            acceptedQuantity: input.acceptedQuantity,
            rejectedQuantity: input.rejectedQuantity,
            rejectionReason: input.rejectionReason || '',
            inspectionNotes: input.inspectionNotes || '',
            inspectorName: input.receivedBy || 'Quality Inspector',
            storageLocation: input.storageLocation || 'Main Raw Material Store',
            idempotencyKey,
          }),
        }
      );

      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok) {
        return { ok: false, error: payload.error || `Failed to record material receipt (${resp.status}).` };
      }

      return {
        ok: true,
        idempotentReplay: Boolean(payload.idempotentReplay),
        addedInventoryQty: Number(payload.addedInventoryQty ?? 0),
        remainingPendingQty: Number(payload.remainingPendingQty ?? 0),
        lotCode: payload.lotCode ?? null,
        purchaseOrder: payload.purchaseOrder ? mapServerOrderToClient(payload.purchaseOrder) : undefined,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to process material receipt.' };
    }
  },

  async getManufacturerInventory(): Promise<{ lots: ManufacturerInventoryLot[]; ledger: any[] }> {
    const token = await getAccessToken();
    if (!token) return { lots: [], ledger: [] };
    try {
      const resp = await fetch('/api/procurement/inventory', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok) return { lots: [], ledger: [] };
      const lots: ManufacturerInventoryLot[] = (payload.lots ?? []).map((r: any) => ({
        id: String(r.id),
        materialName: String(r.material_name ?? ''),
        supplierName: String(r.supplier_name ?? 'Verified Supplier'),
        lotId: String(r.lot_id ?? ''),
        availableQty: Number(r.available_qty ?? 0),
        reservedQty: Number(r.reserved_qty ?? 0),
        unit: (r.unit || 'kg') as any,
        purchaseDate: r.purchase_date ? String(r.purchase_date).slice(0, 10) : '',
        dispatchDate: r.dispatch_date ? String(r.dispatch_date).slice(0, 10) : undefined,
        receivedDate: r.received_date ? String(r.received_date).slice(0, 10) : '',
        inspectionDate: r.inspection_date ? String(r.inspection_date).slice(0, 10) : '',
        acceptanceDate: r.acceptance_date ? String(r.acceptance_date).slice(0, 10) : undefined,
        expiryDate: r.expiry_date ? String(r.expiry_date).slice(0, 10) : undefined,
        qualityStatus: r.quality_status ?? 'Accepted',
        storageLocation: r.storage_location ?? 'Main Raw Material Store',
      }));
      return { lots, ledger: payload.ledger ?? [] };
    } catch {
      return { lots: [], ledger: [] };
    }
  },
};
