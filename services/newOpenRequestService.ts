import { supabase } from '@/lib/supabase';
import {
  isUuid,
  resolveManufacturerDisplayName,
} from './newBusinessChatIdentity';
import { invokeSupabaseEdgeFunction } from './newSupabaseEdgeClient';

export interface ActiveManufacturerContext {
  userId?: string | null;
  companyName?: string | null;
  fullName?: string | null;
}

export interface ResolvedManufacturerInfo {
  companyName: string;
  fullName: string;
}

export interface OpenRequestInput {
  ingredientName: string;
  ingredientCategory: string;
  requiredQuantity: number;
  unit: string;
  qualityGrade?: string;
  specifications?: string;
  preferredSupplierType?: string;
  deliveryLocation: string;
  requiredDeliveryDate: string;
  maximumExpectedPrice?: number;
  additionalInstructions?: string;
}

export interface OpenRequestRecord extends OpenRequestInput {
  id: string;
  manufacturerUserId: string;
  manufacturerName?: string;
  status: 'draft' | 'open' | 'responses_received' | 'in_discussion' | 'fulfilled' | 'cancelled' | 'expired';
  publishedAt?: string;
  createdAt: string;
  responseCount?: number;
}

const LOCAL_STORAGE_REQUESTS_KEY = 'picklepro_new_open_requests_v1';
const LOCAL_STORAGE_RESPONSES_KEY = 'picklepro_new_open_request_responses_v1';
const MANUFACTURER_CACHE_TTL_MS = 60_000;

const manufacturerDirectoryCache = new Map<
  string,
  { info: ResolvedManufacturerInfo; cachedAt: number }
>();

