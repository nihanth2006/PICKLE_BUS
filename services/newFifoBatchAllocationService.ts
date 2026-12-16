import { supabase } from '@/lib/supabase';
import type {
  BatchAllocationRecord,
  PreservationBatchRecord,
  PreservationDashboardSummary,
  PreservationDurationMetrics,
  PreservationFifoStatus,
} from './newFifoBatchAllocationRules';

export interface EnrichedPreservationBatch extends PreservationBatchRecord {
  duration: PreservationDurationMetrics;
  fifoQueueRank: number | null;
  allocations: BatchAllocationRecord[];
}

export interface PreservationDashboardResponse {
  ok: true;
  batches: EnrichedPreservationBatch[];
  pendingProductionBatches: any[];
  allocations: BatchAllocationRecord[];
  summary: PreservationDashboardSummary;
  catalogProducts: Array<{ id: string; name: string }>;
}

function resolveApiUrl(path: string): string {
  const configured = (process.env.EXPO_PUBLIC_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (configured) return `${configured}${path}`;
  return path;
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) return null;
  return data.session.access_token;
}

async function authenticatedFetch<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown } = {}
): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Please sign in as an approved Manufacturer to manage preservation batches.');
  }

  const res = await fetch(resolveApiUrl(path), {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.ok) {
    throw new Error(payload?.error || `Request failed (${res.status}).`);
  }
  return payload as T;
}

export async function fetchPreservationDashboardApi(): Promise<PreservationDashboardResponse> {
  return authenticatedFetch<PreservationDashboardResponse>('/api/manufacturer/preservation/batches');
}

export async function createPreservationBatchApi(payload: {
  productionBatchId?: string | null;
  productId?: string;
  productName: string;
  recipeVersion?: string;
  quantityKg: number;
  preservationStartDate?: string;
  durationDays: number;
  storageLocation: string;
  processDetails: string;
  remarks?: string;
}): Promise<{ ok: true; batch: EnrichedPreservationBatch }> {
  return authenticatedFetch('/api/manufacturer/preservation/batches', {
    method: 'POST',
    body: payload,
  });
}

export async function updatePreservationBatchStatusApi(
  recordId: string,
  payload: {
    fifoStatus: PreservationFifoStatus;
    approvedQuantityKg?: number;
    reason?: string;
  }
): Promise<{ ok: true; batch: EnrichedPreservationBatch }> {
  return authenticatedFetch(
    `/api/manufacturer/preservation/batches/${encodeURIComponent(recordId)}/status`,
    {
      method: 'PATCH',
      body: payload,
    }
  );
}

export async function fetchBatchAllocationHistoryApi(filters?: {
  orderId?: string;
  batchCode?: string;
}): Promise<BatchAllocationRecord[]> {
  const params = new URLSearchParams();
  if (filters?.orderId) params.set('orderId', filters.orderId);
  if (filters?.batchCode) params.set('batchCode', filters.batchCode);
  const qs = params.toString();
  const res = await authenticatedFetch<{ ok: true; allocations: BatchAllocationRecord[] }>(
    `/api/manufacturer/preservation/allocations${qs ? `?${qs}` : ''}`
  );
  return Array.isArray(res.allocations) ? res.allocations : [];
}
