import { invokeSupabaseEdgeFunction } from './newSupabaseEdgeClient';

export interface SupplierConfirmedRequirement {
  id: string;
  supplierUserId: string;
  supplierBusinessName: string;
  ingredientName: string;
  requiredQuantityKg: number;
  qualityGrade: string;
  desiredPurchaseDate: string;
  desiredDeliveryDate: string;
  deliveryLocation: string;
  status: string;
  supplierResponseNote: string;
  createdAt: string;
}

export const newPurchaseOrderWorkflow = {
  async getManufacturerFulfilledRequirements(): Promise<SupplierConfirmedRequirement[]> {
    const res = await invokeSupabaseEdgeFunction<{ ok: boolean; items?: any[] }>(
      'new-procurement',
      { action: 'receiving_queue' }
    );
    if (!res.ok || !Array.isArray(res.data?.items)) {
      return [];
    }

    return res.data.items
      .filter((item: any) => item.hasPurchaseOrder === false && item.canConfirmPo === true)
      .map((item: any) => ({
        id: String(item.sourceRequirementId || item.requestId || item.id),
        supplierUserId: String(item.supplierUserId || item.fpoId || ''),
        supplierBusinessName: String(item.fpoName || 'Verified Supplier'),
        ingredientName: String(item.ingredientName || ''),
        requiredQuantityKg: Number(item.quantityOrdered || 0),
        qualityGrade: String(item.qualityGrade || 'Grade A'),
        desiredPurchaseDate: String(item.createdAt || '').slice(0, 10),
        desiredDeliveryDate: String(item.expectedDeliveryDate || ''),
        deliveryLocation: String(item.deliveryAddress || 'Plant Warehouse'),
        status: String(item.status || 'ACCEPTED').toLowerCase(),
        supplierResponseNote: String(item.dispatchNotes || ''),
        createdAt: String(item.createdAt || ''),
      }));
  },

  async createPurchaseOrderFromRequirement(
    requirementId: string
  ): Promise<{ ok: boolean; error?: string; poId?: string; alreadyExisted?: boolean; purchaseOrder?: any }> {
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      alreadyExisted?: boolean;
      purchaseOrder?: any;
    }>('new-procurement', {
      action: 'po_from_requirement',
      requirementId,
    });

    if (!res.ok) {
      return {
        ok: false,
        error: res.error || 'Failed to create Purchase Order.',
      };
    }

    return {
      ok: true,
      poId: res.data?.purchaseOrder?.id,
      alreadyExisted: Boolean(res.data?.alreadyExisted),
      purchaseOrder: res.data?.purchaseOrder,
    };
  },
};
