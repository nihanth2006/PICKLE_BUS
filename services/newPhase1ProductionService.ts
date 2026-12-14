import { supabase } from '@/lib/supabase';
import { ProductionBatch, PickleRecipe, ManufacturerInventoryLot } from '@/types';
import { NewRecipeService } from './newRecipeService';

export interface CreateProductionBatchInput {
  productId: string;
  productName: string;
  recipeId: string;
  recipeVersion: string;
  targetKg: number;
  operator: string;
  productionLocation?: string;
  productionNotes?: string;
}

export const newPhase1ProductionService = {
  async getApprovedRecipes(): Promise<PickleRecipe[]> {
    try {
      if (supabase) {
        const { data: recs, error: recErr } = await supabase
          .from('pickle_recipes')
          .select('*')
          .eq('approval_status', 'Approved');
        if (!recErr && recs && recs.length > 0) {
          const { data: ings } = await supabase.from('recipe_ingredients').select('*');
          const { data: stgs } = await supabase.from('recipe_stages').select('*');

          const ingredientList = Array.isArray(ings) ? ings : [];
          const stageList = Array.isArray(stgs) ? stgs : [];

          return recs.map((r: any) => ({
            id: String(r.id),
            productId: r.product_id,
            productName: r.product_name,
            recipeName: r.recipe_name,
            version: r.version,
            approvalStatus: r.approval_status,
            baseYieldKg: Number(r.base_yield_kg ?? 50),
            curingRequired: Boolean(r.curing_required),
            curingMethod: r.curing_method ?? 'Traditional Sun & Ceramic Barni Curing',
            defaultCuringDays: Number(r.default_curing_days ?? 15),
            shelfLifeMonths: Number(r.shelf_life_months ?? 12),
            shelfLifeLabel: r.shelf_life_label ?? '12 months',
            qualityChecks: Array.isArray(r.quality_checks) ? r.quality_checks : [],
            defaultPackaging: r.default_packaging ?? {
              packagingType: 'Glass Jar',
              jarMaterial: 'Amber Glass',
              jarSize: '500 g',
              labelVersion: 'v1.0',
              storageInstructions: 'Cool dry place',
            },
            ingredients: ingredientList
              .filter((i: any) => i.recipe_id === r.id)
              .map((i: any) => ({
                id: String(i.id),
                ingredientName: i.ingredient_name,
                quantity: Number(i.quantity),
                unit: i.unit,
                isOptional: Boolean(i.is_optional),
                sortOrder: Number(i.sort_order ?? 0),
              })),
            stages: stageList
              .filter((s: any) => s.recipe_id === r.id)
              .map((s: any) => ({
                id: String(s.id),
                stageNumber: Number(s.stage_number),
                title: s.title,
                description: s.description ?? '',
                defaultDurationHours: Number(s.default_duration_hours ?? 2),
                requiresSupervisorVerification: Boolean(s.requires_supervisor_verification),
              })),
            notes: r.notes ?? '',
          }));
        }
      }
    } catch {
      // Fallback to local 56 recipe records
    }

    const recipeService = new NewRecipeService();
    const allRecords = recipeService.getAllRecipes();
    return allRecords.map((rec: any) => {
      const v1 = rec.versions[0];
      return {
        id: rec.recipeId,
        productId: rec.productId,
        productName: rec.pickleName,
        recipeName: v1?.recipeName || `${rec.pickleName} Master Recipe`,
        version: rec.currentVersion || '1.0',
        approvalStatus: 'Approved',
        baseYieldKg: v1?.baseYieldKg || 50,
        curingRequired: true,
        curingMethod: v1?.preservationRequirements?.method || 'Traditional Sun & Oil Seal Curing',
        defaultCuringDays: v1?.preservationRequirements?.durationDays || 14,
        shelfLifeMonths: v1?.preservationRequirements?.shelfLifeMonths || 12,
        shelfLifeLabel: `${v1?.preservationRequirements?.shelfLifeMonths || 12} months`,
        qualityChecks: ['Color consistency check', 'Salt & acidity titration', 'Oil seal verification'],
        defaultPackaging: {
          packagingType: 'Glass Jar',
          jarMaterial: 'Amber Glass',
          jarSize: '500 g',
          labelVersion: 'v1.0',
          storageInstructions: 'Cool dry place',
        },
        ingredients: (v1?.ingredients || []).map((i: any, idx: number) => ({
          id: i.id || `ing-${idx}`,
          ingredientName: i.name,
          quantity: i.quantity,
          unit: i.unit,
          isOptional: !i.mandatory,
          sortOrder: idx + 1,
        })),
        stages: [
          { id: 'stg-1', stageNumber: 1, title: 'Raw Material Preparation', description: 'Sanitize and prepare ingredients.', defaultDurationHours: 4, requiresSupervisorVerification: true },
          { id: 'stg-2', stageNumber: 2, title: 'Mixing & Curing', description: 'Blend spices and oil under hygienic conditions.', defaultDurationHours: 6, requiresSupervisorVerification: true },
        ],
        notes: 'Standard approved pickle master recipe.',
      };
    });
  },

  async getInventoryLots(): Promise<ManufacturerInventoryLot[]> {
    if (!supabase) return [];
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (token) {
        const resp = await fetch('/api/procurement/inventory', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = await resp.json().catch(() => ({}));
        if (resp.ok && payload.ok && Array.isArray(payload.lots)) {
          return payload.lots.map((r: any) => ({
            id: String(r.id),
            materialName: r.material_name,
            supplierName: r.supplier_name,
            lotId: r.lot_id,
            availableQty: Number(r.available_qty ?? 0),
            reservedQty: Number(r.reserved_qty ?? 0),
            unit: r.unit ?? 'kg',
            purchaseDate: r.purchase_date ? String(r.purchase_date).slice(0, 10) : '',
            dispatchDate: r.dispatch_date ? String(r.dispatch_date).slice(0, 10) : undefined,
            receivedDate: r.received_date ? String(r.received_date).slice(0, 10) : '',
            inspectionDate: r.inspection_date ? String(r.inspection_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
            acceptanceDate: r.acceptance_date ? String(r.acceptance_date).slice(0, 10) : undefined,
            expiryDate: r.expiry_date ? String(r.expiry_date).slice(0, 10) : undefined,
            qualityStatus: r.quality_status ?? 'Accepted',
            storageLocation: r.storage_location ?? 'Main Raw Material Store',
          }));
        }
      }

      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return [];
      const { data, error } = await supabase
        .from('manufacturer_inventory_lots')
        .select('*')
        .eq('owner_id', userRes.user.id)
        .eq('quality_status', 'Accepted');
      if (error || !data) return [];
      return data.map((r: any) => ({
        id: String(r.id),
        materialName: r.material_name,
        supplierName: r.supplier_name,
        lotId: r.lot_id,
        availableQty: Number(r.available_qty ?? 0),
        reservedQty: Number(r.reserved_qty ?? 0),
        unit: r.unit ?? 'kg',
        purchaseDate: r.purchase_date ? String(r.purchase_date).slice(0, 10) : '',
        dispatchDate: r.dispatch_date ? String(r.dispatch_date).slice(0, 10) : undefined,
        receivedDate: r.received_date ? String(r.received_date).slice(0, 10) : '',
        inspectionDate: r.inspection_date ? String(r.inspection_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
        acceptanceDate: r.acceptance_date ? String(r.acceptance_date).slice(0, 10) : undefined,
        expiryDate: r.expiry_date ? String(r.expiry_date).slice(0, 10) : undefined,
        qualityStatus: r.quality_status ?? 'Accepted',
        storageLocation: r.storage_location ?? 'Main Raw Material Store',
      }));
    } catch {
      return [];
    }
  },

  async verifyAndCreateBatch(input: CreateProductionBatchInput): Promise<{ ok: boolean; batchId?: string; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData?.session?.access_token;
      if (!token) return { ok: false, error: 'User not signed in' };

      const approvedRecipes = await this.getApprovedRecipes();
      const rec = approvedRecipes.find(
        (r) => r.id === input.recipeId || r.productName.toLowerCase() === input.productName.toLowerCase()
      );

      const ingredients = rec ? rec.ingredients : [];
      if (ingredients.length === 0) {
        return { ok: false, error: 'Recipe has no ingredient requirements defined.' };
      }

      const baseYield = rec?.baseYieldKg || 50;
      const scaleFactor = input.targetKg / baseYield;

      const allocations = ingredients.map((ing) => ({
        materialName: ing.ingredientName,
        requiredQty: Number((Number(ing.quantity) * scaleFactor).toFixed(3)),
        unit: ing.unit || 'kg',
      }));

      const resp = await fetch('/api/procurement/production/batches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          productId: input.productId,
          productName: input.productName,
          recipeId: input.recipeId,
          recipeVersion: input.recipeVersion,
          targetKg: input.targetKg,
          operator: input.operator,
          allocations,
        }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.ok) {
        return { ok: false, error: payload.error || `Failed to create batch (${resp.status}).` };
      }
      return { ok: true, batchId: payload.batch?.id };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to verify and create production batch.' };
    }
  },

  async completeProductionBatch(
    batchId: string,
    actualOutputKg: number,
    wastageKg: number,
    completionNotes: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase not configured' };
    try {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) return { ok: false, error: 'User not signed in' };

      const { data: batchRow, error: bErr } = await supabase
        .from('production_batches')
        .select('*')
        .eq('id', batchId)
        .eq('owner_id', userRes.user.id)
        .maybeSingle();

      if (bErr || !batchRow) return { ok: false, error: 'Production batch not found for your account.' };

      const finalOutput = actualOutputKg > 0 ? actualOutputKg : Number(batchRow.target_kg ?? 0);

      const { error: updErr } = await supabase
        .from('production_batches')
        .update({
          actual_kg: finalOutput,
          status: 'Production Completed',
          production_notes: `${batchRow.production_notes || ''}\nCompletion Note: ${completionNotes} (Wastage: ${wastageKg} kg)`.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', batchId)
        .eq('owner_id', userRes.user.id);

      if (updErr) return { ok: false, error: updErr.message };

      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to complete production batch.' };
    }
  },
};
