import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyManualCategorySelection,
  buildLocationComparison,
  canAccessPrivateConversation,
  computeStockLeft,
  computeSupplierDashboardMetrics,
  filterAndSortHubIngredients,
  getIngredientUnitMeta,
  INGREDIENT_CATEGORIES,
  isLiquidIngredientCategory,
  resolveCategoryOnIngredientNameChange,
  suggestIngredientCategory,
  SupplierGodown,
  SupplierHubIngredient,
  ManufacturerHubRequirement,
  validateGodownInput,
  validateIngredientInput,
  validateRequirementInput,
} from './newSupplierHubRules';

const baseGodown: SupplierGodown = {
  id: 'godown-1',
  supplierUserId: 'sup-1',
  godownName: 'Sri Lakshmi Agricultural Warehouse',
  address: 'Main Road, Industrial Area',
  city: 'Chittoor',
  state: 'Andhra Pradesh',
  postalCode: '517001',
  isActive: true,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const baseListings: SupplierHubIngredient[] = [
  {
    id: 'ing-1',
    supplierUserId: 'sup-1',
    godownId: 'godown-1',
    supplierBusinessName: 'GreenHarvest FPO',
    ingredientName: 'Raw Green Mango (Totapuri)',
    ingredientCategory: 'Fruits & Vegetables',
    totalQuantityKg: 2000,
    availableQuantityKg: 1500,
    reservedQuantityKg: 500,
    soldQuantityKg: 0,
    qualityGrade: 'Grade A',
    customQualitySpecs: 'Firm unripe skin, hand-picked',
    pricePerKg: 42,
    availableFromDate: '2026-12-10',
    godownName: 'Sri Lakshmi Agricultural Warehouse',
    godownAddress: 'Main Road, Industrial Area',
    city: 'Chittoor',
    state: 'Andhra Pradesh',
    postalCode: '517001',
    description: 'Fresh harvest ready for pickling.',
    imageUrls: [{ path: 'sup-1/product-photos/mango.jpg', url: 'https://example.com/mango.jpg' }],
    stockStatus: 'Available',
    isActive: true,
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
  },
  {
    id: 'ing-2',
    supplierUserId: 'sup-2',
    godownId: 'godown-2',
    supplierBusinessName: 'Rayalaseema Chilli Producers',
    ingredientName: 'Guntur Sannam Red Chilli',
    ingredientCategory: 'Spices & Chillies',
    totalQuantityKg: 800,
    availableQuantityKg: 800,
    reservedQuantityKg: 0,
    soldQuantityKg: 0,
    qualityGrade: 'Grade A',
    customQualitySpecs: 'Sun-dried < 9% moisture',
    pricePerKg: 195,
    availableFromDate: '2026-12-11',
    godownName: 'Mirchi Yard Cold Storage',
    godownAddress: 'NH-16 Spice Park',
    city: 'Guntur',
    state: 'Andhra Pradesh',
    postalCode: '522001',
    description: 'Stemless bright red chillies.',
    imageUrls: [],
    stockStatus: 'Available',
    isActive: true,
    createdAt: '2026-12-07T10:00:00Z',
    updatedAt: '2026-12-07T10:00:00Z',
  },
  {
    id: 'ing-3',
    supplierUserId: 'sup-2',
    godownId: 'godown-3',
    supplierBusinessName: 'Rayalaseema Chilli Producers',
    ingredientName: 'Raw Green Mango (Avakaya)',
    ingredientCategory: 'Fruits & Vegetables',
    totalQuantityKg: 1200,
    availableQuantityKg: 0,
    reservedQuantityKg: 0,
    soldQuantityKg: 1200,
    qualityGrade: 'Grade B',
    customQualitySpecs: '',
    pricePerKg: 38,
    availableFromDate: '2026-12-01',
    godownName: 'Warangal Agro Shed',
    godownAddress: 'Plot 42 Market Yard',
    city: 'Warangal',
    state: 'Telangana',
    postalCode: '506002',
    description: 'Sold out stock.',
    imageUrls: [],
    stockStatus: 'Sold Out',
    isActive: true,
    createdAt: '2026-12-02T10:00:00Z',
    updatedAt: '2026-12-02T10:00:00Z',
  },
];

describe('Supplier Hub Validation & Rules', () => {
  it('requires mandatory City and State for godowns', () => {
    const missingCity = validateGodownInput({
      godownName: 'Warehouse 1',
      address: 'Main Road',
      city: '',
      state: 'Andhra Pradesh',
    });
    assert.equal(missingCity.ok, false);

    const missingState = validateGodownInput({
      godownName: 'Warehouse 1',
      address: 'Main Road',
      city: 'Chittoor',
      state: '',
    });
    assert.equal(missingState.ok, false);

    const valid = validateGodownInput({
      godownName: 'Sri Lakshmi Agricultural Warehouse',
      address: 'Main Road, Industrial Area',
      city: 'Chittoor',
      state: 'Andhra Pradesh',
      postalCode: '517001',
    });
    assert.equal(valid.ok, true);
  });

  it('validates all 15 ingredient fields and allows optional negotiable price', () => {
    const res = validateIngredientInput({
      ingredientName: 'Raw Mango',
      ingredientCategory: 'Fruits & Vegetables',
      availableQuantityKg: 1200,
      qualityGrade: 'Grade A',
      customQualitySpecs: 'Uniform size',
      pricePerKg: null,
      availableFromDate: '2026-12-12',
      godownName: 'Chittoor Hub',
      godownAddress: 'Plot 12, Industrial Estate',
      city: 'Chittoor',
      state: 'Andhra Pradesh',
      stockStatus: 'Available',
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.pricePerKg, null);
      assert.equal(res.data.stockStatus, 'Available');
    }

    const soldOutAuto = validateIngredientInput({
      ingredientName: 'Raw Mango',
      ingredientCategory: 'Fruits & Vegetables',
      availableQuantityKg: 0,
      qualityGrade: 'Grade A',
      availableFromDate: '2026-12-12',
      godownName: 'Chittoor Hub',
      godownAddress: 'Plot 12, Industrial Estate',
      city: 'Chittoor',
      state: 'Andhra Pradesh',
      stockStatus: 'Available',
    });
    assert.equal(soldOutAuto.ok, true);
    if (soldOutAuto.ok) {
      assert.equal(soldOutAuto.data.stockStatus, 'Sold Out');
    }
  });

  it('blocks requirement when qty exceeds available or listing is Sold Out', () => {
    const tooMuch = validateRequirementInput(
      {
        ingredientListingId: 'ing-1',
        requiredQuantityKg: 2000,
        desiredPurchaseDate: '2026-12-14',
        desiredDeliveryDate: '2026-12-16',
        manufacturerDeliveryLocation: 'Hyderabad Plant',
      },
      baseListings[0]
    );
    assert.equal(tooMuch.ok, false);

    const soldOutAttempt = validateRequirementInput(
      {
        ingredientListingId: 'ing-3',
        requiredQuantityKg: 100,
        desiredPurchaseDate: '2026-12-14',
        desiredDeliveryDate: '2026-12-16',
        manufacturerDeliveryLocation: 'Hyderabad Plant',
      },
      baseListings[2]
    );
    assert.equal(soldOutAttempt.ok, false);

    const validReq = validateRequirementInput(
      {
        ingredientListingId: 'ing-1',
        requiredQuantityKg: 300,
        desiredPurchaseDate: '2026-12-14',
        desiredDeliveryDate: '2026-12-16',
        manufacturerDeliveryLocation: 'Jeedimetla Plant, Hyderabad',
      },
      baseListings[0]
    );
    assert.equal(validReq.ok, true);
  });

  it('filters by City, State, combined City+State, minimum qty, and sorts accurately', () => {
    const byCity = filterAndSortHubIngredients(baseListings, { city: 'Chittoor' });
    assert.equal(byCity.length, 1);
    assert.equal(byCity[0].id, 'ing-1');

    const byState = filterAndSortHubIngredients(baseListings, { state: 'Andhra Pradesh' });
    assert.equal(byState.length, 2);

    const byCombined = filterAndSortHubIngredients(baseListings, {
      city: 'Guntur',
      state: 'Andhra Pradesh',
    });
    assert.equal(byCombined.length, 1);
    assert.equal(byCombined[0].id, 'ing-2');

    const sortedLowest = filterAndSortHubIngredients(baseListings, {
      includeSoldOut: false,
      sortBy: 'lowest_price',
    });
    assert.deepEqual(
      sortedLowest.map((i) => i.id),
      ['ing-1', 'ing-2']
    );

    const comparison = buildLocationComparison(baseListings);
    assert.equal(comparison.length, 2);
    assert.equal(comparison[0].city, 'Chittoor');
    assert.equal(comparison[0].totalAvailableKg, 1500);
  });

  it('computes Supplier dashboard metrics cleanly', () => {
    const reqs: ManufacturerHubRequirement[] = [
      {
        id: 'req-1',
        manufacturerUserId: 'mfg-1',
        manufacturerBusinessName: 'HEMAVATHI STORES',
        supplierUserId: 'sup-1',
        ingredientListingId: 'ing-1',
        ingredientName: 'Raw Green Mango (Totapuri)',
        requiredQuantityKg: 300,
        requiredQualityGrade: 'Grade A',
        desiredPurchaseDate: '2026-12-15',
        desiredDeliveryDate: '2026-12-18',
        manufacturerDeliveryLocation: 'Hyderabad',
        additionalRequirements: '',
        godownName: 'Sri Lakshmi Agricultural Warehouse',
        supplierCity: 'Chittoor',
        supplierState: 'Andhra Pradesh',
        status: 'pending',
        supplierResponseNote: '',
        createdAt: '2026-12-09T00:00:00Z',
        updatedAt: '2026-12-09T00:00:00Z',
      },
    ];
    const kpis = computeSupplierDashboardMetrics([baseGodown], baseListings, reqs);
    assert.equal(kpis.activeListingsCount, 2);
    assert.equal(kpis.totalAvailableKg, 2300);
    assert.equal(kpis.reservedStockKg, 500);
    assert.equal(kpis.soldOutCount, 1);
    assert.equal(kpis.incomingEnquiriesCount, 1);
    assert.equal(kpis.activeGodownsCount, 1);
  });

  it('enforces strict participant access for private Business Chat', () => {
    const conv = { manufacturerUserId: 'mfg-a', supplierUserId: 'sup-a' };
    assert.equal(canAccessPrivateConversation(conv, 'mfg-a'), true);
    assert.equal(canAccessPrivateConversation(conv, 'sup-a'), true);
    assert.equal(canAccessPrivateConversation(conv, 'mfg-b'), false);
    assert.equal(canAccessPrivateConversation(conv, 'sup-b'), false);
    assert.equal(canAccessPrivateConversation(conv, ''), false);
  });

  it('uses Liters measurement unit for Oils & Mediums and KG for solid categories', () => {
    assert.equal(isLiquidIngredientCategory('Oils & Mediums'), true);
    assert.equal(isLiquidIngredientCategory('Fruits & Vegetables'), false);
    assert.equal(isLiquidIngredientCategory('Spices & Chillies'), false);

    const oilMeta = getIngredientUnitMeta('Oils & Mediums');
    assert.equal(oilMeta.unit, 'Liters');
    assert.equal(oilMeta.shortUnit, 'L');
    assert.equal(oilMeta.singularLabel, 'Liter');
    assert.equal(oilMeta.pluralLabel, 'Liters');

    const solidMeta = getIngredientUnitMeta('Fruits & Vegetables');
    assert.equal(solidMeta.unit, 'KG');
    assert.equal(solidMeta.shortUnit, 'kg');

    const invalidOilQty = validateIngredientInput({
      ingredientName: 'Cold-Pressed Sesame Oil',
      ingredientCategory: 'Oils & Mediums',
      availableQuantityKg: -5,
      qualityGrade: 'Grade A',
      availableFromDate: '2026-12-12',
      godownName: 'Guntur Oil Mill',
      godownAddress: 'Plot 5, Mill Road',
      city: 'Guntur',
      state: 'Andhra Pradesh',
      stockStatus: 'Available',
    });
    assert.equal(invalidOilQty.ok, false);
    if (!invalidOilQty.ok) {
      assert.match(invalidOilQty.error, /Liters/);
    }

    const validOil = validateIngredientInput({
      ingredientName: 'Cold-Pressed Sesame Oil',
      ingredientCategory: 'Oils & Mediums',
      availableQuantityKg: 450.5,
      qualityGrade: 'Grade A',
      pricePerKg: 210,
      availableFromDate: '2026-12-12',
      godownName: 'Guntur Oil Mill',
      godownAddress: 'Plot 5, Mill Road',
      city: 'Guntur',
      state: 'Andhra Pradesh',
      stockStatus: 'Available',
    });
    assert.equal(validOil.ok, true);
    if (validOil.ok) {
      assert.equal(validOil.data.availableQuantityKg, 450.5);
    }

    const oilReqOver = validateRequirementInput(
      {
        ingredientListingId: 'ing-oil-1',
        requiredQuantityKg: 600,
        desiredPurchaseDate: '2026-12-14',
        desiredDeliveryDate: '2026-12-16',
        manufacturerDeliveryLocation: 'Hyderabad Plant',
      },
      {
        id: 'ing-oil-1',
        ingredientCategory: 'Oils & Mediums',
        availableQuantityKg: 450,
        stockStatus: 'Available',
        isActive: true,
        qualityGrade: 'Grade A',
      }
    );
    assert.equal(oilReqOver.ok, false);
    if (!oilReqOver.ok) {
      assert.match(oilReqOver.error, /600 L/);
      assert.match(oilReqOver.error, /450 L/);
    }
  });

  it('computes Stock Left as Available - Sold (floored at 0) and enforces it in manufacturer requests', () => {
    assert.equal(computeStockLeft(5000, 4500), 500);
    assert.equal(computeStockLeft(0, 76), 0);
    assert.equal(computeStockLeft(1500, 0), 1500);
    assert.equal(computeStockLeft(100.75, 25.25), 75.5);
    assert.equal(computeStockLeft(Number.NaN, 10), 0);

    const sunflowerListing = {
      id: 'ing-sunflower',
      ingredientCategory: 'Oils & Mediums',
      availableQuantityKg: 5000,
      soldQuantityKg: 4500,
      stockStatus: 'Available' as const,
      isActive: true,
      qualityGrade: 'Grade B',
    };

    const exceedsStockLeft = validateRequirementInput(
      {
        ingredientListingId: 'ing-sunflower',
        requiredQuantityKg: 600,
        desiredPurchaseDate: '2026-12-14',
        desiredDeliveryDate: '2026-12-16',
        manufacturerDeliveryLocation: 'Hyderabad Plant',
      },
      sunflowerListing
    );
    assert.equal(exceedsStockLeft.ok, false);
    if (!exceedsStockLeft.ok) {
      assert.match(exceedsStockLeft.error, /600 L/);
      assert.match(exceedsStockLeft.error, /500 L/);
      assert.match(exceedsStockLeft.error, /stock left/i);
    }

    const withinStockLeft = validateRequirementInput(
      {
        ingredientListingId: 'ing-sunflower',
        requiredQuantityKg: 500,
        desiredPurchaseDate: '2026-12-14',
        desiredDeliveryDate: '2026-12-16',
        manufacturerDeliveryLocation: 'Hyderabad Plant',
      },
      sunflowerListing
    );
    assert.equal(withinStockLeft.ok, true);

    const depletedStock = validateRequirementInput(
      {
        ingredientListingId: 'ing-sunflower-depleted',
        requiredQuantityKg: 10,
        desiredPurchaseDate: '2026-12-14',
        desiredDeliveryDate: '2026-12-16',
        manufacturerDeliveryLocation: 'Hyderabad Plant',
      },
      {
        ...sunflowerListing,
        availableQuantityKg: 4500,
        soldQuantityKg: 4500,
      }
    );
    assert.equal(depletedStock.ok, false);
  });

  it('includes Meat & Poultry category and auto-classifies meat, seafood, fruits, spices, chillies, and oils accurately', () => {
    assert.ok(INGREDIENT_CATEGORIES.includes('Meat & Poultry'));
    assert.equal(isLiquidIngredientCategory('Meat & Poultry'), false);
    assert.equal(getIngredientUnitMeta('Meat & Poultry').unit, 'KG');

    // Meat & Poultry items
    assert.equal(suggestIngredientCategory('MUTTON'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('MUTTON PICKLE'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Mutton Pickle'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Boneless Mutton'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Chicken'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Country Chicken Pickle'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Fish'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Dry Fish'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Prawns'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Prawn Pickle'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Seafood'), 'Meat & Poultry');
    assert.equal(suggestIngredientCategory('Fresh Sea Food'), 'Meat & Poultry');

    // Fruits & Vegetables
    assert.equal(suggestIngredientCategory('Mango'), 'Fruits & Vegetables');
    assert.equal(suggestIngredientCategory('Raw Green Mango (Totapuri)'), 'Fruits & Vegetables');
    assert.equal(suggestIngredientCategory('Lemon'), 'Fruits & Vegetables');
    assert.equal(suggestIngredientCategory('Amla'), 'Fruits & Vegetables');
    assert.equal(suggestIngredientCategory('Eggplant'), 'Fruits & Vegetables');
    assert.equal(suggestIngredientCategory('Bell Pepper'), 'Fruits & Vegetables');

    // Spices & Chillies
    assert.equal(suggestIngredientCategory('Guntur Teja Chilli'), 'Spices & Chillies');
    assert.equal(suggestIngredientCategory('Green Chilli'), 'Spices & Chillies');
    assert.equal(suggestIngredientCategory('Turmeric Powder'), 'Spices & Chillies');
    assert.equal(suggestIngredientCategory('Black Pepper'), 'Spices & Chillies');

    // Oils & Mediums
    assert.equal(suggestIngredientCategory('Cold-Pressed Sesame Oil'), 'Oils & Mediums');
    assert.equal(suggestIngredientCategory('Mustard Oil'), 'Oils & Mediums');
    assert.equal(suggestIngredientCategory('Groundnut Oil'), 'Oils & Mediums');

    // Salt, Jaggery & Herbs / Pulses & Seeds
    assert.equal(suggestIngredientCategory('Rock Salt'), 'Salt, Jaggery & Herbs');
    assert.equal(suggestIngredientCategory('Curry Leaves'), 'Salt, Jaggery & Herbs');
    assert.equal(suggestIngredientCategory('Mustard Seeds'), 'Pulses & Seeds');

    // Validate saving Meat & Poultry ingredient
    const meatValidation = validateIngredientInput({
      ingredientName: 'Mutton Pickle',
      ingredientCategory: 'Meat & Poultry',
      availableQuantityKg: 250,
      qualityGrade: 'Grade A',
      pricePerKg: 780,
      availableFromDate: '2026-12-13',
      godownName: 'Hyderabad Cold Storage',
      godownAddress: 'Plot 18, Balanagar',
      city: 'Hyderabad',
      state: 'Telangana',
      stockStatus: 'Available',
    });
    assert.equal(meatValidation.ok, true);
    if (meatValidation.ok) {
      assert.equal(meatValidation.data.ingredientCategory, 'Meat & Poultry');
    }
  });

  it('updates category when ingredient name changes while respecting manual category selection', () => {
    let state = {
      category: INGREDIENT_CATEGORIES[0] as string,
      lastSuggestedCategory: null as any,
      isManualOverride: false,
    };

    state = resolveCategoryOnIngredientNameChange('Mutton Pickle', state);
    assert.equal(state.category, 'Meat & Poultry');
    assert.equal(state.isManualOverride, false);

    state = resolveCategoryOnIngredientNameChange('Mango', state);
    assert.equal(state.category, 'Fruits & Vegetables');

    state = resolveCategoryOnIngredientNameChange('Chicken', state);
    assert.equal(state.category, 'Meat & Poultry');

    // Manual override while keeping same ingredient family
    state = applyManualCategorySelection('Spices & Chillies', 'Chicken');
    assert.equal(state.category, 'Spices & Chillies');
    assert.equal(state.isManualOverride, true);

    state = resolveCategoryOnIngredientNameChange('Chicken Masala Cut', state);
    assert.equal(state.category, 'Spices & Chillies');

    // Switching to a different ingredient family updates suggestion again
    state = resolveCategoryOnIngredientNameChange('Lemon', state);
    assert.equal(state.category, 'Fruits & Vegetables');
    assert.equal(state.isManualOverride, false);

    // Clearing and re-entering resets override cleanly
    state = applyManualCategorySelection('Pulses & Seeds', 'Lemon');
    state = resolveCategoryOnIngredientNameChange('', state);
    state = resolveCategoryOnIngredientNameChange('Fish', state);
    assert.equal(state.category, 'Meat & Poultry');
  });
});
