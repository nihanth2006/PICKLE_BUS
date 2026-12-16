import {
  authenticateRequestUser,
  handleCors,
  isIgnorableSchemaError,
  jsonResponse,
  parseJsonBody,
  resolveActorContext,
  UUID_REGEX,
} from "../_shared/newSupabaseAuth.ts";

function sanitizeImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw.slice(0, 12)) {
    const url =
      typeof item === "string"
        ? item.trim()
        : typeof item?.url === "string"
        ? item.url.trim()
        : "";
    if (url && (/^https?:\/\//i.test(url) || url.startsWith("/") || /^data:image\//i.test(url))) {
      out.push(url);
    }
  }
  return out;
}

async function isAuthorizedSupplierOrAdmin(supabaseAdmin: any, user: any): Promise<boolean> {
  const actor = await resolveActorContext(supabaseAdmin, user);
  if (actor.isSuperAdmin) return true;
  if (actor.roles.includes("supplier") || actor.roles.includes("fpo")) return true;
  const { data: sp } = await supabaseAdmin
    .from("supplier_profiles")
    .select("id")
    .eq("id", user.id)
    .limit(1)
    .maybeSingle();
  return Boolean(sp);
}

async function isAuthorizedManufacturerOrAdmin(supabaseAdmin: any, user: any): Promise<boolean> {
  const actor = await resolveActorContext(supabaseAdmin, user);
  return actor.isSuperAdmin || actor.manufacturerApproved || actor.roles.includes("manufacturer");
}

function deriveStockStatus(availableKg: number, reservedKg: number): "Available" | "Reserved" | "Sold Out" {
  if (availableKg > 0) return "Available";
  if (reservedKg > 0) return "Reserved";
  return "Sold Out";
}

function mapGodownRow(row: any, stats?: { count: number; available: number; reserved: number }) {
  return {
    id: String(row.id),
    supplierUserId: String(row.supplier_user_id),
    godownName: String(row.godown_name ?? ""),
    address: String(row.address ?? row.address_line ?? ""),
    city: String(row.city ?? ""),
    state: String(row.state ?? ""),
    postalCode: String(row.postal_code ?? row.pincode ?? ""),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    ingredientsCount: stats?.count ?? 0,
    totalAvailableKg: stats?.available ?? 0,
    totalReservedKg: stats?.reserved ?? 0,
  };
}

