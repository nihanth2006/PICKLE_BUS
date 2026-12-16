import {
  authenticateRequestUser,
  handleCors,
  isIgnorableSchemaError,
  jsonResponse,
  parseJsonBody,
  resolveActorContext,
} from "../_shared/newSupabaseAuth.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

async function safeSelect(
  supabaseAdmin: SupabaseClient,
  table: string,
  columns: string,
  applyFilter?: (q: any) => any
): Promise<any[]> {
  try {
    let q = supabaseAdmin.from(table).select(columns);
    if (applyFilter) {
      q = applyFilter(q);
    }
    const { data, error } = await q.limit(5000);
    if (error) {
      if (isIgnorableSchemaError(error)) return [];
      return [];
    }
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth.response;

  const { supabaseAdmin, user } = auth;
  const actor = await resolveActorContext(supabaseAdmin, user);

  const body = await parseJsonBody<Record<string, any>>(req);
  const preset = String(body.preset ?? "30d").trim().toLowerCase();
  const customFrom = typeof body.from === "string" ? body.from.trim() : null;
  const customTo = typeof body.to === "string" ? body.to.trim() : null;

  const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (preset === "custom") {
    if ((customFrom && !isoDateRe.test(customFrom)) || (customTo && !isoDateRe.test(customTo))) {
      return jsonResponse({ ok: false, error: "Custom dates must use YYYY-MM-DD format." }, 400, req);
    }
    if (customFrom && customTo && customFrom > customTo) {
      return jsonResponse({ ok: false, error: "Start date cannot be after end date." }, 400, req);
    }
  }

  // Determine authoritative server-side BI role scope (never trust client role claims)
  let effectiveRole:
    | "super_admin"
    | "verification_admin"
    | "manufacturer"
    | "supplier"
    | "customer" = "customer";

  if (actor.isSuperAdmin) {
    effectiveRole = "super_admin";
  } else if (actor.isVerificationAdmin) {
    effectiveRole = "verification_admin";
  } else if (actor.manufacturerApproved) {
    effectiveRole = "manufacturer";
  } else if (actor.isSupplier) {
    effectiveRole = "supplier";
  } else {
    effectiveRole = "customer";
  }

  const uid = user.id;

  // 1. VERIFICATION ADMINISTRATOR — strictly verification analytics ONLY
  if (effectiveRole === "verification_admin") {
    const [manufacturers, suppliers, manufacturerDocuments, auditLogs] = await Promise.all([
      safeSelect(
        supabaseAdmin,
        "manufacturer_profiles",
        "id, status, submitted_at, reviewed_at, created_at"
      ),
      safeSelect(
        supabaseAdmin,
        "supplier_profiles",
        "id, status, created_at"
      ),
      safeSelect(
        supabaseAdmin,
        "manufacturer_documents",
        "id, manufacturer_id, doc_type, verification_status, created_at"
      ),
      safeSelect(
        supabaseAdmin,
        "manufacturer_audit_logs",
        "id, action, target_type, created_at",
        (q) => q.order("created_at", { ascending: false })
      ),
    ]);

    return jsonResponse(
      {
        ok: true,
        role: effectiveRole,
        dataset: {
          manufacturers,
          suppliers,
          manufacturerDocuments,
          auditLogs,
        },
      },
      200,
      req
    );
  }

  // 2. CUSTOMER — strictly own activity only
  if (effectiveRole === "customer") {
    const [orders, returns, complaints, wishlist] = await Promise.all([
      safeSelect(
        supabaseAdmin,
        "customer_orders",
        "id, user_id, status, payment_status, total, created_at",
        (q) => q.eq("user_id", uid)
      ),
      safeSelect(
        supabaseAdmin,
        "customer_returns",
        "id, order_id, user_id, status, refund_amount, created_at",
        (q) => q.eq("user_id", uid)
      ),
      safeSelect(
        supabaseAdmin,
        "customer_complaints",
        "id, user_id, status, created_at",
        (q) => q.eq("user_id", uid)
      ),
      safeSelect(
        supabaseAdmin,
        "customer_wishlist",
        "id, user_id, product_id, created_at",
        (q) => q.eq("user_id", uid)
      ),
    ]);

    return jsonResponse(
      {
        ok: true,
        role: effectiveRole,
        dataset: {
          customers: [{ id: uid, created_at: user.created_at }],
          orders,
          returns,
          complaints,
          wishlist,
        },
      },
      200,
      req
    );
  }

  // 3. SUPPLIER — strictly own supplier listings, responses, and B2B payment records (no private PII)
  if (effectiveRole === "supplier") {
    const [suppliers, supplierListings, openRequests, openRequestResponses, b2bPaymentRequests] =
      await Promise.all([
        safeSelect(
          supabaseAdmin,
          "supplier_profiles",
          "id, status, created_at",
          (q) => q.eq("id", uid)
        ),
        safeSelect(
          supabaseAdmin,
          "new_supplier_ingredients",
          "id, supplier_user_id, is_active, available_stock_kg, created_at",
          (q) => q.eq("supplier_user_id", uid)
        ),
        safeSelect(supabaseAdmin, "manufacturer_open_requests", "id, status, created_at"),
        safeSelect(
          supabaseAdmin,
          "manufacturer_open_request_responses",
          "id, request_id, supplier_user_id, status, created_at",
          (q) => q.eq("supplier_user_id", uid)
        ),
        safeSelect(
          supabaseAdmin,
          "new_supplier_payment_requests",
          "id, supplier_user_id, status, amount_inr, paid_at, created_at",
          (q) => q.eq("supplier_user_id", uid)
        ),
      ]);

    return jsonResponse(
      {
        ok: true,
        role: effectiveRole,
        dataset: {
          suppliers,
          supplierListings,
          openRequests,
          openRequestResponses,
          b2bPaymentRequests,
        },
      },
      200,
      req
    );
  }

  // 4. APPROVED MANUFACTURER — strictly own approved manufacturer operations + product catalog
  if (effectiveRole === "manufacturer") {
    const [
      products,
      notebookDigitizations,
      recipes,
      recipeVersions,
      batchRecipeSnapshots,
      preservationRecords,
      productionBatches,
      finishedLots,
      tasteFeedback,
    ] = await Promise.all([
      safeSelect(
        supabaseAdmin,
        "customer_products",
        "id, name, category, is_available, manual_out_of_stock"
      ),
      safeSelect(
        supabaseAdmin,
        "notebook_digitizations",
        "id, status, export_count, created_at",
        (q) => q.eq("manufacturer_id", uid)
      ),
      safeSelect(supabaseAdmin, "manufacturer_recipes", "id, product_id, recipe_name, ingredients"),
      safeSelect(supabaseAdmin, "manufacturer_recipe_versions", "id, recipe_id, version, created_at"),
      safeSelect(
        supabaseAdmin,
        "manufacturer_batch_recipe_snapshots",
        "id, status, created_at"
      ),
      safeSelect(
        supabaseAdmin,
        "new_preservation_records",
        "id, status, fifo_status, expected_completion_date, created_at",
        (q) => q.eq("manufacturer_id", uid)
      ),
      safeSelect(
        supabaseAdmin,
        "production_batches",
        "id, cost_per_jar_inr, created_at",
        (q) => q.eq("owner_id", uid)
      ),
      safeSelect(
        supabaseAdmin,
        "finished_inventory_lots",
        "id, product_id, available_jars",
        (q) => q.eq("owner_id", uid)
      ),
      safeSelect(supabaseAdmin, "taste_feedback", "id, product_id, rating, created_at"),
    ]);

    return jsonResponse(
      {
        ok: true,
        role: effectiveRole,
        dataset: {
          products,
          notebookDigitizations,
          recipes,
          recipeVersions,
          batchRecipeSnapshots,
          preservationRecords,
          productionBatches,
          finishedLots,
          tasteFeedback,
        },
      },
      200,
      req
    );
  }

  // 5. SUPER ADMIN — Authorized platform-wide BI dataset (zero bank/Aadhaar/PAN/Razorpay secrets)
  const [
    customers,
    suppliers,
    manufacturers,
    products,
    orders,
    orderItems,
    returns,
    complaints,
    wishlist,
    tasteFeedback,
    supplierListings,
    openRequests,
    openRequestResponses,
    b2bPaymentRequests,
    notebookDigitizations,
    recipes,
    recipeVersions,
    batchRecipeSnapshots,
    preservationRecords,
    productionBatches,
    finishedLots,
    manufacturerDocuments,
    auditLogs,
  ] = await Promise.all([
    safeSelect(supabaseAdmin, "customer_profiles", "id, created_at"),
    safeSelect(supabaseAdmin, "supplier_profiles", "id, status, created_at"),
    safeSelect(
      supabaseAdmin,
      "manufacturer_profiles",
      "id, status, submitted_at, reviewed_at, created_at"
    ),
    safeSelect(
      supabaseAdmin,
      "customer_products",
      "id, name, category, is_available, manual_out_of_stock"
    ),
    safeSelect(
      supabaseAdmin,
      "customer_orders",
      "id, user_id, status, payment_status, total, created_at"
    ),
    safeSelect(
      supabaseAdmin,
      "order_items",
      "id, order_id, product_id, product_name, quantity, unit_price"
    ),
    safeSelect(
      supabaseAdmin,
      "customer_returns",
      "id, order_id, user_id, status, refund_amount, created_at"
    ),
    safeSelect(supabaseAdmin, "customer_complaints", "id, user_id, status, created_at"),
    safeSelect(supabaseAdmin, "customer_wishlist", "id, user_id, product_id, created_at"),
    safeSelect(supabaseAdmin, "taste_feedback", "id, product_id, rating, created_at"),
    safeSelect(
      supabaseAdmin,
      "new_supplier_ingredients",
      "id, supplier_user_id, is_active, available_stock_kg, created_at"
    ),
    safeSelect(supabaseAdmin, "manufacturer_open_requests", "id, status, created_at"),
    safeSelect(
      supabaseAdmin,
      "manufacturer_open_request_responses",
      "id, request_id, supplier_user_id, status, created_at"
    ),
    safeSelect(
      supabaseAdmin,
      "new_supplier_payment_requests",
      "id, supplier_user_id, status, amount_inr, paid_at, created_at"
    ),
    safeSelect(supabaseAdmin, "notebook_digitizations", "id, status, export_count, created_at"),
    safeSelect(supabaseAdmin, "manufacturer_recipes", "id, product_id, recipe_name, ingredients"),
    safeSelect(supabaseAdmin, "manufacturer_recipe_versions", "id, recipe_id, version, created_at"),
    safeSelect(supabaseAdmin, "manufacturer_batch_recipe_snapshots", "id, status, created_at"),
    safeSelect(
      supabaseAdmin,
      "new_preservation_records",
      "id, status, fifo_status, expected_completion_date, created_at"
    ),
    safeSelect(supabaseAdmin, "production_batches", "id, cost_per_jar_inr, created_at"),
    safeSelect(supabaseAdmin, "finished_inventory_lots", "id, product_id, available_jars"),
    safeSelect(
      supabaseAdmin,
      "manufacturer_documents",
      "id, manufacturer_id, doc_type, verification_status, created_at"
    ),
    safeSelect(
      supabaseAdmin,
      "manufacturer_audit_logs",
      "id, action, target_type, created_at",
      (q) => q.order("created_at", { ascending: false })
    ),
  ]);

  return jsonResponse(
    {
      ok: true,
      role: effectiveRole,
      dataset: {
        customers,
        suppliers,
        manufacturers,
        products,
        orders,
        orderItems,
        returns,
        complaints,
        wishlist,
        tasteFeedback,
        supplierListings,
        openRequests,
        openRequestResponses,
        b2bPaymentRequests,
        notebookDigitizations,
        recipes,
        recipeVersions,
        batchRecipeSnapshots,
        preservationRecords,
        productionBatches,
        finishedLots,
        manufacturerDocuments,
        auditLogs,
      },
    },
    200,
    req
  );
});
