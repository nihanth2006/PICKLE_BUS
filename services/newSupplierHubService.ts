import { supabase } from '@/lib/supabase';
import { pickLocalFile, uploadFpoMarketplaceMedia } from '@/lib/supabaseStorage';
import {
  GodownInput,
  IngredientFilterInput,
  IngredientImageItem,
  IngredientListingInput,
  IngredientStockLog,
  ManufacturerHubRequirement,
  ManufacturerRequirementInput,
  SupplierGodown,
  SupplierHubDashboardMetrics,
  SupplierHubIngredient,
  SupplierHubStockStatus,
} from './newSupplierHubRules';

export interface SupplierGodownWithStats extends SupplierGodown {
  ingredientsCount: number;
  totalAvailableKg: number;
  totalReservedKg: number;
}

export interface SupplierHubRequirementWithSupplier extends ManufacturerHubRequirement {
  supplierBusinessName?: string;
}

export interface HubResponseBase {
  ok: boolean;
  error?: string;
  migrationPending?: boolean;
  migrationFile?: string;
  statusCode?: number;
}

async function getAuthHeaders(): Promise<{ token: string | null; error?: string }> {
  if (!supabase) {
    return { token: null, error: 'Supabase client is not configured.' };
  }
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token ?? null;
  if (!token) {
    return { token: null, error: 'Authenticated Supabase session is required.' };
  }
  return { token };
}

async function hubFetch<T extends HubResponseBase>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: any } = {}
): Promise<T> {
  const { token, error: authErr } = await getAuthHeaders();
  if (!token) {
    return { ok: false, error: authErr || 'Sign in required.', statusCode: 401 } as T;
  }

  try {
    const resp = await fetch(path, {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });

    const payload = await resp.json().catch(() => ({}));
    return {
      ...payload,
      ok: Boolean(payload?.ok ?? resp.ok),
      statusCode: resp.status,
      error: payload?.error || (!resp.ok ? `Request failed (${resp.status})` : undefined),
    } as T;
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Network request failed while connecting to Supplier Hub.',
      statusCode: 0,
    } as T;
  }
}

