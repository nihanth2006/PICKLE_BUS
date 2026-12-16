import { supabase, isSupabaseConfigured } from '@/lib/supabase';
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
  SupplierHubRequirementStatus,
  SupplierHubStockStatus,
} from './newSupplierHubRules';
import { invokeSupabaseEdgeFunction } from './newSupabaseEdgeClient';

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

function isEdgeFunctionUnavailable(res: { status?: number; error?: string }): boolean {
  if (res.status === 404 || res.status === 0 || res.status === 502 || res.status === 503) {
    return true;
  }
  const msg = String(res.error || '').toLowerCase();
  return (
    msg.includes('failed to send a request to the edge function') ||
    msg.includes('functionsfetcherror') ||
    msg.includes('not found') ||
    msg.includes('network error') ||
    msg.includes('failed to fetch')
  );
}

function isMissingTableError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return code === '42P01' || code === 'PGRST205' || msg.includes('could not find the table') || msg.includes('does not exist');
}

function normalizeImageList(raw: unknown): IngredientImageItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item: any) => {
      if (typeof item === 'string') {
        return { path: item, url: item };
      }
      if (item && typeof item === 'object' && typeof item.url === 'string') {
        return {
          path: String(item.path || item.url),
          url: String(item.url),
          name: item.name ? String(item.name) : undefined,
        };
      }
      return null;
    })
    .filter((x): x is IngredientImageItem => Boolean(x));
}

function mapDbGodown(
  row: any,
  stats?: { count: number; available: number; reserved: number }
): SupplierGodownWithStats {
  return {
    id: String(row.id),
    supplierUserId: String(row.supplier_user_id),
    godownName: String(row.godown_name ?? ''),
    address: String(row.address ?? row.address_line ?? ''),
    city: String(row.city ?? ''),
    state: String(row.state ?? ''),
    postalCode: String(row.postal_code ?? row.pincode ?? ''),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    ingredientsCount: stats?.count ?? 0,
    totalAvailableKg: stats?.available ?? 0,
    totalReservedKg: stats?.reserved ?? 0,
  };
}

