import { supabase } from '@/lib/supabase';
import { fetchManufacturerAnalyticsDashboard } from './newManufacturerAnalyticsService';
import { newBatchService } from './newBatchService';
import { newPhase1InventoryService } from './newPhase1InventoryService';
import { newSupplierHubService } from './newSupplierHubService';
import {
  computeManufacturerWorkflowState,
  ManufacturerWorkflowOverview,
} from './newManufacturerWorkflowRules';

export {
  computeManufacturerWorkflowState,
  WORKFLOW_STEP_DEFINITIONS,
} from './newManufacturerWorkflowRules';
export type {
  ManufacturerWorkflowOverview,
  WorkflowDerivationInput,
  WorkflowStepNumber,
  WorkflowStepState,
  WorkflowStepStatus,
} from './newManufacturerWorkflowRules';

/**
 * Queries real Manufacturer procurement, inventory, verified recipes, production,
 * preservation, QA, and Explore stock tables from Supabase + backend APIs.
 */
export async function fetchManufacturerWorkflowOverview(): Promise<ManufacturerWorkflowOverview> {
  try {
    const [analyticsRes, receivingQueue, verifiedBatches, reqRes] = await Promise.all([
      fetchManufacturerAnalyticsDashboard({ preset: 'all' }).catch(() => null),
      newPhase1InventoryService.getReceivingQueue().catch(() => []),
      newBatchService.fetchAllBatches().catch(() => []),
      newSupplierHubService.getManufacturerRequirements().catch(() => null),
    ]);

    let userBatches: any[] = [];
    let userPreservations: any[] = [];
    let userFinishedLots: any[] = [];
    let catalogAvailableCount = 0;
    let catalogTotalCount = 56;

    if (supabase) {
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id;
      if (uid) {
        const [bRes, pRes, fRes, cRes] = await Promise.all([
          supabase.from('production_batches').select('id, status, target_kg, actual_kg').eq('owner_id', uid),
          supabase.from('new_preservation_records').select('id, batch_id, maturation_status').eq('manufacturer_id', uid),
          supabase
            .from('finished_inventory_lots')
            .select('id, accepted_jars, sold_jars, reserved_jars')
            .eq('owner_id', uid),
          supabase.from('customer_products').select('id, is_available, manual_out_of_stock'),
        ]);
        userBatches = Array.isArray(bRes.data) ? bRes.data : [];
        userPreservations = Array.isArray(pRes.data) ? pRes.data : [];
        userFinishedLots = Array.isArray(fRes.data) ? fRes.data : [];
        if (Array.isArray(cRes.data) && cRes.data.length > 0) {
          catalogTotalCount = cRes.data.length;
          catalogAvailableCount = cRes.data.filter(
            (p: any) => p.is_available !== false && !p.manual_out_of_stock
          ).length;
        }
      }
    }

    const kpis = analyticsRes?.ok && analyticsRes.dashboard ? analyticsRes.dashboard.kpis : null;
    const rawReqs = reqRes?.ok && Array.isArray(reqRes.requirements) ? reqRes.requirements : [];
    const openReqs = rawReqs.filter((r) => r.status === 'pending').length;
    const acceptedReqs = rawReqs.filter(
      (r) => r.status === 'confirmed' || r.status === 'fulfilled'
    ).length;

    const awaitingReceivingCount = receivingQueue.filter(
      (o) => o.canInspectAndReceive || o.canConfirmArrival || o.canConfirmPo
    ).length;
    const receivedOrdersCount = receivingQueue.filter((o) => {
      const st = String(o.status || '').toUpperCase();
      return st === 'RECEIVED' || st === 'COMPLETED' || Number(o.acceptedQuantity ?? 0) > 0;
    }).length;

    // Classify production batches cleanly
    let activeBatchesCount = 0;
    let completedBatchesCount = 0;
    let preservingCount = 0;
    let readyForQaCount = 0;
    let releasedCount = 0;
    let plannedKg = 0;
    let actualKg = 0;

    for (const b of userBatches) {
      const st = String(b.status || '').toUpperCase();
      plannedKg += Number(b.target_kg || 0);
      actualKg += Number(b.actual_kg || 0);
      if (st === 'RELEASED') releasedCount += 1;
      else if (st === 'READY_FOR_QA') readyForQaCount += 1;
      else if (st === 'PRESERVING') preservingCount += 1;
      else if (st === 'PRODUCTION COMPLETED' || st === 'COMPLETED') completedBatchesCount += 1;
      else activeBatchesCount += 1;
    }

    // Also include standalone preservation records in progress
    const activePresRecords = userPreservations.filter(
      (p) => String(p.maturation_status || '') === 'In Progress'
    ).length;
    preservingCount = Math.max(preservingCount, activePresRecords);

    const finishedSaleableJars = userFinishedLots.reduce(
      (sum, l) =>
        sum +
        Math.max(0, Number(l.accepted_jars ?? 0) - Number(l.sold_jars ?? 0) - Number(l.reserved_jars ?? 0)),
      0
    );

    const rawAvailableKg = kpis?.rawInventory.availableKg ?? 0;
    const rawReservedKg = kpis?.rawInventory.reservedKg ?? 0;
    const rawTotalAcceptedKg = kpis?.rawInventory.totalAcceptedKg ?? 0;
    const rawLotsCount =
      analyticsRes?.ok && analyticsRes.dashboard
        ? analyticsRes.dashboard.rawInventory.rows.length
        : 0;
    const finishedSaleableKg = kpis?.finishedGoods.saleableStockKg ?? Number((finishedSaleableJars * 0.5).toFixed(1));

    return computeManufacturerWorkflowState(
      {
        openRequirementsCount: openReqs,
        acceptedRequirementsCount: acceptedReqs,
        totalPurchaseOrdersCount: Math.max(
          receivingQueue.filter((o) => o.hasPurchaseOrder).length,
          kpis?.procurement.activeOrderCount ?? 0
        ),
        awaitingReceivingCount,
        receivedOrdersCount,
        rawAvailableKg,
        rawReservedKg,
        rawTotalAcceptedKg,
        rawLotsCount,
        lowStockIngredientCount: kpis?.rawInventory.lowStockIngredientCount ?? 0,
        verifiedBatchesCount: verifiedBatches.length,
        activeProductionBatchesCount: activeBatchesCount,
        completedProductionBatchesCount: completedBatchesCount,
        preservingBatchesCount: preservingCount,
        readyForQaCount,
        releasedBatchesCount: releasedCount,
        finishedSaleableJars,
        finishedSaleableKg,
        availableCatalogProductsCount:
          kpis?.finishedGoods != null
            ? Math.max(0, kpis.finishedGoods.totalCatalogProducts - kpis.finishedGoods.outOfStockProductCount)
            : catalogAvailableCount,
        totalCatalogProductsCount: kpis?.finishedGoods.totalCatalogProducts ?? catalogTotalCount,
        actualProductionOutputKg: kpis?.production.actualProductionOutputKg ?? actualKg,
        plannedProductionKg: kpis?.production.plannedProductionKg ?? plannedKg,
      },
      'supabase'
    );
  } catch {
    return computeManufacturerWorkflowState(
      {
        openRequirementsCount: 0,
        acceptedRequirementsCount: 0,
        totalPurchaseOrdersCount: 0,
        awaitingReceivingCount: 0,
        receivedOrdersCount: 0,
        rawAvailableKg: 0,
        rawReservedKg: 0,
        rawTotalAcceptedKg: 0,
        rawLotsCount: 0,
        lowStockIngredientCount: 0,
        verifiedBatchesCount: 0,
        activeProductionBatchesCount: 0,
        completedProductionBatchesCount: 0,
        preservingBatchesCount: 0,
        readyForQaCount: 0,
        releasedBatchesCount: 0,
        finishedSaleableJars: 0,
        finishedSaleableKg: 0,
        availableCatalogProductsCount: 0,
        totalCatalogProductsCount: 56,
        actualProductionOutputKg: 0,
        plannedProductionKg: 0,
      },
      'fallback'
    );
  }
}