export async function resolveManufacturerDirectory(
  manufacturerIds: string[],
  activeContext?: ActiveManufacturerContext
): Promise<Record<string, ResolvedManufacturerInfo>> {
  const result: Record<string, ResolvedManufacturerInfo> = {};
  const now = Date.now();

  if (
    activeContext?.userId &&
    (activeContext.companyName?.trim() || activeContext.fullName?.trim())
  ) {
    const activeInfo: ResolvedManufacturerInfo = {
      companyName: String(activeContext.companyName ?? '').trim(),
      fullName: String(activeContext.fullName ?? '').trim(),
    };
    manufacturerDirectoryCache.set(activeContext.userId, {
      info: activeInfo,
      cachedAt: now,
    });
    result[activeContext.userId] = activeInfo;
  }

  const uniqueUuidIds = Array.from(
    new Set(manufacturerIds.map((id) => String(id ?? '').trim()).filter(isUuid))
  );

  const missingIds: string[] = [];
  for (const id of uniqueUuidIds) {
    if (result[id]?.companyName) continue;
    const cached = manufacturerDirectoryCache.get(id);
    if (cached && now - cached.cachedAt < MANUFACTURER_CACHE_TTL_MS) {
      result[id] = cached.info;
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length === 0 || !supabase) {
    return result;
  }

  try {
    const { data: sessionRes } = await supabase.auth.getSession();
    const token = sessionRes?.session?.access_token;
    const sessionUserId = sessionRes?.session?.user?.id;

    // Anonymous / unauthenticated callers cannot read RLS-protected profiles directly
    if (!token) {
      return result;
    }

    try {
      const edgeRes = await invokeSupabaseEdgeFunction<{
        ok: boolean;
        manufacturers?: Record<string, { companyName?: string; fullName?: string }>;
      }>('new-business-chat', {
        action: 'resolve_manufacturers',
        manufacturerIds: missingIds,
      });

      if (edgeRes.ok && edgeRes.data?.manufacturers) {
        const map = edgeRes.data.manufacturers;
        for (const id of missingIds) {
          const entry = map[id];
          const info: ResolvedManufacturerInfo = {
            companyName: String(entry?.companyName ?? '').trim(),
            fullName: String(entry?.fullName ?? '').trim(),
          };
          result[id] = info;
          manufacturerDirectoryCache.set(id, { info, cachedAt: now });
        }
        return result;
      }
    } catch {
      // Fallback to self-only direct Supabase profile lookup below
    }

    const stillMissing = missingIds.filter(
      (id) => !result[id]?.companyName && !result[id]?.fullName
    );
    if (sessionUserId && stillMissing.includes(sessionUserId)) {
      const [mpRes, cpRes] = await Promise.all([
        supabase
          .from('manufacturer_profiles')
          .select('id, company_name')
          .eq('id', sessionUserId)
          .maybeSingle(),
        supabase
          .from('customer_profiles')
          .select('id, full_name')
          .eq('id', sessionUserId)
          .maybeSingle(),
      ]);

      const info: ResolvedManufacturerInfo = {
        companyName: String(mpRes.data?.company_name ?? '').trim(),
        fullName: String(cpRes.data?.full_name ?? '').trim(),
      };
      result[sessionUserId] = info;
      manufacturerDirectoryCache.set(sessionUserId, { info, cachedAt: now });
    }
  } catch {
    // Preserve existing local fallbacks if network lookup fails
  }

  return result;
}

function isMissingTableError(error: any): boolean {
  const code = String(error?.code ?? '');
  const msg = String(error?.message ?? '').toLowerCase();
  const status = Number(error?.status ?? 0);
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    status === 404 ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

class NewOpenRequestService {
  private openRequestsTableMissingUntil = 0;
  private responsesTableMissingUntil = 0;

  private getLocalRequests(): OpenRequestRecord[] {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_REQUESTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}

    const defaults: OpenRequestRecord[] = [
      {
        id: 'req-demo-1',
        manufacturerUserId: 'demo-manufacturer',
        manufacturerName: 'Sri Lakshmi Foods',
        ingredientName: 'Raw Green Mango (Totapuri / Avakaya grade)',
        ingredientCategory: 'Vegetables & Raw Fruits',
        requiredQuantity: 1500,
        unit: 'kg',
        qualityGrade: 'A-Grade Fresh, Firm',
        specifications: 'Unripe, handpicked, minimum moisture',
        preferredSupplierType: 'FPO Farmer Producer Org',
        deliveryLocation: 'Jeedimetla Plant, Hyderabad',
        requiredDeliveryDate: '2026-04-15',
        maximumExpectedPrice: 42,
        additionalInstructions: 'Must be delivered in breathable jute sacks.',
        status: 'open',
        publishedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      {
        id: 'req-demo-2',
        manufacturerUserId: 'demo-manufacturer',
        manufacturerName: 'Sri Lakshmi Foods',
        ingredientName: 'Cold-Pressed Groundnut Oil',
        ingredientCategory: 'Oils & Mediums',
        requiredQuantity: 800,
        unit: 'litres',
        qualityGrade: 'Traditional Wood-Pressed (Ghhani)',
        specifications: 'Pure unrefined groundnut oil, zero chemical additives',
        preferredSupplierType: 'Certified Oil Mill',
        deliveryLocation: 'Jeedimetla Plant, Hyderabad',
        requiredDeliveryDate: '2026-03-30',
        maximumExpectedPrice: 180,
        additionalInstructions: 'Food grade tin containers required.',
        status: 'open',
        publishedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      {
        id: 'req-demo-3',
        manufacturerUserId: 'demo-manufacturer',
        manufacturerName: 'Sri Lakshmi Foods',
        ingredientName: 'Byadgi Red Chillies (Stemless)',
        ingredientCategory: 'Spices & Condiments',
        requiredQuantity: 400,
        unit: 'kg',
        qualityGrade: 'Export Grade Premium Deep Red',
        specifications: 'Low pungency, bright natural red color, sun dried',
        preferredSupplierType: 'Spices Farmer Group',
        deliveryLocation: 'Jeedimetla Plant, Hyderabad',
        requiredDeliveryDate: '2026-04-01',
        maximumExpectedPrice: 240,
        additionalInstructions: 'Moisture content below 10%.',
        status: 'open',
        publishedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
    ];

    try {
      localStorage.setItem(LOCAL_STORAGE_REQUESTS_KEY, JSON.stringify(defaults));
    } catch {}

    return defaults;
  }

  private saveLocalRequest(record: OpenRequestRecord) {
    try {
      const existing = this.getLocalRequests().filter((r) => r.id !== record.id);
      const updated = [record, ...existing];
      localStorage.setItem(LOCAL_STORAGE_REQUESTS_KEY, JSON.stringify(updated));
    } catch {}
  }

  private getLocalResponses(): any[] {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_RESPONSES_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  }

  private saveLocalResponse(resp: any) {
    try {
      const existing = this.getLocalResponses();
      const updated = [resp, ...existing];
      localStorage.setItem(LOCAL_STORAGE_RESPONSES_KEY, JSON.stringify(updated));
    } catch {}
  }

  async createRequest(
    userId: string,
    input: OpenRequestInput,
    publish: boolean = true,
    manufacturerName?: string
  ): Promise<{ ok: boolean; id?: string; error?: string }> {
    const fallbackId = 'req-' + Math.random().toString(36).substring(2, 9);
    const record: OpenRequestRecord = {
      id: fallbackId,
      manufacturerUserId: userId || 'demo-manufacturer',
      manufacturerName: manufacturerName?.trim() || undefined,
      ingredientName: input.ingredientName.trim(),
      ingredientCategory: input.ingredientCategory,
      requiredQuantity: Number(input.requiredQuantity),
      unit: input.unit,
      qualityGrade: input.qualityGrade?.trim() || undefined,
      specifications: input.specifications?.trim() || undefined,
      preferredSupplierType: input.preferredSupplierType || 'Any Supplier',
      deliveryLocation: input.deliveryLocation.trim(),
      requiredDeliveryDate: input.requiredDeliveryDate,
      maximumExpectedPrice: input.maximumExpectedPrice ? Number(input.maximumExpectedPrice) : undefined,
      additionalInstructions: input.additionalInstructions?.trim() || undefined,
      status: publish ? 'open' : 'draft',
      publishedAt: publish ? new Date().toISOString() : undefined,
      createdAt: new Date().toISOString(),
    };

    try {
      if (
        supabase &&
        isUuid(record.manufacturerUserId) &&
        Date.now() >= this.openRequestsTableMissingUntil
      ) {
        const { data, error } = await supabase
          .from('manufacturer_open_requests')
          .insert({
            manufacturer_user_id: record.manufacturerUserId,
            ingredient_name: record.ingredientName,
            ingredient_category: record.ingredientCategory,
            required_quantity: record.requiredQuantity,
            unit: record.unit,
            quality_grade: record.qualityGrade || null,
            specifications: record.specifications || null,
            preferred_supplier_type: record.preferredSupplierType,
            delivery_location: record.deliveryLocation,
            required_delivery_date: record.requiredDeliveryDate,
            maximum_expected_price: record.maximumExpectedPrice || null,
            additional_instructions: record.additionalInstructions || null,
            status: record.status,
            published_at: record.publishedAt || null,
          })
          .select('id')
          .maybeSingle();

        if (error) {
          if (isMissingTableError(error)) {
            this.openRequestsTableMissingUntil = Date.now() + 5 * 60_000;
          } else {
            return { ok: false, error: error.message || 'Unable to publish open request to Supabase.' };
          }
        } else if (data?.id) {
          record.id = String(data.id);
        }
      }
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to publish open request.' };
    }

    this.saveLocalRequest(record);

    return { ok: true, id: record.id };
  }

  private mapRemoteRow(row: any): OpenRequestRecord {
    return {
      id: String(row.id),
      manufacturerUserId: String(row.manufacturer_user_id),
      ingredientName: row.ingredient_name,
      ingredientCategory: row.ingredient_category,
      requiredQuantity: Number(row.required_quantity),
      unit: row.unit,
      qualityGrade: row.quality_grade,
      specifications: row.specifications,
      preferredSupplierType: row.preferred_supplier_type,
      deliveryLocation: row.delivery_location,
      requiredDeliveryDate: row.required_delivery_date,
      maximumExpectedPrice: row.maximum_expected_price ? Number(row.maximum_expected_price) : undefined,
      additionalInstructions: row.additional_instructions,
      status: row.status,
      publishedAt: row.published_at,
      createdAt: row.created_at,
    };
  }

  async getMyRequests(
    _userId: string,
    activeContext?: ActiveManufacturerContext
  ): Promise<OpenRequestRecord[]> {
    let remote: OpenRequestRecord[] = [];
    let handledViaServer = false;
    let queriedLiveDb = false;

    if (Date.now() >= this.openRequestsTableMissingUntil) {
      try {
        const edgeRes = await invokeSupabaseEdgeFunction<{
          ok: boolean;
          tableAvailable?: boolean;
          responsesTableAvailable?: boolean;
          requests?: any[];
        }>('new-business-chat', { action: 'open_requests' });
        if (edgeRes.ok && edgeRes.data) {
          handledViaServer = true;
          queriedLiveDb = true;
          if (!edgeRes.data.tableAvailable) {
            this.openRequestsTableMissingUntil = Date.now() + 5 * 60_000;
          }
          if (!edgeRes.data.responsesTableAvailable) {
            this.responsesTableMissingUntil = Date.now() + 5 * 60_000;
          }
          if (edgeRes.data.tableAvailable && Array.isArray(edgeRes.data.requests)) {
            remote = edgeRes.data.requests.map((row: any) => this.mapRemoteRow(row));
          }
        }
      } catch {
        // Fallback to direct Supabase query
      }
    }

    if (!handledViaServer && supabase && Date.now() >= this.openRequestsTableMissingUntil) {
      try {
        const { data, error } = await supabase
          .from('manufacturer_open_requests')
          .select('*')
          .order('created_at', { ascending: false });
        if (error && isMissingTableError(error)) {
          this.openRequestsTableMissingUntil = Date.now() + 5 * 60_000;
        } else if (!error && data) {
          queriedLiveDb = true;
          remote = data.map((row: any) => this.mapRemoteRow(row));
        }
      } catch {}
    }

    // Only include local demo fallback rows when Supabase is unconfigured or table is not yet provisioned
    const local = queriedLiveDb
      ? []
      : this.getLocalRequests().filter((r) => !String(r.id).startsWith('req-demo-') || !supabase);
    const map = new Map<string, OpenRequestRecord>();
    for (const r of [...remote, ...local]) {
      if (r.id && !map.has(r.id)) {
        map.set(r.id, r);
      } else if (r.id && map.has(r.id) && r.manufacturerName && !map.get(r.id)?.manufacturerName) {
        map.set(r.id, { ...map.get(r.id)!, manufacturerName: r.manufacturerName });
      }
    }

    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    const directory = await resolveManufacturerDirectory(
      merged.map((r) => r.manufacturerUserId),
      activeContext
    );

    return merged.map((r) => ({
      ...r,
      manufacturerName: resolveManufacturerDisplayName({
        manufacturerUserId: r.manufacturerUserId,
        profileCompanyName: directory[r.manufacturerUserId]?.companyName,
        profileFullName: directory[r.manufacturerUserId]?.fullName,
        activeProfileUserId: activeContext?.userId,
        activeProfileCompanyName: activeContext?.companyName,
        requestManufacturerName: r.manufacturerName,
      }),
    }));
  }

  async getAllPublishedRequests(
    activeContext?: ActiveManufacturerContext
  ): Promise<OpenRequestRecord[]> {
    const list = await this.getMyRequests('all', activeContext);
    return list.filter((r) => r.status === 'open');
  }

  async updateRequestStatus(requestId: string, status: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const local = this.getLocalRequests();
      const updated = local.map((r) => (r.id === requestId ? { ...r, status: status as any } : r));
      localStorage.setItem(LOCAL_STORAGE_REQUESTS_KEY, JSON.stringify(updated));

      if (
        supabase &&
        isUuid(requestId) &&
        Date.now() >= this.openRequestsTableMissingUntil
      ) {
        const { error } = await supabase
          .from('manufacturer_open_requests')
          .update({ status, updated_at: new Date().toISOString() })
          .eq('id', requestId);
        if (error) {
          if (isMissingTableError(error)) {
            this.openRequestsTableMissingUntil = Date.now() + 5 * 60_000;
          } else {
            return { ok: false, error: error.message || 'Unable to update request status.' };
          }
        }
      }
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to update request status.' };
    }
    return { ok: true };
  }

  async submitResponse(requestId: string, supplierUserId: string, message: string, qty?: number, price?: number): Promise<{ ok: boolean; error?: string }> {
    const resp = {
      id: 'resp-' + Math.random().toString(36).substring(2, 9),
      request_id: requestId,
      supplier_user_id: supplierUserId || 'supplier-demo',
      supplier_message: message.trim(),
      offered_quantity: qty ? Number(qty) : null,
      offered_price: price ? Number(price) : null,
      status: 'submitted',
      created_at: new Date().toISOString(),
    };

    try {
      if (
        supabase &&
        isUuid(requestId) &&
        isUuid(resp.supplier_user_id) &&
        Date.now() >= this.responsesTableMissingUntil
      ) {
        const { error } = await supabase
          .from('manufacturer_open_request_responses')
          .insert({
            request_id: resp.request_id,
            supplier_user_id: resp.supplier_user_id,
            supplier_message: resp.supplier_message,
            offered_quantity: resp.offered_quantity,
            offered_price: resp.offered_price,
            status: resp.status,
          });
        if (error) {
          if (isMissingTableError(error)) {
            this.responsesTableMissingUntil = Date.now() + 5 * 60_000;
          } else {
            return { ok: false, error: error.message || 'Unable to submit supplier response.' };
          }
        }
      }
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to submit supplier response.' };
    }

    this.saveLocalResponse(resp);
    return { ok: true };
  }

  async getResponsesForRequest(requestId: string): Promise<any[]> {
    let remote: any[] = [];
    if (
      supabase &&
      isUuid(requestId) &&
      Date.now() >= this.responsesTableMissingUntil
    ) {
      try {
        const { data, error } = await supabase
          .from('manufacturer_open_request_responses')
          .select('*')
          .eq('request_id', requestId);
        if (error && isMissingTableError(error)) {
          this.responsesTableMissingUntil = Date.now() + 5 * 60_000;
        } else if (!error && data) {
          remote = data;
        }
      } catch {}
    }

    const local = this.getLocalResponses().filter((r) => r.request_id === requestId);
    const map = new Map<string, any>();
    for (const r of [...remote, ...local]) {
      if (r.id && !map.has(r.id)) {
        map.set(r.id, r);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }
}

export const newOpenRequestService = new NewOpenRequestService();