function mapDbIngredient(row: any): SupplierHubIngredient {
  const avail = Number(row.available_quantity_kg ?? 0);
  const resv = Number(row.reserved_quantity_kg ?? 0);
  const rawStatus = String(row.stock_status ?? '');
  const stockStatus: SupplierHubStockStatus =
    rawStatus === 'Reserved' || rawStatus === 'Sold Out' || rawStatus === 'Available'
      ? rawStatus
      : avail <= 0
        ? resv > 0
          ? 'Reserved'
          : 'Sold Out'
        : 'Available';

  return {
    id: String(row.id),
    supplierUserId: String(row.supplier_user_id),
    godownId: String(row.godown_id ?? ''),
    supplierBusinessName: String(row.supplier_business_name || 'Verified Supplier'),
    ingredientName: String(row.ingredient_name ?? ''),
    ingredientCategory: String(row.ingredient_category ?? 'Spices & Chillies'),
    totalQuantityKg: Number(row.total_quantity_kg ?? avail),
    availableQuantityKg: avail,
    reservedQuantityKg: resv,
    soldQuantityKg: Number(row.sold_quantity_kg ?? 0),
    qualityGrade: String(row.quality_grade ?? 'Grade A'),
    customQualitySpecs: String(row.custom_quality_specs ?? ''),
    pricePerKg: row.price_per_kg != null ? Number(row.price_per_kg) : null,
    availableFromDate: String(row.available_from_date ?? new Date().toISOString().slice(0, 10)),
    godownName: String(row.godown_name ?? ''),
    godownAddress: String(row.godown_address ?? ''),
    city: String(row.city ?? ''),
    state: String(row.state ?? ''),
    postalCode: String(row.postal_code ?? ''),
    description: String(row.description ?? ''),
    imageUrls: normalizeImageList(row.image_urls ?? row.images),
    stockStatus,
    isActive: row.is_active !== false,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapDbStockLog(row: any): IngredientStockLog {
  return {
    id: String(row.id),
    ingredientId: String(row.ingredient_id),
    supplierUserId: String(row.supplier_user_id),
    actorUserId: row.actor_user_id ? String(row.actor_user_id) : null,
    changeType: String(row.change_type ?? 'EDITED'),
    deltaKg: Number(row.delta_kg ?? 0),
    previousAvailableKg: Number(row.previous_available_kg ?? 0),
    newAvailableKg: Number(row.new_available_kg ?? 0),
    previousReservedKg: Number(row.previous_reserved_kg ?? 0),
    newReservedKg: Number(row.new_reserved_kg ?? 0),
    referenceRequirementId: row.reference_requirement_id ? String(row.reference_requirement_id) : null,
    note: String(row.note ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapDbRequirement(row: any): SupplierHubRequirementWithSupplier {
  return {
    id: String(row.id),
    manufacturerUserId: String(row.manufacturer_user_id),
    manufacturerBusinessName: String(row.manufacturer_business_name || 'Manufacturer Partner'),
    supplierUserId: String(row.supplier_user_id),
    ingredientListingId: String(row.ingredient_listing_id),
    ingredientName: String(row.ingredient_name ?? ''),
    requiredQuantityKg: Number(row.required_quantity_kg ?? 0),
    requiredQualityGrade: String(row.required_quality_grade ?? ''),
    desiredPurchaseDate: String(row.desired_purchase_date ?? ''),
    desiredDeliveryDate: String(row.desired_delivery_date ?? ''),
    manufacturerDeliveryLocation: String(row.manufacturer_delivery_location ?? ''),
    additionalRequirements: String(row.additional_requirements ?? ''),
    godownName: String(row.godown_name ?? ''),
    supplierCity: String(row.supplier_city ?? ''),
    supplierState: String(row.supplier_state ?? ''),
    status: (String(row.status || 'pending') as SupplierHubRequirementStatus),
    supplierResponseNote: String(row.supplier_response_note ?? ''),
    stockReservedAt: row.stock_reserved_at ? String(row.stock_reserved_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    supplierBusinessName: row.supplier_business_name ? String(row.supplier_business_name) : undefined,
  };
}

async function getSignedInUser(): Promise<{ id: string; user: any } | null> {
  if (!supabase || !isSupabaseConfigured()) return null;
  const { data } = await supabase.auth.getUser();
  if (!data?.user?.id) return null;
  return { id: data.user.id, user: data.user };
}

async function resolveSupplierBusinessName(userId: string, user: any): Promise<string> {
  if (!supabase) return 'Verified Supplier';
  const [spRes, cpRes] = await Promise.all([
    supabase
      .from('supplier_profiles')
      .select('company_name')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('customer_profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle(),
  ]);
  const meta = user?.user_metadata ?? {};
  return String(
    spRes.data?.company_name ||
      meta.company_name ||
      meta.business_name ||
      cpRes.data?.full_name ||
      meta.full_name ||
      user?.email?.split('@')[0] ||
      'Verified Supplier'
  ).trim();
}

async function ensureSupplierGodownDirect(
  userId: string,
  payload: {
    godownId?: string;
    godownName: string;
    godownAddress: string;
    city: string;
    state: string;
    postalCode?: string;
  }
): Promise<{ ok: true; godown: SupplierGodownWithStats } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Supabase client is not configured.' };

  if (payload.godownId) {
    const { data: existingById } = await supabase
      .from('new_supplier_godowns')
      .select('*')
      .eq('id', payload.godownId)
      .eq('supplier_user_id', userId)
      .maybeSingle();
    if (existingById) {
      return { ok: true, godown: mapDbGodown(existingById) };
    }
  }

  const cleanName = payload.godownName.trim();
  const cleanAddress = payload.godownAddress.trim();
  const cleanCity = payload.city.trim();
  const cleanState = payload.state.trim();
  const cleanPostal = String(payload.postalCode ?? '').trim();

  // Check for existing godown matching unique index (supplier_user_id, lower(trim(godown_name)), lower(trim(city)))
  const { data: ownGodowns, error: listErr } = await supabase
    .from('new_supplier_godowns')
    .select('*')
    .eq('supplier_user_id', userId);

  if (listErr) {
    if (isMissingTableError(listErr)) {
      return {
        ok: false,
        error: 'Supplier Hub database tables are not provisioned yet. Run supabase/new_supplier_hub_migration.sql in Supabase SQL Editor.',
      };
    }
    return { ok: false, error: listErr.message || 'Unable to verify godown.' };
  }

  const matched = (ownGodowns ?? []).find(
    (g: any) =>
      String(g.godown_name ?? '').trim().toLowerCase() === cleanName.toLowerCase() &&
      String(g.city ?? '').trim().toLowerCase() === cleanCity.toLowerCase()
  );

  if (matched) {
    return { ok: true, godown: mapDbGodown(matched) };
  }

  const { data: created, error: insertErr } = await supabase
    .from('new_supplier_godowns')
    .insert({
      supplier_user_id: userId,
      godown_name: cleanName,
      address: cleanAddress,
      city: cleanCity,
      state: cleanState,
      postal_code: cleanPostal,
      is_active: true,
    })
    .select('*')
    .single();

  if (insertErr || !created) {
    return { ok: false, error: insertErr?.message || 'Unable to create godown record.' };
  }

  return { ok: true, godown: mapDbGodown(created) };
}

/**
 * Direct Supabase PostgreSQL + RLS + Atomic RPC fallback when the
 * `new-supplier-hub` Edge Function has not been deployed yet (HTTP 404).
 * Security is strictly enforced by PostgreSQL RLS policies and SECURITY DEFINER RPCs.
 */
async function directSupabaseFallback<T extends HubResponseBase>(
  action: string,
  payload: Record<string, any>
): Promise<T> {
  if (!supabase || !isSupabaseConfigured()) {
    return { ok: false, statusCode: 503, error: 'Supabase client is not configured.' } as T;
  }

  const authInfo = await getSignedInUser();
  if (!authInfo) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Please sign in with an active Supabase session.',
    } as T;
  }
  const { id: userId, user } = authInfo;

  try {
    if (action === 'supplier_dashboard') {
      const [gRes, iRes, rRes, lRes] = await Promise.all([
        supabase
          .from('new_supplier_godowns')
          .select('*')
          .eq('supplier_user_id', userId)
          .order('created_at', { ascending: false }),
        supabase
          .from('new_supplier_ingredients')
          .select('*')
          .eq('supplier_user_id', userId)
          .order('updated_at', { ascending: false }),
        supabase
          .from('new_manufacturer_requirements')
          .select('*')
          .eq('supplier_user_id', userId)
          .order('created_at', { ascending: false }),
        supabase
          .from('new_ingredient_stock_logs')
          .select('*')
          .eq('supplier_user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (gRes.error && isMissingTableError(gRes.error)) {
        return {
          ok: false,
          statusCode: 503,
          migrationPending: true,
          migrationFile: 'supabase/new_supplier_hub_migration.sql',
          error: 'Supplier Hub schema tables are not provisioned yet.',
        } as T;
      }

      const godownRows = gRes.data ?? [];
      const ingredientRows = iRes.data ?? [];
      const reqRows = rRes.data ?? [];
      const logRows = lRes.data ?? [];

      const statsByGodown = new Map<string, { count: number; available: number; reserved: number }>();
      for (const ing of ingredientRows) {
        const gid = String(ing.godown_id ?? '');
        const prev = statsByGodown.get(gid) ?? { count: 0, available: 0, reserved: 0 };
        prev.count += 1;
        prev.available += Number(ing.available_quantity_kg ?? 0);
        prev.reserved += Number(ing.reserved_quantity_kg ?? 0);
        statsByGodown.set(gid, prev);
      }

      const godowns = godownRows.map((g: any) => mapDbGodown(g, statsByGodown.get(String(g.id))));
      const ingredients = ingredientRows.map(mapDbIngredient);
      const requirements = reqRows.map(mapDbRequirement);
      const stockLogs = logRows.map(mapDbStockLog);

      const activeListings = ingredients.filter((i) => i.isActive);
      const distinctNames = new Set(activeListings.map((i) => i.ingredientName.trim().toLowerCase()));
      const metrics: SupplierHubDashboardMetrics = {
        activeListingsCount: activeListings.length,
        totalAvailableKg: Math.round(
          activeListings.reduce((sum, i) => sum + i.availableQuantityKg, 0) * 100
        ) / 100,
        distinctIngredientsCount: distinctNames.size,
        reservedStockKg: Math.round(
          ingredients.reduce((sum, i) => sum + i.reservedQuantityKg, 0) * 100
        ) / 100,
        soldOutCount: ingredients.filter((i) => i.stockStatus === 'Sold Out' || i.availableQuantityKg <= 0).length,
        incomingEnquiriesCount: requirements.filter(
          (r) => r.status === 'pending' || r.status === 'in_discussion'
        ).length,
        activeGodownsCount: godowns.filter((g) => g.isActive).length,
      };

      return {
        ok: true,
        statusCode: 200,
        metrics,
        godowns,
        ingredients,
        requirements,
        stockLogs,
      } as unknown as T;
    }

    if (action === 'list_godowns') {
      const [gRes, iRes] = await Promise.all([
        supabase
          .from('new_supplier_godowns')
          .select('*')
          .eq('supplier_user_id', userId)
          .order('created_at', { ascending: false }),
        supabase
          .from('new_supplier_ingredients')
          .select('godown_id, available_quantity_kg, reserved_quantity_kg')
          .eq('supplier_user_id', userId),
      ]);
      if (gRes.error) {
        return {
          ok: false,
          statusCode: isMissingTableError(gRes.error) ? 503 : 400,
          migrationPending: isMissingTableError(gRes.error),
          error: gRes.error.message,
        } as T;
      }
      const statsByGodown = new Map<string, { count: number; available: number; reserved: number }>();
      for (const ing of iRes.data ?? []) {
        const gid = String(ing.godown_id ?? '');
        const prev = statsByGodown.get(gid) ?? { count: 0, available: 0, reserved: 0 };
        prev.count += 1;
        prev.available += Number(ing.available_quantity_kg ?? 0);
        prev.reserved += Number(ing.reserved_quantity_kg ?? 0);
        statsByGodown.set(gid, prev);
      }
      return {
        ok: true,
        statusCode: 200,
        godowns: (gRes.data ?? []).map((g: any) => mapDbGodown(g, statsByGodown.get(String(g.id)))),
      } as unknown as T;
    }

    if (action === 'create_godown') {
      const ensured = await ensureSupplierGodownDirect(userId, {
        godownName: String(payload.godownName ?? ''),
        godownAddress: String(payload.address ?? ''),
        city: String(payload.city ?? ''),
        state: String(payload.state ?? ''),
        postalCode: String(payload.postalCode ?? ''),
      });
      if (!ensured.ok) {
        return { ok: false, statusCode: 400, error: ensured.error } as T;
      }
      return { ok: true, statusCode: 200, godown: ensured.godown } as unknown as T;
    }

    if (action === 'update_godown') {
      const { data, error } = await supabase.rpc('new_update_godown_and_sync_ingredients', {
        p_godown_id: payload.godownId,
        p_godown_name: String(payload.godownName ?? '').trim(),
        p_address: String(payload.address ?? '').trim(),
        p_city: String(payload.city ?? '').trim(),
        p_state: String(payload.state ?? '').trim(),
        p_postal_code: String(payload.postalCode ?? '').trim(),
      });
      if (error || !data) {
        return { ok: false, statusCode: 400, error: error?.message || 'Unable to update godown.' } as T;
      }
      return { ok: true, statusCode: 200, godown: mapDbGodown(data) } as unknown as T;
    }

    if (action === 'create_ingredient') {
      const godownRes = await ensureSupplierGodownDirect(userId, {
        godownId: payload.godownId,
        godownName: String(payload.godownName ?? ''),
        godownAddress: String(payload.godownAddress ?? ''),
        city: String(payload.city ?? ''),
        state: String(payload.state ?? ''),
        postalCode: String(payload.postalCode ?? ''),
      });
      if (!godownRes.ok) {
        return { ok: false, statusCode: 400, error: godownRes.error } as T;
      }

      const businessName = await resolveSupplierBusinessName(userId, user);
      const qty = Math.max(0, Number(payload.availableQuantityKg ?? 0));
      const status: SupplierHubStockStatus =
        payload.stockStatus === 'Reserved' || payload.stockStatus === 'Sold Out' || payload.stockStatus === 'Available'
          ? payload.stockStatus
          : qty <= 0
            ? 'Sold Out'
            : 'Available';

      const { data: created, error: insErr } = await supabase
        .from('new_supplier_ingredients')
        .insert({
          supplier_user_id: userId,
          godown_id: godownRes.godown.id,
          supplier_business_name: businessName,
          ingredient_name: String(payload.ingredientName ?? '').trim(),
          ingredient_category: String(payload.ingredientCategory ?? 'Spices & Chillies').trim(),
          total_quantity_kg: qty,
          available_quantity_kg: status === 'Sold Out' ? 0 : qty,
          reserved_quantity_kg: 0,
          sold_quantity_kg: 0,
          quality_grade: String(payload.qualityGrade ?? 'Grade A').trim(),
          custom_quality_specs: String(payload.customQualitySpecs ?? '').trim(),
          price_per_kg:
            payload.pricePerKg != null && Number(payload.pricePerKg) > 0
              ? Number(payload.pricePerKg)
              : null,
          available_from_date: String(
            payload.availableFromDate || new Date().toISOString().slice(0, 10)
          ),
          godown_name: godownRes.godown.godownName,
          godown_address: godownRes.godown.address,
          city: godownRes.godown.city,
          state: godownRes.godown.state,
          postal_code: godownRes.godown.postalCode,
          description: String(payload.description ?? '').trim(),
          image_urls: normalizeImageList(payload.imageUrls),
          stock_status: status,
          is_active: true,
        })
        .select('*')
        .single();

      if (insErr || !created) {
        return {
          ok: false,
          statusCode: 400,
          error: insErr?.message || 'Unable to publish raw ingredient.',
        } as T;
      }

      // Best-effort stock audit log
      await supabase.from('new_ingredient_stock_logs').insert({
        ingredient_id: created.id,
        supplier_user_id: userId,
        actor_user_id: userId,
        change_type: 'CREATED',
        delta_kg: Number(created.available_quantity_kg ?? 0),
        previous_available_kg: 0,
        new_available_kg: Number(created.available_quantity_kg ?? 0),
        previous_reserved_kg: 0,
        new_reserved_kg: 0,
        note: 'Published raw ingredient listing',
      });

      return {
        ok: true,
        statusCode: 200,
        ingredient: mapDbIngredient(created),
      } as unknown as T;
    }

    if (action === 'update_ingredient') {
      const godownRes = await ensureSupplierGodownDirect(userId, {
        godownId: payload.godownId,
        godownName: String(payload.godownName ?? ''),
        godownAddress: String(payload.godownAddress ?? ''),
        city: String(payload.city ?? ''),
        state: String(payload.state ?? ''),
        postalCode: String(payload.postalCode ?? ''),
      });
      if (!godownRes.ok) {
        return { ok: false, statusCode: 400, error: godownRes.error } as T;
      }

      const qty = Math.max(0, Number(payload.availableQuantityKg ?? 0));
      const status: SupplierHubStockStatus =
        payload.stockStatus === 'Reserved' || payload.stockStatus === 'Sold Out' || payload.stockStatus === 'Available'
          ? payload.stockStatus
          : qty <= 0
            ? 'Sold Out'
            : 'Available';

      const { data: updated, error: updErr } = await supabase
        .from('new_supplier_ingredients')
        .update({
          godown_id: godownRes.godown.id,
          ingredient_name: String(payload.ingredientName ?? '').trim(),
          ingredient_category: String(payload.ingredientCategory ?? 'Spices & Chillies').trim(),
          available_quantity_kg: status === 'Sold Out' ? 0 : qty,
          quality_grade: String(payload.qualityGrade ?? 'Grade A').trim(),
          custom_quality_specs: String(payload.customQualitySpecs ?? '').trim(),
          price_per_kg:
            payload.pricePerKg != null && Number(payload.pricePerKg) > 0
              ? Number(payload.pricePerKg)
              : null,
          available_from_date: String(
            payload.availableFromDate || new Date().toISOString().slice(0, 10)
          ),
          godown_name: godownRes.godown.godownName,
          godown_address: godownRes.godown.address,
          city: godownRes.godown.city,
          state: godownRes.godown.state,
          postal_code: godownRes.godown.postalCode,
          description: String(payload.description ?? '').trim(),
          image_urls: normalizeImageList(payload.imageUrls),
          stock_status: status,
        })
        .eq('id', payload.ingredientId)
        .eq('supplier_user_id', userId)
        .select('*')
        .single();

      if (updErr || !updated) {
        return {
          ok: false,
          statusCode: 400,
          error: updErr?.message || 'Unable to update ingredient listing.',
        } as T;
      }

      return { ok: true, statusCode: 200, ingredient: mapDbIngredient(updated) } as unknown as T;
    }

    if (action === 'adjust_stock') {
      const { data, error } = await supabase.rpc('new_adjust_ingredient_stock', {
        p_ingredient_id: payload.ingredientId,
        p_new_available_kg:
          payload.availableQuantityKg != null ? Number(payload.availableQuantityKg) : null,
        p_stock_status: payload.stockStatus ?? null,
        p_is_active: typeof payload.isActive === 'boolean' ? payload.isActive : null,
        p_note: String(payload.note ?? ''),
      });
      if (error || !data) {
        return { ok: false, statusCode: 400, error: error?.message || 'Unable to adjust stock.' } as T;
      }
      return { ok: true, statusCode: 200, ingredient: mapDbIngredient(data) } as unknown as T;
    }

    if (action === 'delete_ingredient') {
      const { error } = await supabase.rpc('new_delete_supplier_ingredient', {
        p_ingredient_id: payload.ingredientId,
      });
      if (error) {
        return { ok: false, statusCode: 400, error: error.message || 'Unable to delete listing.' } as T;
      }
      return { ok: true, statusCode: 200, deletedId: String(payload.ingredientId) } as unknown as T;
    }

    if (action === 'marketplace') {
      const { data, error } = await supabase
        .from('new_supplier_ingredients')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) {
        return {
          ok: false,
          statusCode: isMissingTableError(error) ? 503 : 400,
          migrationPending: isMissingTableError(error),
          error: error.message,
        } as T;
      }

      const allItems = (data ?? []).map(mapDbIngredient);
      const cities = Array.from(new Set(allItems.map((i) => i.city).filter(Boolean))).sort();
      const states = Array.from(new Set(allItems.map((i) => i.state).filter(Boolean))).sort();
      const categories = Array.from(
        new Set(allItems.map((i) => i.ingredientCategory).filter(Boolean))
      ).sort();

      const q = String(payload.search ?? '').trim().toLowerCase();
      let filtered = allItems.filter((item) => {
        if (!payload.includeSoldOut && (item.stockStatus === 'Sold Out' || item.availableQuantityKg <= 0)) {
          return false;
        }
        if (payload.category && item.ingredientCategory.toLowerCase() !== String(payload.category).toLowerCase()) {
          return false;
        }
        if (payload.qualityGrade && item.qualityGrade.toLowerCase() !== String(payload.qualityGrade).toLowerCase()) {
          return false;
        }
        if (payload.city && item.city.toLowerCase() !== String(payload.city).toLowerCase()) {
          return false;
        }
        if (payload.state && item.state.toLowerCase() !== String(payload.state).toLowerCase()) {
          return false;
        }
        if (payload.minAvailableKg && item.availableQuantityKg < Number(payload.minAvailableKg)) {
          return false;
        }
        if (payload.maxPricePerKg && item.pricePerKg != null && item.pricePerKg > Number(payload.maxPricePerKg)) {
          return false;
        }
        if (q) {
          const hay = `${item.ingredientName} ${item.ingredientCategory} ${item.city} ${item.state} ${item.godownName} ${item.supplierBusinessName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (payload.sortBy === 'lowest_price') {
        filtered = filtered.sort(
          (a, b) => (a.pricePerKg ?? Number.MAX_SAFE_INTEGER) - (b.pricePerKg ?? Number.MAX_SAFE_INTEGER)
        );
      } else if (payload.sortBy === 'highest_stock') {
        filtered = filtered.sort((a, b) => b.availableQuantityKg - a.availableQuantityKg);
      }

      return {
        ok: true,
        statusCode: 200,
        listings: filtered,
        facets: { cities, states, categories },
      } as unknown as T;
    }

    if (action === 'get_listing') {
      const { data, error } = await supabase
        .from('new_supplier_ingredients')
        .select('*')
        .eq('id', payload.listingId)
        .maybeSingle();

      if (error || !data) {
        return { ok: false, statusCode: 404, error: error?.message || 'Listing not found.' } as T;
      }
      return { ok: true, statusCode: 200, listing: mapDbIngredient(data) } as unknown as T;
    }

    if (action === 'manufacturer_requirements') {
      const { data, error } = await supabase
        .from('new_manufacturer_requirements')
        .select('*')
        .eq('manufacturer_user_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        return { ok: false, statusCode: 400, error: error.message } as T;
      }
      return {
        ok: true,
        statusCode: 200,
        requirements: (data ?? []).map(mapDbRequirement),
      } as unknown as T;
    }

    if (action === 'submit_requirement') {
      const { data: listing, error: lErr } = await supabase
        .from('new_supplier_ingredients')
        .select('*')
        .eq('id', payload.ingredientListingId)
        .single();
      if (lErr || !listing) {
        return { ok: false, statusCode: 404, error: 'Selected ingredient listing not found.' } as T;
      }
      const { data: mfgProf } = await supabase
        .from('manufacturer_profiles')
        .select('company_name')
        .eq('id', userId)
        .maybeSingle();

      const { data: created, error: insErr } = await supabase
        .from('new_manufacturer_requirements')
        .insert({
          manufacturer_user_id: userId,
          manufacturer_business_name: String(
            mfgProf?.company_name || user?.user_metadata?.company_name || 'Manufacturer Partner'
          ),
          supplier_user_id: listing.supplier_user_id,
          ingredient_listing_id: listing.id,
          ingredient_name: listing.ingredient_name,
          required_quantity_kg: Number(payload.requiredQuantityKg),
          required_quality_grade: String(payload.requiredQualityGrade || listing.quality_grade || ''),
          desired_purchase_date: String(payload.desiredPurchaseDate),
          desired_delivery_date: String(payload.desiredDeliveryDate),
          manufacturer_delivery_location: String(payload.manufacturerDeliveryLocation ?? '').trim(),
          additional_requirements: String(payload.additionalRequirements ?? '').trim(),
          godown_name: listing.godown_name,
          supplier_city: listing.city,
          supplier_state: listing.state,
          status: 'pending',
        })
        .select('*')
        .single();

      if (insErr || !created) {
        return { ok: false, statusCode: 400, error: insErr?.message || 'Unable to submit requirement.' } as T;
      }
      return { ok: true, statusCode: 200, requirement: mapDbRequirement(created) } as unknown as T;
    }

    if (action === 'respond_requirement') {
      const { data, error } = await supabase.rpc('new_confirm_requirement_and_reserve_stock', {
        p_requirement_id: payload.requirementId,
        p_action: String(payload.decision ?? ''),
        p_supplier_note: String(payload.note ?? ''),
      });
      if (error || !data) {
        return { ok: false, statusCode: 400, error: error?.message || 'Unable to update requirement.' } as T;
      }
      return {
        ok: true,
        statusCode: 200,
        requirement: data.requirement ? mapDbRequirement(data.requirement) : undefined,
        ingredient: data.ingredient ? mapDbIngredient(data.ingredient) : undefined,
      } as unknown as T;
    }

    return { ok: false, statusCode: 400, error: `Unsupported Supplier Hub action: ${action}` } as T;
  } catch (err: any) {
    return {
      ok: false,
      statusCode: 500,
      error: String(err?.message || 'Direct Supabase Supplier Hub request failed.'),
    } as T;
  }
}

async function hubInvoke<T extends HubResponseBase>(
  action: string,
  payload: Record<string, any> = {}
): Promise<T> {
  const res = await invokeSupabaseEdgeFunction<T>('new-supplier-hub', {
    action,
    ...payload,
  });

  if (res.ok) {
    return {
      ...(res.data ?? {}),
      ok: Boolean((res.data as any)?.ok ?? true),
      statusCode: res.status ?? 200,
    } as T;
  }

  // If the Edge Function is not deployed yet (HTTP 404 / FunctionsFetchError),
  // seamlessly execute through RLS-protected Supabase tables & atomic RPCs.
  if (isEdgeFunctionUnavailable(res)) {
    return directSupabaseFallback<T>(action, payload);
  }

  return {
    ...(res.data ?? {}),
    ok: false,
    statusCode: res.status ?? 500,
    error: res.error || 'Supplier Hub request failed.',
  } as T;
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
    return hubInvoke('supplier_dashboard');
  },

  async getGodowns(): Promise<
    HubResponseBase & {
      godowns?: SupplierGodownWithStats[];
    }
  > {
    return hubInvoke('list_godowns');
  },

  async createGodown(
    input: GodownInput
  ): Promise<HubResponseBase & { godown?: SupplierGodown }> {
    return hubInvoke('create_godown', input as unknown as Record<string, any>);
  },

  async updateGodown(
    godownId: string,
    input: GodownInput
  ): Promise<HubResponseBase & { godown?: SupplierGodown }> {
    return hubInvoke('update_godown', {
      godownId,
      ...(input as unknown as Record<string, any>),
    });
  },

  async createIngredient(
    input: IngredientListingInput
  ): Promise<HubResponseBase & { ingredient?: SupplierHubIngredient }> {
    return hubInvoke('create_ingredient', input as unknown as Record<string, any>);
  },

  async updateIngredient(
    ingredientId: string,
    input: IngredientListingInput
  ): Promise<HubResponseBase & { ingredient?: SupplierHubIngredient }> {
    return hubInvoke('update_ingredient', {
      ingredientId,
      ...(input as unknown as Record<string, any>),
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
    return hubInvoke('adjust_stock', { ingredientId, ...payload });
  },

  async deleteIngredient(
    ingredientId: string
  ): Promise<HubResponseBase & { deletedId?: string }> {
    return hubInvoke('delete_ingredient', { ingredientId });
  },

  async getMarketplace(filters: IngredientFilterInput = {}): Promise<
    HubResponseBase & {
      listings?: SupplierHubIngredient[];
      facets?: { cities: string[]; states: string[]; categories: string[] };
    }
  > {
    return hubInvoke('marketplace', {
      search: filters.search,
      category: filters.category && filters.category !== 'All' ? filters.category : undefined,
      qualityGrade:
        filters.qualityGrade && filters.qualityGrade !== 'All' ? filters.qualityGrade : undefined,
      minAvailableKg: filters.minAvailableKg,
      city: filters.city,
      state: filters.state,
      maxPricePerKg: filters.maxPricePerKg,
      sortBy: filters.sortBy,
      includeSoldOut: filters.includeSoldOut,
    });
  },

  async getListingById(
    listingId: string
  ): Promise<HubResponseBase & { listing?: SupplierHubIngredient }> {
    return hubInvoke('get_listing', { listingId });
  },

  async getManufacturerRequirements(): Promise<
    HubResponseBase & {
      requirements?: SupplierHubRequirementWithSupplier[];
    }
  > {
    return hubInvoke('manufacturer_requirements');
  },

  async submitRequirement(
    input: ManufacturerRequirementInput & { selectedSupplierUserId?: string }
  ): Promise<HubResponseBase & { requirement?: ManufacturerHubRequirement }> {
    return hubInvoke('submit_requirement', input as unknown as Record<string, any>);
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
    return hubInvoke('respond_requirement', {
      requirementId,
      decision: payload.action,
      note: payload.note,
      acceptedQuantityKg: payload.acceptedQuantityKg,
      proposedDeliveryDate: payload.proposedDeliveryDate,
    });
  },
};
