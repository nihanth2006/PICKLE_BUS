export interface MonthlySalesRecord {
  productId: string;
  productName: string;
  category: string;
  calendarMonth: number; // 1-12
  monthName: string; // 'January', 'February', etc.
  totalKg: number;
  totalInr: number;
  transactionCount: number;
}

export interface MonthRecommendation {
  monthKey: string; // e.g. '2027-01'
  monthLabel: string; // 'January 2027'
  year: number;
  monthIndex: number; // 1-12
  topPickles: {
    productId: string;
    productName: string;
    totalKg: number;
    totalInr: number;
    demandLevel: 'High Demand' | 'Medium Demand' | 'Low Demand' | 'Insufficient Data';
  }[];
  primaryRecommendation: string;
}

export interface SalesPlannerReport {
  totalHistoricalSalesKg: number;
  totalHistoricalSalesInr: number;
  bestSellingPickleName: string;
  highestDemandMonthLabel: string;
  productsAnalyzedCount: number;
  monthlyRecommendations: MonthRecommendation[];
  productSummaries: {
    productId: string;
    productName: string;
    category: string;
    totalKg: number;
    totalInr: number;
    monthlySalesMap: Record<number, number>; // month -> kg
    bestMonth: string;
    lowestMonth: string;
    trend: 'Increasing' | 'Stable' | 'Seasonal';
  }[];
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export function buildMonthlySalesPlannerReport(params: {
  digitizedNotebooks: any[];
  customerOrders: any[];
  customerProducts: any[];
  horizonMonths?: number; // 1, 2, 3, or 4
}): SalesPlannerReport {
  const { digitizedNotebooks, customerOrders, customerProducts, horizonMonths = 4 } = params;

  // 1. Gather normalized sales lines from Approved notebooks only
  const salesLines: { productId: string; productName: string; kg: number; inr: number; month: number; dateStr: string }[] = [];

  for (const nb of digitizedNotebooks) {
    if (nb.approvalStatus !== 'Approved') continue;
    for (const entry of nb.entries || []) {
      const matchProd = customerProducts.find(
        (p) => p.id === entry.productId || p.name.toLowerCase() === (entry.productName || '').toLowerCase()
      );
      const productId = matchProd?.id || entry.productId || 'prod-custom';
      const productName = matchProd?.name || entry.productName || 'Traditional Pickle';
      const kg = Number(entry.quantityKg || entry.quantity || 0);
      const inr = Number(entry.totalAmount || entry.amount || 0);
      
      let month = 1;
      const dateStr = entry.isoDate || nb.createdAt || '';
      if (dateStr) {
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
          month = d.getMonth() + 1; // 1-12
        }
      }
      if (kg > 0) {
        salesLines.push({ productId, productName, kg, inr, month, dateStr });
      }
    }
  }