function mapIngredientRow(
  row: any,
  godownMap: Map<string, any>,
  supplierMap: Map<string, { name: string; verified: boolean }>
) {
  const g = row.godown_id ? godownMap.get(String(row.godown_id)) : null;
  const sup = supplierMap.get(String(row.supplier_user_id));
  const imageUrls = Array.isArray(row.image_urls)
    ? row.image_urls.map(String)
    : Array.isArray(row.images)
    ? row.images.map((x: any) => (typeof x === "string" ? x : String(x?.url ?? ""))).filter(Boolean)
    : [];
  const availableQty = Number(row.available_quantity_kg ?? 0);
  const reservedQty = Number(row.reserved_quantity_kg ?? 0);
  return {
    id: String(row.id),
    supplierUserId: String(row.supplier_user_id),
    supplierBusinessName:
      sup?.name || String(row.supplier_business_name ?? "Verified Supplier"),
    supplierVerified: sup ? sup.verified : true,
    godownId: row.godown_id ? String(row.godown_id) : "",
    godownName: String(g?.godown_name ?? row.godown_name ?? "Primary Godown"),
    godownAddress: String(g?.address ?? row.godown_address ?? ""),
    city: String(g?.city ?? row.city ?? ""),
    state: String(g?.state ?? row.state ?? ""),
    postalCode: String(g?.postal_code ?? row.postal_code ?? ""),
    ingredientName: String(row.ingredient_name ?? ""),
    ingredientCategory: String(row.ingredient_category ?? row.category ?? "Spices & Condiments"),
    totalQuantityKg: Number(row.total_quantity_kg ?? availableQty + reservedQty),
    availableQuantityKg: availableQty,
    reservedQuantityKg: reservedQty,
    soldQuantityKg: Number(row.sold_quantity_kg ?? 0),
    qualityGrade: String(row.quality_grade ?? "Grade A"),
    customQualitySpecs: String(row.custom_quality_specs ?? ""),
    pricePerKg: row.price_per_kg != null ? Number(row.price_per_kg) : null,
    availableFromDate: String(row.available_from_date ?? new Date().toISOString().slice(0, 10)),
    description: String(row.description ?? ""),
    imageUrls,
    stockStatus: String(row.stock_status || deriveStockStatus(availableQty, reservedQty)),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapRequirementRow(row: any, supplierMap?: Map<string, { name: string; verified: boolean }>) {
  const sup = supplierMap?.get(String(row.supplier_user_id));
  return {
    id: String(row.id),
    ingredientListingId: String(row.ingredient_listing_id ?? row.ingredient_id ?? ""),
    supplierUserId: String(row.supplier_user_id),
    supplierBusinessName: sup?.name || String(row.supplier_business_name ?? "Verified Supplier"),
    manufacturerUserId: String(row.manufacturer_user_id),
    manufacturerBusinessName: String(row.manufacturer_business_name ?? "Manufacturer Partner"),
    ingredientName: String(row.ingredient_name ?? ""),
    requiredQualityGrade: String(row.required_quality_grade ?? row.quality_grade ?? "Grade A"),
    requiredQuantityKg: Number(row.required_quantity_kg ?? 0),
    desiredPurchaseDate: row.desired_purchase_date ? String(row.desired_purchase_date) : "",
    desiredDeliveryDate: row.desired_delivery_date ? String(row.desired_delivery_date) : "",
    manufacturerDeliveryLocation: String(row.manufacturer_delivery_location ?? row.delivery_location ?? ""),
    additionalRequirements: String(row.additional_requirements ?? row.notes ?? ""),
    godownName: String(row.godown_name ?? ""),
    supplierCity: String(row.supplier_city ?? ""),
    supplierState: String(row.supplier_state ?? ""),
    supplierResponseNote: String(row.supplier_response_note ?? ""),
    status: String(row.status ?? "pending"),
    stockReservedAt: row.stock_reserved_at ? String(row.stock_reserved_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapStockLogRow(row: any) {
  return {
    id: String(row.id),
    ingredientId: String(row.ingredient_id),
    supplierUserId: String(row.supplier_user_id),
    changeType: String(row.change_type ?? "EDITED"),
    deltaKg: Number(row.delta_kg ?? 0),
    previousAvailableKg: Number(row.previous_available_kg ?? 0),
    newAvailableKg: Number(row.new_available_kg ?? 0),
    previousReservedKg: Number(row.previous_reserved_kg ?? 0),
    newReservedKg: Number(row.new_reserved_kg ?? 0),
    note: String(row.note ?? ""),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

async function resolveSupplierMap(supabaseAdmin: any, ids: string[]) {
  const unique = Array.from(new Set(ids.filter((id) => UUID_REGEX.test(id))));
  const map = new Map<string, { name: string; verified: boolean }>();
  if (unique.length === 0) return map;

  const [spRes, cpRes] = await Promise.all([
    supabaseAdmin
      .from("supplier_profiles")
      .select("id, company_name, contact_name, status")
      .in("id", unique),
    supabaseAdmin.from("customer_profiles").select("id, full_name").in("id", unique),
  ]);

  for (const r of spRes.data ?? []) {
    const status = String(r.status ?? "approved").toLowerCase();
    const info = {
      name: String(r.company_name || r.contact_name || "Verified Supplier").trim(),
      verified: status === "approved" || status === "active" || status === "verified",
    };
    if (r.id) map.set(String(r.id), info);
  }
  for (const r of cpRes.data ?? []) {
    const id = String(r.id);
    if (!map.has(id) && r.full_name) {
      map.set(id, { name: String(r.full_name).trim(), verified: true });
    }
  }
  return map;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth.response;
  const { user, supabaseAdmin } = auth;

  const body = await parseJsonBody(req);
  const action = String(body.action ?? "").trim();

  const supplierOnlyActions = new Set([
    "supplier_dashboard",
    "list_godowns",
    "create_godown",
    "update_godown",
    "create_ingredient",
    "update_ingredient",
    "adjust_stock",
    "delete_ingredient",
  ]);
  if (supplierOnlyActions.has(action)) {
    const allowed = await isAuthorizedSupplierOrAdmin(supabaseAdmin, user);
    if (!allowed) {
      return jsonResponse({ ok: false, error: "Forbidden: Supplier account required." }, 403);
    }
  }

  try {
    if (action === "supplier_dashboard") {
      const [gRes, iRes, rRes, lRes] = await Promise.all([
        supabaseAdmin
          .from("new_supplier_godowns")
          .select("*")
          .eq("supplier_user_id", user.id)
          .order("created_at", { ascending: false }),
        supabaseAdmin
          .from("new_supplier_ingredients")
          .select("*")
          .eq("supplier_user_id", user.id)
          .order("updated_at", { ascending: false }),
        supabaseAdmin
          .from("new_manufacturer_requirements")
          .select("*")
          .eq("supplier_user_id", user.id)
          .order("created_at", { ascending: false }),
        supabaseAdmin
          .from("new_ingredient_stock_logs")
          .select("*")
          .eq("supplier_user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

      if (gRes.error && isIgnorableSchemaError(gRes.error)) {
        return jsonResponse(
          {
            ok: false,
            migrationPending: true,
            migrationFile: "supabase/new_supplier_hub_migration.sql",
            error: "Supplier Hub schema tables are not yet provisioned in Supabase.",
          },
          503
        );
      }

      const godownRows = gRes.data ?? [];
      const ingredientRows = iRes.data ?? [];
      const reqRows = rRes.data ?? [];
      const logRows = lRes.data ?? [];

      const statsByGodown = new Map<string, { count: number; available: number; reserved: number }>();
      const godownMap = new Map<string, any>();
      for (const g of godownRows) godownMap.set(String(g.id), g);

      for (const ing of ingredientRows) {
        const gid = String(ing.godown_id ?? "");
        const prev = statsByGodown.get(gid) || { count: 0, available: 0, reserved: 0 };
        prev.count += 1;
        prev.available += Number(ing.available_quantity_kg ?? 0);
        prev.reserved += Number(ing.reserved_quantity_kg ?? 0);
        statsByGodown.set(gid, prev);
      }

      const supplierMap = await resolveSupplierMap(supabaseAdmin, [user.id]);
      const godowns = godownRows.map((g: any) => mapGodownRow(g, statsByGodown.get(String(g.id))));
      const ingredients = ingredientRows.map((ing: any) => mapIngredientRow(ing, godownMap, supplierMap));
      const requirements = reqRows.map((r: any) => mapRequirementRow(r, supplierMap));
      const stockLogs = logRows.map(mapStockLogRow);

      const metrics = {
        totalGodowns: godowns.length,
        activeListings: ingredients.filter((i: any) => i.isActive && i.stockStatus === "Available").length,
        totalAvailableKg: ingredients.reduce((s: number, i: any) => s + i.availableQuantityKg, 0),
        totalReservedKg: ingredients.reduce((s: number, i: any) => s + i.reservedQuantityKg, 0),
        lowStockCount: ingredients.filter((i: any) => i.availableQuantityKg > 0 && i.availableQuantityKg <= 50).length,
        outOfStockCount: ingredients.filter((i: any) => i.stockStatus === "Sold Out" || i.availableQuantityKg <= 0).length,
        pendingRequirements: requirements.filter((r: any) =>
          ["pending", "in_discussion"].includes(r.status)
        ).length,
        confirmedRequirements: requirements.filter((r: any) =>
          ["confirmed", "fulfilled"].includes(r.status)
        ).length,
      };

      return jsonResponse({ ok: true, metrics, godowns, ingredients, requirements, stockLogs });
    }

    if (action === "list_godowns") {
      const [gRes, iRes] = await Promise.all([
        supabaseAdmin
          .from("new_supplier_godowns")
          .select("*")
          .eq("supplier_user_id", user.id)
          .order("created_at", { ascending: false }),
        supabaseAdmin
          .from("new_supplier_ingredients")
          .select("godown_id, available_quantity_kg, reserved_quantity_kg")
          .eq("supplier_user_id", user.id),
      ]);
      if (gRes.error) return jsonResponse({ ok: false, error: gRes.error.message }, 500);
      const stats = new Map<string, { count: number; available: number; reserved: number }>();
      for (const ing of iRes.data ?? []) {
        const gid = String(ing.godown_id ?? "");
        const prev = stats.get(gid) || { count: 0, available: 0, reserved: 0 };
        prev.count += 1;
        prev.available += Number(ing.available_quantity_kg ?? 0);
        prev.reserved += Number(ing.reserved_quantity_kg ?? 0);
        stats.set(gid, prev);
      }
      return jsonResponse({
        ok: true,
        godowns: (gRes.data ?? []).map((g: any) => mapGodownRow(g, stats.get(String(g.id)))),
      });
    }

    if (action === "create_godown") {
      const godownName = String(body.godownName ?? "").trim();
      const address = String(body.address ?? body.addressLine ?? "").trim();
      const city = String(body.city ?? "").trim();
      const state = String(body.state ?? "").trim();
      if (!godownName || address.length < 3 || !city || !state) {
        return jsonResponse({ ok: false, error: "Godown name, address, city, and state are required." }, 400);
      }
      const { data, error } = await supabaseAdmin
        .from("new_supplier_godowns")
        .insert({
          supplier_user_id: user.id,
          godown_name: godownName,
          address,
          city,
          state,
          postal_code: String(body.postalCode ?? body.pincode ?? "").trim(),
          is_active: body.isActive !== false,
        })
        .select("*")
        .single();
      if (error || !data) return jsonResponse({ ok: false, error: error?.message || "Failed to create godown." }, 500);
      return jsonResponse({ ok: true, godown: mapGodownRow(data) }, 201);
    }

    if (action === "update_godown") {
      const godownId = String(body.godownId ?? "").trim();
      if (!UUID_REGEX.test(godownId)) return jsonResponse({ ok: false, error: "Valid godownId required." }, 400);
      const address = String(body.address ?? body.addressLine ?? "").trim();
      const postalCode = String(body.postalCode ?? body.pincode ?? "").trim();
      const { data, error } = await supabaseAdmin
        .from("new_supplier_godowns")
        .update({
          godown_name: String(body.godownName ?? "").trim(),
          address,
          city: String(body.city ?? "").trim(),
          state: String(body.state ?? "").trim(),
          postal_code: postalCode,
          is_active: body.isActive !== false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", godownId)
        .eq("supplier_user_id", user.id)
        .select("*")
        .maybeSingle();
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      if (!data) return jsonResponse({ ok: false, error: "Godown not found or unauthorized." }, 404);
      return jsonResponse({ ok: true, godown: mapGodownRow(data) });
    }

    if (action === "create_ingredient") {
      const godownId = String(body.godownId ?? "").trim();
      const ingredientName = String(body.ingredientName ?? "").trim();
      const ingredientCategory = String(body.ingredientCategory ?? body.category ?? "Spices & Condiments").trim();
      const pricePerKg = body.pricePerKg != null && Number(body.pricePerKg) > 0 ? Number(body.pricePerKg) : null;
      const availableQuantityKg = Math.max(0, Number(body.availableQuantityKg ?? body.totalQuantityKg ?? 0));

      if (!ingredientName || availableQuantityKg <= 0) {
        return jsonResponse({ ok: false, error: "Valid ingredientName and positive quantity are required." }, 400);
      }

      let resolvedGodown: any = null;
      if (UUID_REGEX.test(godownId)) {
        const { data: g } = await supabaseAdmin
          .from("new_supplier_godowns")
          .select("*")
          .eq("id", godownId)
          .eq("supplier_user_id", user.id)
          .maybeSingle();
        resolvedGodown = g;
      }

      if (!resolvedGodown) {
        const gName = String(body.godownName ?? "").trim();
        const gAddr = String(body.godownAddress ?? body.address ?? "").trim();
        const gCity = String(body.city ?? "").trim();
        const gState = String(body.state ?? "").trim();
        if (!gName || !gAddr || !gCity || !gState) {
          return jsonResponse({ ok: false, error: "Valid godownId or complete godown location details are required." }, 400);
        }
        const { data: existingG } = await supabaseAdmin
          .from("new_supplier_godowns")
          .select("*")
          .eq("supplier_user_id", user.id)
          .ilike("godown_name", gName)
          .ilike("city", gCity)
          .maybeSingle();
        if (existingG) {
          resolvedGodown = existingG;
        } else {
          const { data: createdG, error: gErr } = await supabaseAdmin
            .from("new_supplier_godowns")
            .insert({
              supplier_user_id: user.id,
              godown_name: gName,
              address: gAddr,
              city: gCity,
              state: gState,
              postal_code: String(body.postalCode ?? "").trim(),
              is_active: true,
            })
            .select("*")
            .single();
          if (gErr || !createdG) {
            return jsonResponse({ ok: false, error: gErr?.message || "Failed to create godown." }, 500);
          }
          resolvedGodown = createdG;
        }
      }

      const supplierMap = await resolveSupplierMap(supabaseAdmin, [user.id]);
      const supName = supplierMap.get(user.id)?.name || "Verified Supplier";
      const stockStatus = deriveStockStatus(availableQuantityKg, 0);

      const { data: created, error } = await supabaseAdmin
        .from("new_supplier_ingredients")
        .insert({
          supplier_user_id: user.id,
          godown_id: resolvedGodown.id,
          supplier_business_name: supName,
          ingredient_name: ingredientName,
          ingredient_category: ingredientCategory,
          total_quantity_kg: availableQuantityKg,
          available_quantity_kg: availableQuantityKg,
          reserved_quantity_kg: 0,
          sold_quantity_kg: 0,
          quality_grade: String(body.qualityGrade ?? "Grade A").trim(),
          custom_quality_specs: String(body.customQualitySpecs ?? "").trim(),
          price_per_kg: pricePerKg,
          available_from_date: body.availableFromDate || new Date().toISOString().slice(0, 10),
          godown_name: resolvedGodown.godown_name,
          godown_address: resolvedGodown.address,
          city: resolvedGodown.city,
          state: resolvedGodown.state,
          postal_code: resolvedGodown.postal_code || "",
          description: String(body.description ?? "").trim().slice(0, 2000),
          image_urls: sanitizeImages(body.imageUrls ?? body.images),
          stock_status: stockStatus,
          is_active: body.isActive !== false,
        })
        .select("*")
        .single();
      if (error || !created) return jsonResponse({ ok: false, error: error?.message || "Failed to add ingredient." }, 500);

      try {
        await supabaseAdmin.from("new_ingredient_stock_logs").insert({
          ingredient_id: created.id,
          supplier_user_id: user.id,
          actor_user_id: user.id,
          change_type: "CREATED",
          delta_kg: availableQuantityKg,
          previous_available_kg: 0,
          new_available_kg: availableQuantityKg,
          previous_reserved_kg: 0,
          new_reserved_kg: 0,
          note: "Initial listing created",
        });
      } catch {
        // Non-blocking audit log
      }

      return jsonResponse(
        {
          ok: true,
          ingredient: mapIngredientRow(
            created,
            new Map([[String(resolvedGodown.id), resolvedGodown]]),
            supplierMap
          ),
        },
        201
      );
    }

    if (action === "update_ingredient") {
      const ingredientId = String(body.ingredientId ?? "").trim();
      if (!UUID_REGEX.test(ingredientId)) {
        return jsonResponse({ ok: false, error: "Valid ingredientId is required." }, 400);
      }
      const { data: existing } = await supabaseAdmin
        .from("new_supplier_ingredients")
        .select("*")
        .eq("id", ingredientId)
        .eq("supplier_user_id", user.id)
        .maybeSingle();
      if (!existing) return jsonResponse({ ok: false, error: "Ingredient listing not found." }, 404);

      const availableQuantityKg =
        body.availableQuantityKg != null
          ? Math.max(0, Number(body.availableQuantityKg))
          : Number(existing.available_quantity_kg ?? 0);
      const reservedQty = Number(existing.reserved_quantity_kg ?? 0);
      const stockStatus = deriveStockStatus(availableQuantityKg, reservedQty);

      const nextPricePerKg =
        body.pricePerKg !== undefined
          ? body.pricePerKg != null && Number(body.pricePerKg) > 0
            ? Number(body.pricePerKg)
            : null
          : existing.price_per_kg;

      let targetGodownId = existing.godown_id;
      let targetGodownFields: Record<string, any> = {};
      if (body.godownId && String(body.godownId).trim() !== String(existing.godown_id ?? "")) {
        const requestedGodownId = String(body.godownId).trim();
        if (!UUID_REGEX.test(requestedGodownId)) {
          return jsonResponse({ ok: false, error: "Invalid godownId." }, 400);
        }
        const { data: targetGodown } = await supabaseAdmin
          .from("new_supplier_godowns")
          .select("*")
          .eq("id", requestedGodownId)
          .eq("supplier_user_id", user.id)
          .maybeSingle();
        if (!targetGodown) {
          return jsonResponse({ ok: false, error: "Target godown not found for your supplier account." }, 404);
        }
        targetGodownId = targetGodown.id;
        targetGodownFields = {
          godown_id: targetGodown.id,
          godown_name: targetGodown.godown_name,
          godown_address: targetGodown.address,
          city: targetGodown.city,
          state: targetGodown.state,
          postal_code: targetGodown.postal_code || "",
        };
      }

      const { data: updated, error } = await supabaseAdmin
        .from("new_supplier_ingredients")
        .update({
          ...targetGodownFields,
          godown_id: targetGodownId,
          ingredient_name: String(body.ingredientName ?? existing.ingredient_name).trim().slice(0, 180),
          ingredient_category: String(body.ingredientCategory ?? body.category ?? existing.ingredient_category).trim().slice(0, 120),
          quality_grade: String(body.qualityGrade ?? existing.quality_grade).trim().slice(0, 80),
          custom_quality_specs: String(body.customQualitySpecs ?? existing.custom_quality_specs ?? "").trim(),
          price_per_kg: nextPricePerKg,
          available_quantity_kg: availableQuantityKg,
          total_quantity_kg: Math.max(Number(existing.total_quantity_kg ?? 0), availableQuantityKg + reservedQty),
          available_from_date: body.availableFromDate || existing.available_from_date,
          description: String(body.description ?? existing.description ?? "").trim().slice(0, 2000),
          image_urls: Array.isArray(body.imageUrls ?? body.images)
            ? sanitizeImages(body.imageUrls ?? body.images)
            : existing.image_urls ?? [],
          stock_status: stockStatus,
          is_active: body.isActive !== undefined ? Boolean(body.isActive) : existing.is_active,
          updated_at: new Date().toISOString(),
        })
        .eq("id", ingredientId)
        .eq("supplier_user_id", user.id)
        .select("*")
        .single();
      if (error || !updated) return jsonResponse({ ok: false, error: error?.message || "Update failed." }, 500);

      const { data: godown } = await supabaseAdmin
        .from("new_supplier_godowns")
        .select("*")
        .eq("id", updated.godown_id)
        .maybeSingle();
      const supplierMap = await resolveSupplierMap(supabaseAdmin, [user.id]);
      return jsonResponse({
        ok: true,
        ingredient: mapIngredientRow(
          updated,
          godown ? new Map([[String(godown.id), godown]]) : new Map(),
          supplierMap
        ),
      });
    }

    if (action === "adjust_stock") {
      const ingredientId = String(body.ingredientId ?? "").trim();
      if (!UUID_REGEX.test(ingredientId)) {
        return jsonResponse({ ok: false, error: "Valid ingredientId is required." }, 400);
      }
      const { data: existing } = await supabaseAdmin
        .from("new_supplier_ingredients")
        .select("*")
        .eq("id", ingredientId)
        .eq("supplier_user_id", user.id)
        .maybeSingle();
      if (!existing) return jsonResponse({ ok: false, error: "Ingredient listing not found." }, 404);

      const prevQty = Number(existing.available_quantity_kg ?? 0);
      const reservedQty = Number(existing.reserved_quantity_kg ?? 0);
      const nextQty =
        body.availableQuantityKg != null
          ? Math.max(0, Number(body.availableQuantityKg))
          : body.deltaKg != null
          ? Math.max(0, prevQty + Number(body.deltaKg))
          : prevQty;
      const nextStatus = deriveStockStatus(nextQty, reservedQty);
      const nextActive = body.isActive !== undefined ? Boolean(body.isActive) : existing.is_active;

      const { data: updated, error } = await supabaseAdmin
        .from("new_supplier_ingredients")
        .update({
          available_quantity_kg: nextQty,
          total_quantity_kg: Math.max(Number(existing.total_quantity_kg ?? 0), nextQty + reservedQty),
          stock_status: nextStatus,
          is_active: nextActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", ingredientId)
        .eq("supplier_user_id", user.id)
        .select("*")
        .single();
      if (error || !updated) return jsonResponse({ ok: false, error: error?.message || "Stock update failed." }, 500);

      try {
        await supabaseAdmin.from("new_ingredient_stock_logs").insert({
          ingredient_id: ingredientId,
          supplier_user_id: user.id,
          actor_user_id: user.id,
          change_type: nextQty === 0 ? "SOLD_OUT" : nextQty >= prevQty ? "STOCK_ADDED" : "STOCK_REDUCED",
          delta_kg: Number((nextQty - prevQty).toFixed(2)),
          previous_available_kg: prevQty,
          new_available_kg: nextQty,
          previous_reserved_kg: reservedQty,
          new_reserved_kg: reservedQty,
          note: String(body.note ?? "Stock adjusted by supplier").trim(),
        });
      } catch {
        // Non-blocking
      }

      const { data: godown } = await supabaseAdmin
        .from("new_supplier_godowns")
        .select("*")
        .eq("id", updated.godown_id)
        .maybeSingle();
      const supplierMap = await resolveSupplierMap(supabaseAdmin, [user.id]);
      return jsonResponse({
        ok: true,
        ingredient: mapIngredientRow(
          updated,
          godown ? new Map([[String(godown.id), godown]]) : new Map(),
          supplierMap
        ),
      });
    }

    if (action === "delete_ingredient") {
      const ingredientId = String(body.ingredientId ?? "").trim();
      if (!UUID_REGEX.test(ingredientId)) {
        return jsonResponse({ ok: false, error: "Valid ingredientId is required." }, 400);
      }
      const { error } = await supabaseAdmin
        .from("new_supplier_ingredients")
        .delete()
        .eq("id", ingredientId)
        .eq("supplier_user_id", user.id);
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      return jsonResponse({ ok: true, deletedId: ingredientId });
    }

    if (action === "marketplace") {
      const [iRes, gRes] = await Promise.all([
        supabaseAdmin
          .from("new_supplier_ingredients")
          .select("*")
          .eq("is_active", true)
          .order("updated_at", { ascending: false })
          .limit(300),
        supabaseAdmin.from("new_supplier_godowns").select("*"),
      ]);
      if (iRes.error) {
        if (isIgnorableSchemaError(iRes.error)) {
          return jsonResponse({
            ok: true,
            listings: [],
            facets: { cities: [], states: [], categories: [] },
          });
        }
        return jsonResponse({ ok: false, error: iRes.error.message }, 500);
      }

      const godownMap = new Map<string, any>();
      for (const g of gRes.data ?? []) godownMap.set(String(g.id), g);

      const supplierIds = (iRes.data ?? []).map((r: any) => String(r.supplier_user_id));
      const supplierMap = await resolveSupplierMap(supabaseAdmin, supplierIds);

      const allMapped = (iRes.data ?? []).map((r: any) => mapIngredientRow(r, godownMap, supplierMap));

      const cities = Array.from(new Set(allMapped.map((x: any) => x.city).filter(Boolean))).sort();
      const states = Array.from(new Set(allMapped.map((x: any) => x.state).filter(Boolean))).sort();
      const categories = Array.from(new Set(allMapped.map((x: any) => x.ingredientCategory).filter(Boolean))).sort();

      const search = String(body.search ?? "").trim().toLowerCase();
      const category = String(body.category ?? "").trim();
      const qualityGrade = String(body.qualityGrade ?? "").trim();
      const city = String(body.city ?? "").trim().toLowerCase();
      const state = String(body.state ?? "").trim().toLowerCase();
      const minAvailableKg = Number(body.minAvailableKg ?? 0) || 0;
      const maxPricePerKg = Number(body.maxPricePerKg ?? 0) || 0;
      const includeSoldOut = body.includeSoldOut !== false;
      const sortBy = String(body.sortBy ?? "newest");

      let filtered = allMapped.filter((item: any) => {
        if (!includeSoldOut && (item.availableQuantityKg <= 0 || item.stockStatus === "Sold Out")) {
          return false;
        }
        if (search) {
          const hay = `${item.ingredientName} ${item.ingredientCategory} ${item.supplierBusinessName} ${item.city} ${item.state}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        if (category && category !== "All" && item.ingredientCategory !== category) return false;
        if (qualityGrade && qualityGrade !== "All" && item.qualityGrade !== qualityGrade) return false;
        if (city && item.city.toLowerCase() !== city) return false;
        if (state && item.state.toLowerCase() !== state) return false;
        if (minAvailableKg > 0 && item.availableQuantityKg < minAvailableKg) return false;
        if (maxPricePerKg > 0 && item.pricePerKg != null && item.pricePerKg > maxPricePerKg) return false;
        return true;
      });

      if (sortBy === "price_asc") {
        filtered = filtered.sort((a: any, b: any) => (a.pricePerKg ?? 1e9) - (b.pricePerKg ?? 1e9));
      } else if (sortBy === "price_desc") {
        filtered = filtered.sort((a: any, b: any) => (b.pricePerKg ?? 0) - (a.pricePerKg ?? 0));
      } else if (sortBy === "stock_desc") {
        filtered = filtered.sort((a: any, b: any) => b.availableQuantityKg - a.availableQuantityKg);
      }

      return jsonResponse({
        ok: true,
        listings: filtered,
        facets: { cities, states, categories },
      });
    }

    if (action === "get_listing") {
      const listingId = String(body.listingId ?? "").trim();
      if (!UUID_REGEX.test(listingId)) {
        return jsonResponse({ ok: false, error: "Valid listingId is required." }, 400);
      }
      const { data: row, error } = await supabaseAdmin
        .from("new_supplier_ingredients")
        .select("*")
        .eq("id", listingId)
        .maybeSingle();
      if (error || !row) return jsonResponse({ ok: false, error: "Listing not found." }, 404);
      const { data: godown } = row.godown_id
        ? await supabaseAdmin.from("new_supplier_godowns").select("*").eq("id", row.godown_id).maybeSingle()
        : { data: null };
      const supplierMap = await resolveSupplierMap(supabaseAdmin, [String(row.supplier_user_id)]);
      return jsonResponse({
        ok: true,
        listing: mapIngredientRow(
          row,
          godown ? new Map([[String(godown.id), godown]]) : new Map(),
          supplierMap
        ),
      });
    }

    if (action === "manufacturer_requirements") {
      const { data: rows, error } = await supabaseAdmin
        .from("new_manufacturer_requirements")
        .select("*")
        .eq("manufacturer_user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) {
        if (isIgnorableSchemaError(error)) return jsonResponse({ ok: true, requirements: [] });
        return jsonResponse({ ok: false, error: error.message }, 500);
      }
      const supplierMap = await resolveSupplierMap(
        supabaseAdmin,
        (rows ?? []).map((r: any) => String(r.supplier_user_id))
      );
      return jsonResponse({
        ok: true,
        requirements: (rows ?? []).map((r: any) => mapRequirementRow(r, supplierMap)),
      });
    }

    if (action === "submit_requirement") {
      const mfgAllowed = await isAuthorizedManufacturerOrAdmin(supabaseAdmin, user);
      if (!mfgAllowed) {
        return jsonResponse({ ok: false, error: "Forbidden: Manufacturer account required to submit requirements." }, 403);
      }
      const ingredientId = String(body.ingredientListingId ?? body.ingredientId ?? "").trim();
      const requiredQuantityKg = Number(body.requiredQuantityKg ?? 0);
      if (!UUID_REGEX.test(ingredientId) || !Number.isFinite(requiredQuantityKg) || requiredQuantityKg <= 0 || requiredQuantityKg > 500000) {
        return jsonResponse({ ok: false, error: "Valid ingredientId and positive requiredQuantityKg are required." }, 400);
      }
      const { data: ing } = await supabaseAdmin
        .from("new_supplier_ingredients")
        .select("*")
        .eq("id", ingredientId)
        .maybeSingle();
      if (!ing) return jsonResponse({ ok: false, error: "Ingredient listing not found." }, 404);

      const { data: mfgProf } = await supabaseAdmin
        .from("manufacturer_profiles")
        .select("company_name")
        .eq("user_id", user.id)
        .maybeSingle();
      const manufacturerBusinessName = String(
        mfgProf?.company_name || user.email?.split("@")[0] || "Manufacturer Partner"
      );

      const supplierUserId = String(ing.supplier_user_id);

      const { data: created, error } = await supabaseAdmin
        .from("new_manufacturer_requirements")
        .insert({
          ingredient_listing_id: ing.id,
          supplier_user_id: supplierUserId,
          manufacturer_user_id: user.id,
          manufacturer_business_name: manufacturerBusinessName,
          ingredient_name: String(body.ingredientName || ing.ingredient_name),
          required_quality_grade: String(body.requiredQualityGrade || body.qualityGrade || ing.quality_grade || "Grade A"),
          required_quantity_kg: requiredQuantityKg,
          desired_purchase_date: body.desiredPurchaseDate || new Date().toISOString().slice(0, 10),
          desired_delivery_date: body.desiredDeliveryDate || new Date().toISOString().slice(0, 10),
          manufacturer_delivery_location: String(body.manufacturerDeliveryLocation ?? body.deliveryLocation ?? "Plant Warehouse").trim(),
          additional_requirements: String(body.additionalRequirements ?? body.notes ?? "").trim(),
          godown_name: ing.godown_name || "",
          supplier_city: ing.city || "",
          supplier_state: ing.state || "",
          status: "pending",
        })
        .select("*")
        .single();
      if (error || !created) return jsonResponse({ ok: false, error: error?.message || "Failed to submit requirement." }, 500);

      try {
        await supabaseAdmin.from("notifications").insert({
          id: `SUP-REQ-${created.id}`,
          user_id: supplierUserId,
          role: "supplier",
          icon: "cube-outline",
          title: `New Requirement: ${created.ingredient_name}`,
          body: `${manufacturerBusinessName} requested ${requiredQuantityKg} kg of ${created.ingredient_name}.`,
          time_label: "Just now",
          target_route: "/supplier/newDashboard",
          unread: true,
        });
      } catch {
        // Non-blocking
      }

      const supplierMap = await resolveSupplierMap(supabaseAdmin, [supplierUserId]);
      return jsonResponse({ ok: true, requirement: mapRequirementRow(created, supplierMap) }, 201);
    }

    if (action === "respond_requirement") {
      const requirementId = String(body.requirementId ?? "").trim();
      const decision = String(body.decision ?? body.responseAction ?? "").trim().toLowerCase();
      const note = String(body.note ?? "").trim();

      if (!UUID_REGEX.test(requirementId) || !["confirm", "reject", "fulfill", "cancel", "in_discussion"].includes(decision)) {
        return jsonResponse({ ok: false, error: "Valid requirementId and decision are required." }, 400);
      }

      const { data: reqRow } = await supabaseAdmin
        .from("new_manufacturer_requirements")
        .select("*")
        .eq("id", requirementId)
        .maybeSingle();
      if (!reqRow) return jsonResponse({ ok: false, error: "Requirement not found." }, 404);

      const isSupplier = reqRow.supplier_user_id === user.id;
      const isManufacturer = reqRow.manufacturer_user_id === user.id;
      if (!isSupplier && !isManufacturer) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }
      if (decision !== "cancel" && !isSupplier) {
        return jsonResponse({ ok: false, error: "Only the supplier can confirm, reject, or fulfill requirements." }, 403);
      }

      const currentStatus = String(reqRow.status ?? "pending").toLowerCase();
      if (["cancelled", "rejected", "fulfilled"].includes(currentStatus)) {
        return jsonResponse(
          { ok: false, error: `Requirement is already ${currentStatus} and cannot be modified.` },
          409
        );
      }

      const statusMap: Record<string, string> = {
        confirm: "confirmed",
        reject: "rejected",
        fulfill: "fulfilled",
        cancel: "cancelled",
        in_discussion: "in_discussion",
      };
      const nextStatus = statusMap[decision];
      const acceptedQty = Number(reqRow.required_quantity_kg ?? 0);

      let updatedIngredient: any = undefined;
      if ((decision === "confirm" || decision === "fulfill") && reqRow.ingredient_listing_id) {
        const { data: ing } = await supabaseAdmin
          .from("new_supplier_ingredients")
          .select("*")
          .eq("id", reqRow.ingredient_listing_id)
          .maybeSingle();
        if (ing && currentStatus !== "confirmed" && currentStatus !== "fulfilled") {
          const prevAvail = Number(ing.available_quantity_kg ?? 0);
          if (acceptedQty > prevAvail + 0.001) {
            return jsonResponse(
              {
                ok: false,
                code: "INSUFFICIENT_STOCK",
                error: `Insufficient available stock (${prevAvail} kg available, ${acceptedQty} kg requested).`,
              },
              409
            );
          }
          const nextAvail = Math.max(0, Number((prevAvail - acceptedQty).toFixed(2)));
          const nextReserved = Number(ing.reserved_quantity_kg ?? 0) + (decision === "confirm" ? acceptedQty : 0);
          const { data: updIng } = await supabaseAdmin
            .from("new_supplier_ingredients")
            .update({
              available_quantity_kg: nextAvail,
              reserved_quantity_kg: nextReserved,
              stock_status: deriveStockStatus(nextAvail, nextReserved),
              updated_at: new Date().toISOString(),
            })
            .eq("id", ing.id)
            .select("*")
            .single();
          if (updIng) {
            const supplierMap = await resolveSupplierMap(supabaseAdmin, [String(ing.supplier_user_id)]);
            updatedIngredient = mapIngredientRow(updIng, new Map(), supplierMap);
          }
        }
      }

      const nowIso = new Date().toISOString();
      const { data: updatedReq, error: updErr } = await supabaseAdmin
        .from("new_manufacturer_requirements")
        .update({
          status: nextStatus,
          supplier_response_note: note || reqRow.supplier_response_note,
          stock_reserved_at: decision === "confirm" ? nowIso : reqRow.stock_reserved_at,
          updated_at: nowIso,
        })
        .eq("id", requirementId)
        .select("*")
        .single();
      if (updErr || !updatedReq) {
        return jsonResponse({ ok: false, error: updErr?.message || "Failed to update requirement." }, 500);
      }

      const targetNotifyUser = isSupplier ? reqRow.manufacturer_user_id : reqRow.supplier_user_id;
      try {
        await supabaseAdmin.from("notifications").insert({
          id: `SUP-RESP-${requirementId}-${Date.now()}`,
          user_id: targetNotifyUser,
          role: isSupplier ? "manufacturer" : "supplier",
          icon: "checkmark-circle-outline",
          title: `Requirement ${nextStatus.toUpperCase()}: ${reqRow.ingredient_name}`,
          body: note || `Status updated to ${nextStatus} for ${acceptedQty} kg of ${reqRow.ingredient_name}.`,
          time_label: "Just now",
          target_route: isSupplier ? "/manufacturer/newSupplierHub" : "/supplier/newDashboard",
          unread: true,
        });
      } catch {
        // Non-blocking
      }

      const supplierMap = await resolveSupplierMap(supabaseAdmin, [String(reqRow.supplier_user_id)]);
      return jsonResponse({
        ok: true,
        requirement: mapRequirementRow(updatedReq, supplierMap),
        ingredient: updatedIngredient,
      });
    }

    return jsonResponse({ ok: false, error: `Unsupported supplier hub action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || "Supplier Hub request failed." }, 500);
  }
});
