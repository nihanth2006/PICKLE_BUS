import { supabase } from '@/lib/supabase';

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

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token ?? null;
}

export const newPurchaseOrderWorkflow = {
  async getManufacturerFulfilledRequirements(): Promise<SupplierConfirmedRequirement[]> {
    const token = await getAccessToken();
    if (!token) return [];

    try {
      const resp = await fetch('/api/procurement/receiving-queue', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok || !Array.isArray(payload.items)) {
        return [];
      }

      return payload.items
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
    } catch {
      return [];
    }
  },

  async createPurchaseOrderFromRequirement(
    requirementId: string
  ): Promise<{ ok: boolean; error?: string; poId?: string; alreadyExisted?: boolean; purchaseOrder?: any }> {
    const token = await getAccessToken();
    if (!token) {
      return { ok: false, error: 'Authenticated Supabase session required.' };
    }

    try {
      const resp = await fetch('/api/procurement/purchase-orders/from-requirement', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ requirementId }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok) {
        return {
          ok: false,
          error: payload.error || `Failed to create Purchase Order (${resp.status}).`,
        };
      }

      return {
        ok: true,
        poId: payload.purchaseOrder?.id,
        alreadyExisted: Boolean(payload.alreadyExisted),
        purchaseOrder: payload.purchaseOrder,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Network error while creating Purchase Order.',
      };
    }
  },
};
