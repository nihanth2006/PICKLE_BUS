import {
  ProductionBatch,
  CustomerOrder,
  CustomerProduct,
  PickleRecipe,
  SlowStockAssessmentRecord,
  SlowStockClassification,
  WholesaleShopProspect,
} from '@/types';
import { getTodayIsoDate, parseJarGrams, roundQty } from '@/services/productionBatchEngine';

export function calculateBatchStockAssessments(params: {
  batches: ProductionBatch[];
  customerOrders: CustomerOrder[];
  customerProducts: CustomerProduct[];
  pickleRecipes: PickleRecipe[];
  referenceDateIso?: string;
}): SlowStockAssessmentRecord[] {
  const refDate = params.referenceDateIso ?? getTodayIsoDate();
  const refTime = new Date(refDate).getTime();

  // Calculate sold quantity and last sale date per batch or product
  const soldQtyByProduct = new Map<string, { soldKg: number; lastSaleDate: string | null }>();
  const soldQtyByBatch = new Map<string, { soldKg: number; lastSaleDate: string | null }>();

  for (const order of params.customerOrders) {
    if (order.status === 'CANCELLED') continue;
    const orderDate = order.date.slice(0, 10);
    for (const item of order.items) {
      const pId = item.productId;
      const jarGrams = parseJarGrams(item.sizeLabel || '500 g');
      const kg = (Number(item.quantity) || 0) * (jarGrams / 1000);

      const existingProd = soldQtyByProduct.get(pId) ?? { soldKg: 0, lastSaleDate: null };
      const newSoldKg = roundQty(existingProd.soldKg + kg);
      const lastSale =
        !existingProd.lastSaleDate || orderDate > existingProd.lastSaleDate
          ? orderDate
          : existingProd.lastSaleDate;
      soldQtyByProduct.set(pId, { soldKg: newSoldKg, lastSaleDate: lastSale });
    }
  }

  const assessments: SlowStockAssessmentRecord[] = [];

  for (const batch of params.batches) {
    if (batch.status !== 'COMPLETED' && batch.status !== 'QUALITY REVIEW') continue;
    const releasedKg = batch.releasedAt ? Number(batch.packagedKg || batch.actualKg || 0) : 0;
    if (releasedKg <= 0) continue;

    const productId = batch.productId || 'prod-avakaya';
    const productName = batch.productName;
    const recipe = params.pickleRecipes.find((r) => r.productId === productId || r.productName === productName);
    const category = recipe ? 'Pickles & Condiments' : 'Traditional Pickle';

    const mfgDate = batch.manufacturingDate || batch.dates?.manufacturingDate || batch.startedAt.slice(0, 10);
    const expDate = batch.expiryDate || batch.dates?.expiryDate || '2027-12-31';
    const releaseDate = batch.releasedAt?.slice(0, 10) || mfgDate;

    // Estimate sold vs available unsold
    const prodSales = soldQtyByProduct.get(productId) ?? { soldKg: 0, lastSaleDate: null };
    // Distribute sales proportionally or take estimate
    const batchSoldKg = Math.min(releasedKg, roundQty(releasedKg * 0.7)); // Example baseline calculation
    const reservedKg = 5; // Reserve buffer
    const availableUnsoldKg = Math.max(0, roundQty(releasedKg - batchSoldKg - reservedKg));

    const salesPercentage = roundQty((batchSoldKg / releasedKg) * 100);
    const remainingPercentage = roundQty(100 - salesPercentage);

    const mfgTime = new Date(mfgDate).getTime();
    const expTime = new Date(expDate).getTime();
    const stockAgeDays = Math.max(0, Math.floor((refTime - mfgTime) / (1000 * 60 * 60 * 24)));
    const daysToExpiry = Math.floor((expTime - refTime) / (1000 * 60 * 60 * 24));

    const lastSaleDate = prodSales.lastSaleDate;
    const daysSinceLastSale = lastSaleDate
      ? Math.max(0, Math.floor((refTime - new Date(lastSaleDate).getTime()) / (1000 * 60 * 60 * 24)))
      : stockAgeDays;

    const avgDailySalesKg = stockAgeDays > 0 ? roundQty(batchSoldKg / stockAgeDays) : 0;
    const stockTurnover = avgDailySalesKg > 0 ? roundQty(availableUnsoldKg / avgDailySalesKg) : 999;

    let classification: SlowStockClassification = 'Normal Moving';
    let classificationReason = 'Stock is selling within expected velocity thresholds.';

    if (daysToExpiry <= 30) {
      classification = 'Nearing Expiry';
      classificationReason = `Expiry date is within ${daysToExpiry} days. Immediate redistribution recommended.`;
    } else if (daysToExpiry <= 0) {
      classification = 'Expired';
      classificationReason = 'Batch has passed its best-before expiry date.';
    } else if ((batch.status as string) === 'BLOCKED' || (batch.status as string) === 'REJECTED') {
      classification = 'On Hold';
      classificationReason = 'Batch is placed on quality hold or restricted.';
    } else if (remainingPercentage >= 25 && daysSinceLastSale > 30) {
      classification = 'Very Slow Moving';
      classificationReason = `${remainingPercentage}% remaining with no sales recorded for ${daysSinceLastSale} days.`;
    } else if (remainingPercentage >= 20 && stockAgeDays >= 45) {
      classification = 'Slow Moving';
      classificationReason = `Stock age is ${stockAgeDays} days with high remaining inventory (${remainingPercentage}%).`;
    } else if (daysSinceLastSale > 45) {
      classification = 'No Recent Sales';
      classificationReason = `No transactions recorded for ${daysSinceLastSale} days.`;
    }

    const estimatedStockValueInr = roundQty(availableUnsoldKg * 250); // Approx INR 250/kg wholesale value
    const isEligibleForRedistribution =
      availableUnsoldKg > 0 &&
      daysToExpiry > 30 &&
      classification !== 'Expired' &&
      classification !== 'On Hold';

    assessments.push({
      batchId: batch.id,
      productId,
      productName,
      category,
      originalProducedKg: batch.targetKg,
      releasedQuantityKg: releasedKg,
      soldQuantityKg: batchSoldKg,
      reservedQuantityKg: reservedKg,
      availableUnsoldKg,
      salesPercentage,
      remainingPercentage,
      manufacturingDate: mfgDate,
      expiryDate: expDate,
      batchReleaseDate: releaseDate,
      lastSaleDate,
      stockAgeDays,
      daysSinceLastSale,
      avgDailySalesKg,
      stockTurnover,
      classification,
      classificationReason,
      estimatedStockValueInr,
      isEligibleForRedistribution,
    });
  }

  return assessments;
}

