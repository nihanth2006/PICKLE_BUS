import { SupplierOrder, ManufacturerInventoryLot } from '@/types';
import { buildReceiptIdempotencyKey } from './newProcurementChainRules';
import { invokeSupabaseEdgeFunction } from './newSupabaseEdgeClient';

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
    const res = await invokeSupabaseEdgeFunction<{ ok: boolean; orders?: any[] }>(
      'new-procurement',
      { action: 'list_purchase_orders', role }
    );
    if (!res.ok || !Array.isArray(res.data?.orders)) return [];
    return res.data.orders.map(mapServerOrderToClient);
  },

  async getReceivingQueue(): Promise<ReceivingQueueOrder[]> {
    const res = await invokeSupabaseEdgeFunction<{ ok: boolean; items?: any[] }>(
      'new-procurement',
      { action: 'receiving_queue' }
    );
    if (!res.ok || !Array.isArray(res.data?.items)) return [];
    return res.data.items.map(mapServerOrderToClient);
  },

  async updatePurchaseOrderStatus(
    poId: string,
    status: string,
    meta?: { vehicleRef?: string; notes?: string }
  ): Promise<{ ok: boolean; error?: string; purchaseOrder?: ReceivingQueueOrder }> {
    const res = await invokeSupabaseEdgeFunction<{ ok: boolean; purchaseOrder?: any }>(
      'new-procurement',
      {
        action: 'update_po_status',
        poId,
        status,
        vehicleRef: meta?.vehicleRef,
        notes: meta?.notes,
      }
    );
    if (!res.ok) {
      return { ok: false, error: res.error || 'Failed to update status.' };
    }
    return {
      ok: true,
      purchaseOrder: res.data?.purchaseOrder
        ? mapServerOrderToClient(res.data.purchaseOrder)
        : undefined,
    };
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

    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      idempotentReplay?: boolean;
      addedInventoryQty?: number;
      remainingPendingQty?: number;
      lotCode?: string | null;
      purchaseOrder?: any;
    }>('new-procurement', {
      action: 'receive_material',
      poId: input.purchaseOrderId,
      receivedQuantity: input.receivedQuantity,
      acceptedQuantity: input.acceptedQuantity,
      rejectedQuantity: input.rejectedQuantity,
      rejectionReason: input.rejectionReason || '',
      inspectionNotes: input.inspectionNotes || '',
      inspectorName: input.receivedBy || 'Quality Inspector',
      storageLocation: input.storageLocation || 'Main Raw Material Store',
      idempotencyKey,
    });

    if (!res.ok || !res.data) {
      return { ok: false, error: res.error || 'Failed to record material receipt.' };
    }

    return {
      ok: true,
      idempotentReplay: Boolean(res.data.idempotentReplay),
      addedInventoryQty: Number(res.data.addedInventoryQty ?? 0),
      remainingPendingQty: Number(res.data.remainingPendingQty ?? 0),
      lotCode: res.data.lotCode ?? null,
      purchaseOrder: res.data.purchaseOrder
        ? mapServerOrderToClient(res.data.purchaseOrder)
        : undefined,
    };
  },

  async getManufacturerInventory(): Promise<{ lots: ManufacturerInventoryLot[]; ledger: any[] }> {
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      lots?: any[];
      ledger?: any[];
    }>('new-procurement', { action: 'list_inventory' });

    if (!res.ok || !res.data) return { lots: [], ledger: [] };
    const lots: ManufacturerInventoryLot[] = (res.data.lots ?? []).map((r: any) => ({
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
    return { lots, ledger: res.data.ledger ?? [] };
  },
};