export const newSupplierHubService = {
  async pickAndUploadIngredientImage(): Promise<{
    image?: IngredientImageItem;
    cancelled?: boolean;
    error?: string;
  }> {
    const picked = await pickLocalFile('image/jpeg,image/png,image/webp,image/*');
    if (!picked) {
      return { cancelled: true };
    }
    const uploaded = await uploadFpoMarketplaceMedia({
      folder: 'product-photos',
      file: picked.blob,
      fileName: picked.name,
      mimeType: picked.mimeType,
    });
    if (uploaded.error || !uploaded.data) {
      return { error: uploaded.error || 'Image upload failed.' };
    }
    return {
      image: {
        path: uploaded.data.path,
        url: uploaded.data.url,
        name: uploaded.data.name,
      },
    };
  },

  async getSupplierDashboard(): Promise<
    HubResponseBase & {
      metrics?: SupplierHubDashboardMetrics;
      godowns?: SupplierGodownWithStats[];
      ingredients?: SupplierHubIngredient[];
      requirements?: ManufacturerHubRequirement[];
      stockLogs?: IngredientStockLog[];
    }
  > {
    return hubFetch('/api/supplier-hub/supplier/dashboard');
  },

  async getGodowns(): Promise<
    HubResponseBase & {
      godowns?: SupplierGodownWithStats[];
    }
  > {
    return hubFetch('/api/supplier-hub/godowns');
  },

  async createGodown(
    input: GodownInput
  ): Promise<HubResponseBase & { godown?: SupplierGodown }> {
    return hubFetch('/api/supplier-hub/godowns', { method: 'POST', body: input });
  },

  async updateGodown(
    godownId: string,
    input: GodownInput
  ): Promise<HubResponseBase & { godown?: SupplierGodown }> {
    return hubFetch(`/api/supplier-hub/godowns/${encodeURIComponent(godownId)}`, {
      method: 'PUT',
      body: input,
    });
  },

  async createIngredient(
    input: IngredientListingInput
  ): Promise<HubResponseBase & { ingredient?: SupplierHubIngredient }> {
    return hubFetch('/api/supplier-hub/ingredients', { method: 'POST', body: input });
  },

  async updateIngredient(
    ingredientId: string,
    input: IngredientListingInput
  ): Promise<HubResponseBase & { ingredient?: SupplierHubIngredient }> {
    return hubFetch(`/api/supplier-hub/ingredients/${encodeURIComponent(ingredientId)}`, {
      method: 'PUT',
      body: input,
    });
  },

  async adjustStock(
    ingredientId: string,
    payload: {
      availableQuantityKg?: number;
      stockStatus?: SupplierHubStockStatus;
      isActive?: boolean;
      note?: string;
    }
  ): Promise<HubResponseBase & { ingredient?: SupplierHubIngredient }> {
    return hubFetch(
      `/api/supplier-hub/ingredients/${encodeURIComponent(ingredientId)}/stock`,
      { method: 'POST', body: payload }
    );
  },

  async deleteIngredient(
    ingredientId: string
  ): Promise<HubResponseBase & { deletedId?: string }> {
    return hubFetch(`/api/supplier-hub/ingredients/${encodeURIComponent(ingredientId)}`, {
      method: 'DELETE',
    });
  },

  async getMarketplace(filters: IngredientFilterInput = {}): Promise<
    HubResponseBase & {
      listings?: SupplierHubIngredient[];
      facets?: { cities: string[]; states: string[]; categories: string[] };
    }
  > {
    const qs = new URLSearchParams();
    if (filters.search) qs.set('search', filters.search);
    if (filters.category && filters.category !== 'All') qs.set('category', filters.category);
    if (filters.qualityGrade && filters.qualityGrade !== 'All')
      qs.set('qualityGrade', filters.qualityGrade);
    if (filters.minAvailableKg != null && filters.minAvailableKg > 0)
      qs.set('minAvailableKg', String(filters.minAvailableKg));
    if (filters.city) qs.set('city', filters.city);
    if (filters.state) qs.set('state', filters.state);
    if (filters.maxPricePerKg != null && filters.maxPricePerKg > 0)
      qs.set('maxPricePerKg', String(filters.maxPricePerKg));
    if (filters.sortBy) qs.set('sortBy', filters.sortBy);
    if (filters.includeSoldOut === false) qs.set('includeSoldOut', 'false');

    const queryString = qs.toString();
    return hubFetch(`/api/supplier-hub/marketplace${queryString ? `?${queryString}` : ''}`);
  },

  async getListingById(
    listingId: string
  ): Promise<HubResponseBase & { listing?: SupplierHubIngredient }> {
    return hubFetch(`/api/supplier-hub/listings/${encodeURIComponent(listingId)}`);
  },

  async getManufacturerRequirements(): Promise<
    HubResponseBase & {
      requirements?: SupplierHubRequirementWithSupplier[];
    }
  > {
    return hubFetch('/api/supplier-hub/manufacturer/requirements');
  },

  async submitRequirement(
    input: ManufacturerRequirementInput & { selectedSupplierUserId?: string }
  ): Promise<HubResponseBase & { requirement?: ManufacturerHubRequirement }> {
    return hubFetch('/api/supplier-hub/requirements', { method: 'POST', body: input });
  },

  async respondToRequirement(
    requirementId: string,
    payload: {
      action: 'confirm' | 'reject' | 'fulfill' | 'cancel' | 'in_discussion';
      note?: string;
      acceptedQuantityKg?: number;
      proposedDeliveryDate?: string;
    }
  ): Promise<
    HubResponseBase & {
      requirement?: ManufacturerHubRequirement;
      ingredient?: SupplierHubIngredient;
      purchaseOrder?: any;
    }
  > {
    return hubFetch(
      `/api/supplier-hub/requirements/${encodeURIComponent(requirementId)}/respond`,
      { method: 'POST', body: payload }
    );
  },
};
