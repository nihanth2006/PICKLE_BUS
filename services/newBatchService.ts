import { supabase } from '@/lib/supabase';

export interface NewBatchRecord {
  batchId: string;
  productId: string;
  pickleName: string;
  recipeId: string;
  recipeVersion: string;
  ingredientSnapshot: any[];
  verifiedBy: string;
  targetKg?: number;
  packageGrams?: number;
  finishedJars?: number;
  manufacturingLocation?: string;
  totalProductionCost?: number;
  costPerJar?: number;
  selectedMarginPct?: number;
  recommendedSellingPricePerJar?: number;
  approvalNotes?: string;
  expenses?: Array<{ id: string; name: string; amount: number }>;
}

const LOCAL_STORAGE_KEY = 'picklepro_new_verified_batches_v1';

class NewBatchService {
  private getLocalBatches(): any[] {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {}
    return [];
  }

  private saveLocalBatch(record: any) {
    try {
      const existing = this.getLocalBatches().filter(
        (b) => (b.batch_id || b.id) !== record.batch_id
      );
      const updated = [record, ...existing];
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch {}
  }

  async saveBatchSnapshot(
    record: NewBatchRecord
  ): Promise<{ ok: boolean; persistedToSupabase?: boolean; error?: string }> {
    const nowIso = new Date().toISOString();
    const localPayload = {
      id: `batch-${record.batchId}`,
      batch_id: record.batchId,
      product_id: record.productId,
      pickle_name: record.pickleName,
      recipe_id: record.recipeId,
      recipe_version: record.recipeVersion,
      ingredient_snapshot: record.ingredientSnapshot,
      verified_by: record.verifiedBy,
      verified_date: nowIso,
      status: 'VERIFIED_AND_STARTED',
      created_at: nowIso,
      target_kg: record.targetKg,
      package_grams: record.packageGrams,
      finished_jars: record.finishedJars,
      manufacturing_location: record.manufacturingLocation,
      total_production_cost: record.totalProductionCost,
      cost_per_jar: record.costPerJar,
      selected_margin_pct: record.selectedMarginPct,
      recommended_selling_price_per_jar: record.recommendedSellingPricePerJar,
      approval_notes: record.approvalNotes,
      expenses: record.expenses ?? [],
    };

    // Embed recipe/yield/costing metadata on the first snapshot element so it persists in Supabase JSONB
    // without altering ingredient array length in existing list screens.
    const batchMeta = {
      targetKg: record.targetKg,
      packageGrams: record.packageGrams,
      finishedJars: record.finishedJars,
      manufacturingLocation: record.manufacturingLocation,
      totalProductionCost: record.totalProductionCost,
      costPerJar: record.costPerJar,
      selectedMarginPct: record.selectedMarginPct,
      recommendedSellingPricePerJar: record.recommendedSellingPricePerJar,
      approvalNotes: record.approvalNotes,
      expenses: record.expenses ?? [],
    };
    const snapshotForDb =
      Array.isArray(record.ingredientSnapshot) && record.ingredientSnapshot.length > 0
        ? record.ingredientSnapshot.map((item, idx) =>
            idx === 0 ? { ...item, _batchMeta: batchMeta } : item
          )
        : [{ id: 'meta-0', name: record.pickleName, quantity: record.targetKg ?? 1, unit: 'kg', _batchMeta: batchMeta }];

    // Keep idempotent local cache keyed by batch_id
    this.saveLocalBatch(localPayload);

    let persistedToSupabase = false;
    try {
      if (supabase) {
        const dbRow = {
          batch_id: record.batchId,
          product_id: record.productId,
          pickle_name: record.pickleName,
          recipe_id: record.recipeId,
          recipe_version: record.recipeVersion,
          ingredient_snapshot: snapshotForDb,
          verified_by: record.verifiedBy,
          verified_date: nowIso,
          status: 'VERIFIED_AND_STARTED',
        };
        const { error: upsertErr } = await supabase
          .from('new_production_batches')
          .upsert(dbRow, { onConflict: 'batch_id' });

        if (!upsertErr) {
          persistedToSupabase = true;
        } else {
          // Fallback to insert if unique constraint isn't present in older migration
          const { error: insertErr } = await supabase
            .from('new_production_batches')
            .insert(dbRow);
          if (!insertErr) {
            persistedToSupabase = true;
          } else {
            console.warn('Supabase new_production_batches write warning:', insertErr.message);
          }
        }
      }
    } catch (err: any) {
      console.warn('Supabase sync warning:', err?.message);
    }

    return { ok: true, persistedToSupabase };
  }

  private hydrateDbRowWithMeta(row: any): any {
    const snap = Array.isArray(row?.ingredient_snapshot) ? row.ingredient_snapshot : [];
    const meta = snap[0]?._batchMeta;
    return {
      ...row,
      ...(meta
        ? {
            target_kg: row.target_kg ?? meta.targetKg,
            package_grams: row.package_grams ?? meta.packageGrams,
            finished_jars: row.finished_jars ?? meta.finishedJars,
            manufacturing_location: row.manufacturing_location ?? meta.manufacturingLocation,
            total_production_cost: row.total_production_cost ?? meta.totalProductionCost,
            cost_per_jar: row.cost_per_jar ?? meta.costPerJar,
            selected_margin_pct: row.selected_margin_pct ?? meta.selectedMarginPct,
            recommended_selling_price_per_jar:
              row.recommended_selling_price_per_jar ?? meta.recommendedSellingPricePerJar,
            approval_notes: row.approval_notes ?? meta.approvalNotes,
            expenses: row.expenses ?? meta.expenses,
          }
        : {}),
      persistedToSupabase: true,
    };
  }

  async fetchAllBatches(): Promise<any[]> {
    let supabaseBatches: any[] = [];
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('new_production_batches')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && data) {
          supabaseBatches = data.map((row) => this.hydrateDbRowWithMeta(row));
        }
      } catch {}
    }

    const localBatches = this.getLocalBatches();
    const localByBatchId = new Map<string, any>();
    for (const lb of localBatches) {
      const k = lb.batch_id || lb.id;
      if (k) localByBatchId.set(k, lb);
    }

    const map = new Map<string, any>();
    for (const b of supabaseBatches) {
      const key = b.batch_id || b.id;
      if (!key) continue;
      const localExtra = localByBatchId.get(key) || {};
      map.set(key, {
        ...localExtra,
        ...b,
        persistedToSupabase: true,
      });
    }
    for (const lb of localBatches) {
      const key = lb.batch_id || lb.id;
      if (key && !map.has(key)) {
        map.set(key, lb);
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.created_at || b.verified_date || 0).getTime() -
        new Date(a.created_at || a.verified_date || 0).getTime()
    );
  }

  async fetchBatchById(batchId: string): Promise<any | null> {
    const cleanId = batchId.trim();
    if (!cleanId) return null;

    const localMatch =
      this.getLocalBatches().find((b) => b.batch_id === cleanId || b.id === cleanId) || null;

    if (supabase) {
      try {
        const { data: newRow, error } = await supabase
          .from('new_production_batches')
          .select('*')
          .eq('batch_id', cleanId)
          .maybeSingle();

        if (!error && newRow) {
          return {
            ...(localMatch || {}),
            ...this.hydrateDbRowWithMeta(newRow),
          };
        }
      } catch {}
    }

    return localMatch;
  }
}

export const newBatchService = new NewBatchService();
