import { supabase } from '@/lib/supabase';

export interface PoLifecycleStage {
  id: string;
  title: string;
  description: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED' | 'ON_HOLD';
  quantityLabel?: string;
  timestamp?: string;
  referenceId?: string;
  actionLabel?: string;
  actionRoute?: string;
}

export interface PoLifecycleDetails {
  po: any;
  stages: PoLifecycleStage[];
  requirement?: any;
  receipts: any[];
  inventoryLots: any[];
  productionBatches: any[];
  finishedLots: any[];
}

export const newPurchaseOrderLifecycleService = {
  async getPoLifecycle(poId: string): Promise<PoLifecycleDetails | null> {
    if (!supabase) return null;
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const callerId = userRes.user?.id;
      if (!callerId) return null;

      // 1. Fetch Purchase Order strictly scoped to participant
      const { data: poRow, error: poErr } = await supabase
        .from('purchase_orders')
        .select('*')
        .eq('id', poId)
        .maybeSingle();

      if (poErr || !poRow) return null;
      if (
        String(poRow.manufacturer_id) !== callerId &&
        String(poRow.supplier_user_id ?? '') !== callerId &&
        String(poRow.fpo_id ?? '') !== callerId
      ) {
        return null;
      }

      const ingredientName = String(poRow.ingredient_name ?? poRow.raw_material ?? 'Raw Material');
      const orderedQty = Number(poRow.accepted_quantity_ordered ?? poRow.quantity_ordered ?? poRow.quantity ?? 0);
      const poReceivedQty = Number(poRow.quantity_received ?? poRow.received_quantity ?? 0);
      const poAcceptedQty = Number(poRow.quantity_accepted ?? poRow.accepted_quantity ?? 0);
      const poRejectedQty = Number(poRow.quantity_rejected ?? poRow.rejected_quantity ?? 0);

      const po: any = {
        id: poRow.id,
        ownerId: poRow.manufacturer_id,
        fpoId: poRow.supplier_user_id ?? poRow.fpo_id,
        fpoName: poRow.fpo_name || 'Verified Supplier',
        requestId: poRow.request_id || poRow.source_requirement_id,
        ingredientId: poRow.ingredient_id,
        manufacturerName: poRow.manufacturer_name || 'Manufacturer Partner',
        address: poRow.delivery_address || 'Plant Warehouse',
        createdDate: poRow.created_at ? poRow.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
        deliveryBy: poRow.expected_delivery_date || poRow.delivery_by || '',
        ingredientName,
        grade: poRow.quality_grade || 'Grade A',
        lotId: poRow.lot_id || '',
        quantityKg: orderedQty,
        unit: poRow.unit || 'kg',
        pricePerKg: Number(poRow.agreed_price_per_unit ?? poRow.price_per_unit ?? 0),
        deliveryCharge: Number(poRow.delivery_charge ?? 0),
        totalValue: Number(poRow.total_value ?? 0),
        paymentTerms: poRow.payment_terms || 'Net 30',
        status: poRow.status,
        image: '',
        receivedQuantity: poReceivedQty,
        acceptedQuantity: poAcceptedQty,
        rejectedQuantity: poRejectedQty,
        materialReceivingStatus: poRow.material_receiving_status ?? poRow.status ?? 'Awaiting Inspection',
        storageLocation: poRow.storage_location ?? 'Main Raw Material Store',
        supplierLotNumber: poRow.supplier_lot_number ?? undefined,
        expiryDate: poRow.expiry_date ?? undefined,
        receivedBy: poRow.received_by ?? undefined,
      };

      // 2. Fetch linked requirement if request_id exists
      let requirement: any = null;
      if (po.requestId) {
        const { data: reqData } = await supabase
          .from('new_manufacturer_requirements')
          .select('*')
          .eq('id', po.requestId)
          .maybeSingle();
        requirement = reqData;
      }

      // 3. Fetch Material Receipts for this PO
      const { data: receipts } = await supabase
        .from('new_material_receipts')
        .select('*')
        .eq('purchase_order_id', poId)
        .eq('manufacturer_id', po.ownerId);

      const receiptList = receipts ?? [];
      const totalAccepted = Math.max(
        poAcceptedQty,
        receiptList.reduce((acc, r) => acc + Number(r.accepted_quantity || 0), 0)
      );
      const totalReceived = Math.max(
        poReceivedQty,
        receiptList.reduce((acc, r) => acc + Number(r.received_quantity || 0), 0)
      );

      // 4. Fetch Raw Material Inventory Lots scoped strictly to owner
      const { data: invLots } = await supabase
        .from('manufacturer_inventory_lots')
        .select('*')
        .eq('owner_id', po.ownerId)
        .ilike('material_name', ingredientName);

      const inventoryLotList = invLots ?? [];
      const hasAcceptedInventory = totalAccepted > 0 || inventoryLotList.length > 0;

      // 5. Fetch Production Batches & Preservation scoped strictly to owner_id
      const [batchesRes, presRes, finLotsRes] = await Promise.all([
        supabase.from('production_batches').select('*').eq('owner_id', po.ownerId),
        supabase.from('new_preservation_records').select('*').eq('manufacturer_id', po.ownerId),
        supabase.from('finished_inventory_lots').select('*').eq('owner_id', po.ownerId),
      ]);

      const batchList = batchesRes.data ?? [];
      const presList = presRes.data ?? [];
      const finishedLotList = finLotsRes.data ?? [];

      const matchingBatch = batchList.find((b: any) => {
        const allocs = Array.isArray(b.allocations) ? b.allocations : [];
        return (
          allocs.some((a: any) =>
            String(a.materialName || a.ingredientName || '').toLowerCase().includes(ingredientName.toLowerCase())
          ) ||
          String(b.product_name || '').toLowerCase().includes(ingredientName.toLowerCase())
        );
      });
      const matchingPres = matchingBatch
        ? presList.find((p: any) => String(p.batch_id) === String(matchingBatch.id))
        : presList[0];
      const matchingFinished = matchingBatch
        ? finishedLotList.find((f: any) => String(f.batch_id) === String(matchingBatch.id))
        : finishedLotList.find((f: any) =>
            String(f.product_name || '').toLowerCase().includes(ingredientName.toLowerCase())
          );

      const poStatusUpper = String(po.status || '').toUpperCase();
      const dispatchedDone = ['DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED'].includes(poStatusUpper);

      // 7. Construct 8 Continuous Workflow Stages with accurate routes
      const stages: PoLifecycleStage[] = [
        {
          id: 'dispatch',
          title: '1. Supplier Dispatch Tracking',
          description: dispatchedDone
            ? `Supplier dispatched shipment (Status: ${poStatusUpper}).`
            : 'Purchase order confirmed. Awaiting supplier dispatch.',
          status: dispatchedDone ? 'COMPLETED' : 'IN_PROGRESS',
          quantityLabel: `${po.quantityKg} ${po.unit}`,
          timestamp: po.createdDate,
          referenceId: po.id,
          actionLabel: 'View Purchase Orders',
          actionRoute: '/manufacturer/newPurchaseOrders',
        },
        {
          id: 'receiving',
          title: '2. Material Receiving & Inspection',
          description:
            totalReceived > 0
              ? `Delivered ${totalReceived} ${po.unit} (${totalAccepted} accepted, ${po.rejectedQuantity} rejected).`
              : poStatusUpper === 'DELIVERED'
              ? 'Shipment delivered. Ready for physical receiving & inspection.'
              : 'Awaiting physical delivery before warehouse inspection.',
          status:
            poStatusUpper === 'RECEIVED' || poStatusUpper === 'COMPLETED'
              ? 'COMPLETED'
              : totalReceived > 0 || poStatusUpper === 'DELIVERED'
              ? 'IN_PROGRESS'
              : 'PENDING',
          quantityLabel: `Accepted: ${totalAccepted} / ${po.quantityKg} ${po.unit}`,
          timestamp: receiptList[0]?.created_at ? receiptList[0].created_at.slice(0, 10) : undefined,
          referenceId: receiptList[0]?.id || po.id,
          actionLabel: 'Inspect & Receive',
          actionRoute: `/manufacturer/newMaterialReceiving?poId=${poId}`,
        },
        {
          id: 'inventory',
          title: '3. Raw Material Inventory Ledger',
          description: hasAcceptedInventory
            ? `Accepted physical quantity posted to raw material stock ledger.`
            : 'Requires accepted material inspection receipt before posting to inventory.',
          status: hasAcceptedInventory ? 'COMPLETED' : 'PENDING',
          quantityLabel: `${totalAccepted} ${po.unit} Available`,
          referenceId: inventoryLotList[0]?.lot_id || 'LEDGER-PENDING',
          actionLabel: 'View Raw Inventory',
          actionRoute: '/manufacturer/newRawMaterialInventory',
        },
        {
          id: 'ready_prepare',
          title: '4. Select Pickle Recipe',
          description: hasAcceptedInventory
            ? 'Accepted raw material is available in stock for recipe selection.'
            : 'Pending sufficient accepted raw material inventory.',
          status: hasAcceptedInventory ? 'COMPLETED' : 'PENDING',
          quantityLabel: `56 Pickle Recipes`,
          actionLabel: 'Select Recipe',
          actionRoute: '/manufacturer/newRecipeManagement',
        },
        {
          id: 'production',
          title: '5. Production & Verification',
          description: matchingBatch
            ? `Production batch ${matchingBatch.id} (${matchingBatch.status}).`
            : 'Verify recipe ingredients against stock and initiate production batch.',
          status: matchingBatch
            ? matchingBatch.status === 'Production Completed'
              ? 'COMPLETED'
              : 'IN_PROGRESS'
            : 'PENDING',
          quantityLabel: matchingBatch ? `Batch Qty: ${matchingBatch.actual_kg || matchingBatch.target_kg} kg` : 'Verification Gate',
          timestamp: matchingBatch?.created_at?.slice(0, 10),
          referenceId: matchingBatch?.id,
          actionLabel: 'Production Batches',
          actionRoute: '/manufacturer/newProductionManagement',
        },
        {
          id: 'preservation',
          title: '6. Preservation & Maturation',
          description: matchingPres
            ? `Maturation status: ${matchingPres.maturation_status} at ${matchingPres.storage_location}.`
            : 'Awaiting completed production batch transfer to maturation.',
          status: matchingPres
            ? matchingPres.maturation_status === 'Ready for Quality Check' || matchingPres.maturation_status === 'Completed'
              ? 'COMPLETED'
              : 'IN_PROGRESS'
            : 'PENDING',
          quantityLabel: matchingPres ? `${matchingPres.actual_quantity_kg} kg curing` : 'Traditional Maturation',
          referenceId: matchingPres?.id,
          actionLabel: 'View Preservation',
          actionRoute: '/manufacturer/newPreservationManagement',
        },
        {
          id: 'qa_finished',
          title: '7. Quality Check & Finished Stock',
          description: matchingFinished
            ? `Quality inspection passed. Lot ${matchingFinished.lot_code} released to finished stock.`
            : 'Pending QA maturation inspection and approval.',
          status: matchingFinished ? 'COMPLETED' : 'PENDING',
          quantityLabel: matchingFinished ? `${matchingFinished.accepted_jars} jars approved` : 'Awaiting QA',
          referenceId: matchingFinished?.id,
          actionLabel: 'Quality & Finished Stock',
          actionRoute: '/manufacturer/newQualityFinishedStock',
        },
        {
          id: 'customer_stock',
          title: '8. Customer Explore Stock Update',
          description: matchingFinished?.published_to_shop
            ? 'Customer marketplace catalog updated with released saleable stock.'
            : 'Pending finished goods release to Customer Explore.',
          status: matchingFinished?.published_to_shop ? 'COMPLETED' : 'PENDING',
          quantityLabel: 'Live Customer Shop',
          actionLabel: 'Customer Explore Stock',
          actionRoute: '/manufacturer/newCustomerExploreStock',
        },
      ];

      return {
        po,
        stages,
        requirement,
        receipts: receiptList,
        inventoryLots: inventoryLotList,
        productionBatches: batchList,
        finishedLots: finishedLotList,
      };
    } catch {
      return null;
    }
  },
};
