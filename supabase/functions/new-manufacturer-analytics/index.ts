import {
  handleCors,
  isIgnorableSchemaError,
  jsonResponse,
  parseJsonBody,
  requireApprovedManufacturerOrAdmin,
} from "../_shared/newSupabaseAuth.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireApprovedManufacturerOrAdmin(req);
  if (!auth.ok) return auth.response;

  const { supabaseAdmin, user } = auth;
  const callerId = user.id;
  const body = await parseJsonBody<Record<string, any>>(req);
  const preset = String(body.range ?? body.preset ?? "all").trim().toLowerCase();
  const customFrom = typeof body.from === "string" ? body.from.trim() : null;
  const customTo = typeof body.to === "string" ? body.to.trim() : null;

  const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (preset === "custom") {
    if ((customFrom && !isoDateRe.test(customFrom)) || (customTo && !isoDateRe.test(customTo))) {
      return jsonResponse({ ok: false, error: "Custom dates must use YYYY-MM-DD format." }, 400);
    }
    if (customFrom && customTo && customFrom > customTo) {
      return jsonResponse({ ok: false, error: "Start date cannot be after end date." }, 400);
    }
  }

  try {
    const queryByOwnerOrManufacturer = async (table: string, orderCol: string) => {
      const first = await supabaseAdmin
        .from(table)
        .select("*")
        .or(`owner_id.eq.${callerId},manufacturer_id.eq.${callerId}`)
        .order(orderCol, { ascending: false });
      if (!first.error) return first;
      if (isIgnorableSchemaError(first.error)) {
        const second = await supabaseAdmin
          .from(table)
          .select("*")
          .eq("owner_id", callerId)
          .order(orderCol, { ascending: false });
        if (!second.error) return second;
        if (isIgnorableSchemaError(second.error)) {
          return await supabaseAdmin
            .from(table)
            .select("*")
            .eq("manufacturer_id", callerId)
            .order(orderCol, { ascending: false });
        }
        return second;
      }
      return first;
    };

    const [
      reqRes,
      poRes,
      receiptsRes,
      invLotsRes,
      ledgerRes,
      batchesRes,
      presRes,
      qcRes,
      finLotsRes,
      productsRes,
      recipesRes,
    ] = await Promise.all([
      supabaseAdmin
        .from("new_manufacturer_requirements")
        .select("*")
        .eq("manufacturer_user_id", callerId)
        .order("created_at", { ascending: false }),
      queryByOwnerOrManufacturer("purchase_orders", "created_at"),
      queryByOwnerOrManufacturer("new_material_receipts", "created_at"),
      supabaseAdmin
        .from("manufacturer_inventory_lots")
        .select("*")
        .eq("owner_id", callerId)
        .order("created_at", { ascending: false }),
      queryByOwnerOrManufacturer("new_raw_material_ledger", "created_at"),
      queryByOwnerOrManufacturer("production_batches", "created_at"),
      supabaseAdmin
        .from("new_preservation_records")
        .select("*")
        .eq("manufacturer_id", callerId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("batch_quality_checks")
        .select("*")
        .eq("owner_id", callerId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("finished_inventory_lots")
        .select("*")
        .eq("owner_id", callerId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("customer_products")
        .select("id, name, category, weight_label, price, is_available, manual_out_of_stock, out_of_stock_reason")
        .order("name", { ascending: true }),
      supabaseAdmin
        .from("pickle_recipes")
        .select("id, product_id, product_name, recipe_name, version, default_curing_days"),
    ]);

    const requirementsRaw = reqRes.error ? [] : reqRes.data ?? [];
    const poRaw = poRes.error ? [] : poRes.data ?? [];

    // Resolve authoritative supplier display names
    const supplierIds = Array.from(
      new Set(
        [
          ...requirementsRaw.map((r: any) => String(r.supplier_user_id ?? "")),
          ...poRaw.map((p: any) => String(p.supplier_user_id ?? p.fpo_id ?? "")),
        ].filter(Boolean)
      )
    );
    const nameMap = new Map<string, string>();
    if (supplierIds.length > 0) {
      const [{ data: sp }, { data: cp }] = await Promise.all([
        supabaseAdmin
          .from("supplier_profiles")
          .select("id, user_id, business_name, organization_name")
          .or(`id.in.(${supplierIds.join(",")}),user_id.in.(${supplierIds.join(",")})`),
        supabaseAdmin
          .from("customer_profiles")
          .select("id, full_name")
          .in("id", supplierIds),
      ]);
      for (const s of sp ?? []) {
        const label = String(s.business_name || s.organization_name || "").trim();
        if (label) {
          if (s.id) nameMap.set(String(s.id), label);
          if (s.user_id) nameMap.set(String(s.user_id), label);
        }
      }
      for (const c of cp ?? []) {
        if (c.id && c.full_name && !nameMap.has(String(c.id))) {
          nameMap.set(String(c.id), String(c.full_name));
        }
      }
    }

    const requirements = requirementsRaw.map((r: any) => ({
      ...r,
      supplier_name:
        nameMap.get(String(r.supplier_user_id ?? "")) ||
        r.supplier_name ||
        r.godown_name ||
        "Selected Supplier",
    }));

    const purchaseOrders = poRaw.map((p: any) => ({
      ...p,
      fpo_name:
        p.fpo_name ||
        nameMap.get(String(p.supplier_user_id ?? p.fpo_id ?? "")) ||
        "Verified Supplier",
    }));

    return jsonResponse({
      ok: true,
      snapshot: {
        requirements,
        purchaseOrders,
        materialReceipts: receiptsRes.error ? [] : receiptsRes.data ?? [],
        inventoryLots: invLotsRes.error ? [] : invLotsRes.data ?? [],
        rawLedger: ledgerRes.error ? [] : ledgerRes.data ?? [],
        productionBatches: batchesRes.error ? [] : batchesRes.data ?? [],
        preservationRecords: presRes.error ? [] : presRes.data ?? [],
        qualityChecks: qcRes.error ? [] : qcRes.data ?? [],
        finishedLots: finLotsRes.error ? [] : finLotsRes.data ?? [],
        customerProducts: productsRes.error ? [] : productsRes.data ?? [],
        recipes: (recipesRes.error ? [] : recipesRes.data ?? []).map((rec: any) => ({
          id: rec.id ? String(rec.id) : undefined,
          productId: rec.product_id ? String(rec.product_id) : undefined,
          productName: rec.product_name ? String(rec.product_name) : undefined,
          recipeName: rec.recipe_name ? String(rec.recipe_name) : undefined,
          version: rec.version ? String(rec.version) : undefined,
          defaultCuringDays: Number(rec.default_curing_days ?? 0) || undefined,
        })),
      },
    });
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Unable to load Manufacturer analytics snapshot." },
      500
    );
  }
});