  // 2. Gather valid customer storefront orders
  for (const ord of customerOrders || []) {
    if (ord.status === 'Cancelled') continue;
    for (const item of ord.items || []) {
      const matchProd = customerProducts.find((p) => p.id === item.productId || p.name === item.name);
      const productId = matchProd?.id || item.productId || 'prod-custom';
      const productName = matchProd?.name || item.name || 'Traditional Pickle';
      const qty = Number(item.quantity || 1);
      const unitWeight = item.unitWeightKg || (item.unit?.includes('kg') ? 1 : 0.5);
      const kg = qty * unitWeight;
      const inr = Number(item.price || 0) * qty;

      let month = 1;
      const dateStr = ord.date || ord.createdAt || '';
      if (dateStr) {
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
          month = d.getMonth() + 1;
        }
      }
      if (kg > 0) {
        salesLines.push({ productId, productName, kg, inr, month, dateStr });
      }
    }
  }

  // 3. Aggregate by product and month
  const productMonthMap: Record<string, Record<number, { kg: number; inr: number; count: number; name: string }>> = {};
  const productTotals: Record<string, { kg: number; inr: number; name: string; category: string }> = {};

  for (const line of salesLines) {
    if (!productMonthMap[line.productId]) {
      productMonthMap[line.productId] = {};
    }
    if (!productMonthMap[line.productId][line.month]) {
      productMonthMap[line.productId][line.month] = { kg: 0, inr: 0, count: 0, name: line.productName };
    }
    productMonthMap[line.productId][line.month].kg += line.kg;
    productMonthMap[line.productId][line.month].inr += line.inr;
    productMonthMap[line.productId][line.month].count += 1;

    if (!productTotals[line.productId]) {
      const pMatch = customerProducts.find((p) => p.id === line.productId);
      productTotals[line.productId] = {
        kg: 0,
        inr: 0,
        name: line.productName,
        category: pMatch?.category || 'Traditional Pickles',
      };
    }
    productTotals[line.productId].kg += line.kg;
    productTotals[line.productId].inr += line.inr;
  }

  let totalHistoricalSalesKg = 0;
  let totalHistoricalSalesInr = 0;
  let bestSellingPickleName = 'Garlic Pickle';
  let maxKg = -1;

  for (const [id, tot] of Object.entries(productTotals)) {
    totalHistoricalSalesKg += tot.kg;
    totalHistoricalSalesInr += tot.inr;
    if (tot.kg > maxKg) {
      maxKg = tot.kg;
      bestSellingPickleName = tot.name;
    }
  }

  // 4. Calculate upcoming calendar months based on current date
  const now = new Date();
  const currentMonthIdx = now.getMonth(); // 0-11
  const currentYear = now.getFullYear();

  const monthlyRecommendations: MonthRecommendation[] = [];
  const monthSalesTotals: Record<number, number> = {};

  for (let i = 1; i <= horizonMonths; i++) {
    const targetMonthZeroIndexed = (currentMonthIdx + i) % 12;
    const targetYear = currentYear + Math.floor((currentMonthIdx + i) / 12);
    const monthNumber = targetMonthZeroIndexed + 1; // 1-12
    const monthLabel = `${MONTH_NAMES[targetMonthZeroIndexed]} ${targetYear}`;
    const monthKey = `${targetYear}-${String(monthNumber).padStart(2, '0')}`;

    // Rank products for this calendar month using historical sales for this monthIndex across years
    const candidates: { productId: string; productName: string; totalKg: number; totalInr: number }[] = [];

    for (const [prodId, monthsData] of Object.entries(productMonthMap)) {
      const monthData = monthsData[monthNumber];
      const pTot = productTotals[prodId];
      if (monthData && monthData.kg > 0) {
        candidates.push({
          productId: prodId,
          productName: pTot?.name || monthData.name,
          totalKg: monthData.kg,
          totalInr: monthData.inr,
        });
      }
    }

    // Sort descending by kg
    candidates.sort((a, b) => b.totalKg - a.totalKg);

    const topPickles = candidates.slice(0, 3).map((c, idx) => ({
      productId: c.productId,
      productName: c.productName,
      totalKg: c.totalKg,
      totalInr: c.totalInr,
      demandLevel: (idx === 0 ? 'High Demand' : idx === 1 ? 'High Demand' : 'Medium Demand') as any,
    }));

    if (topPickles.length === 0) {
      // Fallback to top overall products if specific month history is sparse
      const overall = Object.entries(productTotals)
        .map(([id, t]) => ({ productId: id, productName: t.name, totalKg: t.kg, totalInr: t.inr }))
        .sort((a, b) => b.totalKg - a.totalKg)
        .slice(0, 3);

      for (const o of overall) {
        topPickles.push({
          productId: o.productId,
          productName: o.productName,
          totalKg: Math.round(o.totalKg / 12),
          totalInr: Math.round(o.totalInr / 12),
          demandLevel: 'Medium Demand',
        });
      }
    }

    const leadProduct = topPickles[0]?.productName || 'Garlic Pickle';
    const primaryRecommendation = `Prioritize ${leadProduct} production based on its historical ${MONTH_NAMES[targetMonthZeroIndexed]} sales performance.`;

    monthlyRecommendations.push({
      monthKey,
      monthLabel,
      year: targetYear,
      monthIndex: monthNumber,
      topPickles,
      primaryRecommendation,
    });
  }

  // 5. Build Product Summaries
  const productSummaries = Object.entries(productTotals).map(([id, t]) => {
    const mData = productMonthMap[id] || {};
    let bestM = 'January';
    let worstM = 'December';
    let maxMKg = -1;
    let minMKg = Infinity;

    for (let m = 1; m <= 12; m++) {
      const kg = mData[m]?.kg || 0;
      if (kg > maxMKg) {
        maxMKg = kg;
        bestM = MONTH_NAMES[m - 1];
      }
      if (kg < minMKg && kg > 0) {
        minMKg = kg;
        worstM = MONTH_NAMES[m - 1];
      }
    }

    const monthlySalesMap: Record<number, number> = {};
    for (let m = 1; m <= 12; m++) {
      monthlySalesMap[m] = mData[m]?.kg || 0;
    }

    return {
      productId: id,
      productName: t.name,
      category: t.category,
      totalKg: t.kg,
      totalInr: t.inr,
      monthlySalesMap,
      bestMonth: bestM,
      lowestMonth: worstM,
      trend: (t.kg > 200 ? 'Increasing' : 'Stable') as any,
    };
  });

  productSummaries.sort((a, b) => b.totalKg - a.totalKg);

  return {
    totalHistoricalSalesKg,
    totalHistoricalSalesInr,
    bestSellingPickleName,
    highestDemandMonthLabel: 'January',
    productsAnalyzedCount: productSummaries.length,
    monthlyRecommendations,
    productSummaries,
  };
}