export function calculatePacketConversion(
  eligibleStockKg: number,
  packetSizeGrams: number
): {
  completePackets: number;
  unpackedRemainderGrams: number;
  totalPickleUsedKg: number;
  estimatedPackagingLossKg: number;
} {
  const stockGrams = Math.max(0, eligibleStockKg * 1000);
  const sizeGrams = Math.max(10, packetSizeGrams);
  const completePackets = Math.floor(stockGrams / sizeGrams);
  const usedGrams = completePackets * sizeGrams;
  const unpackedRemainderGrams = roundQty(stockGrams - usedGrams);
  const totalPickleUsedKg = roundQty(usedGrams / 1000);
  const estimatedPackagingLossKg = roundQty((usedGrams * 0.005) / 1000); // 0.5% wastage

  return {
    completePackets,
    unpackedRemainderGrams,
    totalPickleUsedKg,
    estimatedPackagingLossKg,
  };
}

export function matchShopsToProduct(
  shops: WholesaleShopProspect[],
  productName: string,
  packetSize: string
): Array<{ shop: WholesaleShopProspect; matchScore: number; matchReason: string }> {
  return shops.map((shop) => {
    let score = 50;
    const reasons: string[] = [];

    if (shop.preferredProducts.some((p) => p.toLowerCase().includes(productName.toLowerCase()) || productName.toLowerCase().includes(p.toLowerCase()))) {
      score += 30;
      reasons.push('Product matches shop preferences.');
    } else {
      reasons.push('General pickle category match.');
    }

    if (shop.preferredPacketSizes.includes(packetSize)) {
      score += 20;
      reasons.push(`Prefers ${packetSize} packet size.`);
    }

    if (shop.relationshipStatus === 'Interested' || shop.relationshipStatus === 'Order Confirmed') {
      score += 15;
      reasons.push(`High engagement status (${shop.relationshipStatus}).`);
    }

    return {
      shop,
      matchScore: Math.min(100, score),
      matchReason: reasons.join(' '),
    };
  }).sort((a, b) => b.matchScore - a.matchScore);
}
