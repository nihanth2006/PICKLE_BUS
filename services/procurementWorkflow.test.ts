import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FPO_RANKING_WEIGHTS,
  evaluateFposForRequirement,
} from './fpoRankingEngine';
import {
  computeIncomingTabCounts,
  countUnreadNotificationsForRole,
  dedupeById,
  extractMatchedListingId,
  filterIncomingRecipients,
  filterSupplyInquiries,
  mergeListingsIntoFpoInventory,
  mergeNotificationsWithProcurement,
  resolveProcurementNotificationRoute,
  selectDispatchableRankings,
  validateProcurementRequirementInput,
} from './procurementWorkflow';
import type {
  AppNotification,
  FpoMarketplaceQuote,
  FpoProductListing,
  FpoRequestRecipient,
  ProcurementNotification,
  ProcurementRequirement,
  RegisteredFpoRecord,
  SupplierIngredient,
} from '../types';

function makeRequirement(overrides: Partial<ProcurementRequirement> = {}): ProcurementRequirement {
  return {
    id: 'REQ-1001',
    manufacturerId: 'mfg-1',
    rawMaterial: 'Raw Mango',
    unit: 'kg',
    requiredQuantity: 500,
    qualityGrade: 'Totapuri · Grade A',
    maxPricePerUnit: 50,
    requiredDeliveryDate: '2099-06-15',
    deliveryAddress: 'Plot 42, Jeedimetla Industrial Area, Hyderabad',
    deliveryCityState: 'Hyderabad, Telangana',
    notes: 'Uniform raw firm pieces required',
    status: 'EVALUATED',
    ...overrides,
  };
}

function makeListing(overrides: Partial<FpoProductListing> = {}): FpoProductListing {
  return {
    id: 'lst-1',
    fpoId: 'fpo-verified',
    fpoName: 'Chittoor Mango FPO',
    rawMaterial: 'Raw Mango (Totapuri)',
    category: 'Fruit & vegetables',
    qualityGrade: 'Totapuri · Grade A',
    unit: 'kg',
    availableQuantity: 800,
    reservedQuantity: 0,
    minOrderQuantity: 100,
    pricePerUnit: 44,
    harvestAvailableDate: '2099-06-01',
    expectedDeliveryDays: 2,
    expectedDeliveryLabel: '2 days',
    pickupDeliveryLocations: ['Hyderabad', 'Telangana', 'Chittoor'],
    origin: 'Chittoor, AP',
    lotId: 'LOT-CH-01',
    description: 'Fresh orchard harvest',
    productImages: [],
    qualityCertificates: [],
    expiresAt: '2099-12-31',
    status: 'ACTIVE',
    linkedIngredientId: 'ing-lst-1',
    ...overrides,
  };
}

function makeFpo(overrides: Partial<RegisteredFpoRecord> = {}): RegisteredFpoRecord {
  return {
    id: 'fpo-verified',
    orgName: 'Chittoor Mango FPO',
    supplierType: 'Farmer Producer Organization',
    contactPerson: 'Ramesh Rao',
    email: 'chittoor@example.com',
    mobile: '9876543210',
    city: 'Chittoor',
    district: 'Chittoor',
    state: 'Andhra Pradesh',
    pinCode: '517001',
    locationLabel: 'Chittoor, Andhra Pradesh',
    serviceableLocations: ['Hyderabad', 'Telangana'],
    estimatedLeadDays: 2,
    fssaiOrRegNo: 'FSSAI-123456',
    verificationStatus: 'Verified',
    aadhaarVerified: true,
    docsVerified: true,
    description: 'Verified FPO',
    inventory: [],
    qualityRecords: [],
    shipments: [],
    quotations: [],
    ...overrides,
  };
}

test('ranking engine preserves exact 30/25/25/20 weights', () => {
  assert.equal(FPO_RANKING_WEIGHTS.quality, 30);
  assert.equal(FPO_RANKING_WEIGHTS.delivery, 25);
  assert.equal(FPO_RANKING_WEIGHTS.price, 25);
  assert.equal(FPO_RANKING_WEIGHTS.availability, 20);
  assert.equal(
    FPO_RANKING_WEIGHTS.quality +
      FPO_RANKING_WEIGHTS.delivery +
      FPO_RANKING_WEIGHTS.price +
      FPO_RANKING_WEIGHTS.availability,
    100
  );
});

test('validateProcurementRequirementInput rejects invalid inputs and accepts complete requirement', () => {
  assert.equal(
    validateProcurementRequirementInput({
      rawMaterial: '',
      requiredQuantity: 500,
      qualityGrade: 'Grade A',
      maxPricePerUnit: 45,
      requiredDeliveryDate: '2099-06-15',
      deliveryAddress: 'Jeedimetla Plant, Hyderabad',
    }).valid,
    false
  );
  assert.equal(
    validateProcurementRequirementInput({
      rawMaterial: 'Raw Mango',
      requiredQuantity: 0,
      qualityGrade: 'Grade A',
      maxPricePerUnit: 45,
      requiredDeliveryDate: '2099-06-15',
      deliveryAddress: 'Jeedimetla Plant, Hyderabad',
    }).valid,
    false
  );
  assert.equal(
    validateProcurementRequirementInput({
      rawMaterial: 'Raw Mango',
      requiredQuantity: 500,
      qualityGrade: 'Grade A',
      maxPricePerUnit: -10,
      requiredDeliveryDate: '2099-06-15',
      deliveryAddress: 'Jeedimetla Plant, Hyderabad',
    }).valid,
    false
  );
  assert.equal(
    validateProcurementRequirementInput({
      rawMaterial: 'Raw Mango',
      requiredQuantity: 500,
      qualityGrade: 'Grade A',
      maxPricePerUnit: 45,
      requiredDeliveryDate: 'not-a-date',
      deliveryAddress: 'Jeedimetla Plant, Hyderabad',
    }).valid,
    false
  );
  assert.equal(
    validateProcurementRequirementInput({
      rawMaterial: 'Raw Mango',
      requiredQuantity: 500,
      qualityGrade: 'Grade A',
      maxPricePerUnit: 45,
      requiredDeliveryDate: '2099-06-15',
      deliveryAddress: 'Hyd',
    }).valid,
    false
  );
  assert.equal(
    validateProcurementRequirementInput({
      rawMaterial: 'Raw Mango',
      requiredQuantity: 500,
      qualityGrade: 'Totapuri · Grade A',
      maxPricePerUnit: 45,
      requiredDeliveryDate: '2099-06-15',
      deliveryAddress: 'Plot 42, Jeedimetla Industrial Area, Hyderabad',
    }).valid,
    true
  );
});

test('mergeListingsIntoFpoInventory merges active listings and strips expired listings', () => {
  const existingInv: SupplierIngredient[] = [
    {
      id: 'ing-lst-expired',
      fpoId: 'fpo-1',
      name: 'Raw Mango',
      category: 'Fruit & vegetables',
      grade: 'Grade A',
      lotId: 'LOT-OLD',
      availableKg: 1000,
      reservedKg: 0,
      minOrderKg: 50,
      pricePerKg: 40,
      unit: 'kg',
      status: 'Available',
      origin: 'Chittoor',
      leadTime: '2 days',
      validUntil: '2020-01-01',
      image: '',
      description: '',
      lastUpdated: '',
    },
  ];
  const listings: FpoProductListing[] = [
    makeListing({ id: 'lst-active', linkedIngredientId: 'ing-lst-active', expiresAt: '2099-12-31' }),
    makeListing({
      id: 'lst-expired',
      linkedIngredientId: 'ing-lst-expired',
      expiresAt: '2020-01-01',
      status: 'ACTIVE',
    }),
  ];

  const merged = mergeListingsIntoFpoInventory(existingInv, listings, '2026-05-01');
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'ing-lst-active');
  assert.equal(merged[0].availableKg, 800);
});

test('dispatch eligibility includes Verified & Pending FPOs and excludes Rejected & unrelated FPOs', () => {
  const req = makeRequirement();
  const activeListing = makeListing();

  const verifiedFpo = makeFpo({
    id: 'fpo-verified',
    orgName: 'Verified Mango FPO',
    verificationStatus: 'Verified',
    docsVerified: true,
    inventory: mergeListingsIntoFpoInventory([], [activeListing], '2026-05-01'),
  });

  const pendingFpo = makeFpo({
    id: 'fpo-pending',
    orgName: 'Pending Mango FPO',
    verificationStatus: 'Pending',
    docsVerified: false,
    inventory: mergeListingsIntoFpoInventory(
      [],
      [makeListing({ id: 'lst-2', fpoId: 'fpo-pending', linkedIngredientId: 'ing-lst-2' })],
      '2026-05-01'
    ),
  });

  const rejectedFpo = makeFpo({
    id: 'fpo-rejected',
    orgName: 'Rejected Mango FPO',
    verificationStatus: 'Rejected',
    docsVerified: false,
    inventory: mergeListingsIntoFpoInventory(
      [],
      [makeListing({ id: 'lst-3', fpoId: 'fpo-rejected', linkedIngredientId: 'ing-lst-3' })],
      '2026-05-01'
    ),
  });

  const unrelatedFpo = makeFpo({
    id: 'fpo-unrelated',
    orgName: 'Unrelated Sesame Oil FPO',
    verificationStatus: 'Verified',
    docsVerified: true,
    inventory: mergeListingsIntoFpoInventory(
      [],
      [
        makeListing({
          id: 'lst-4',
          fpoId: 'fpo-unrelated',
          rawMaterial: 'Cold-Pressed Gingelly Oil',
          unit: 'L',
          linkedIngredientId: 'ing-lst-4',
        }),
      ],
      '2026-05-01'
    ),
  });

  const rankings = evaluateFposForRequirement(req, [
    verifiedFpo,
    pendingFpo,
    rejectedFpo,
    unrelatedFpo,
  ]);
  const byId = new Map(rankings.map((r) => [r.fpoId, r]));

  assert.equal(byId.get('fpo-verified')?.eligibilityStatus, 'eligible');
  assert.equal(byId.get('fpo-pending')?.eligibilityStatus, 'partially_eligible');
  assert.equal(byId.get('fpo-rejected')?.eligibilityStatus, 'ineligible');
  assert.equal(byId.get('fpo-unrelated')?.eligibilityStatus, 'ineligible');

  const dispatchable = selectDispatchableRankings(rankings);
  const dispatchIds = dispatchable.map((d) => d.fpoId).sort();
  assert.deepEqual(dispatchIds, ['fpo-pending', 'fpo-verified']);
});

test('supplier incoming tabs filter accurately, isolate by supplier user ID, and compute exact counts', () => {
  const mkRec = (id: string, fpoId: string, status: FpoRequestRecipient['status']): FpoRequestRecipient => ({
    id,
    requestId: `REQ-${id}`,
    manufacturerId: 'mfg-1',
    manufacturerName: 'Sri Lakshmi Foods',
    fpoId,
    fpoName: 'Matched FPO',
    rawMaterial: 'Raw Mango',
    qualityGrade: 'Grade A',
    requiredQuantity: 400,
    unit: 'kg',
    maxPricePerUnit: 48,
    requiredDeliveryDate: '2099-06-15',
    deliveryAddress: 'Hyderabad',
    deliveryCityState: 'Hyderabad, TS',
    notes: '',
    matchScore: 88,
    eligibilityStatus: 'eligible',
    eligibilitySummary: 'All criteria passed',
    status,
    supplierNote: '',
  });

  const recipients: FpoRequestRecipient[] = [
    mkRec('r1', 'sup-A', 'NEW'),
    mkRec('r1', 'sup-A', 'NEW'), // duplicate from reconnect
    mkRec('r2', 'sup-A', 'VIEWED'),
    mkRec('r3', 'sup-A', 'QUOTED'),
    mkRec('r4', 'sup-A', 'ACCEPTED'),
    mkRec('r5', 'sup-A', 'DECLINED'),
    mkRec('r6', 'sup-B', 'NEW'), // other supplier — must be isolated
  ];

  const inquiries: FpoMarketplaceQuote[] = [
    {
      id: 'q1',
      manufacturerId: 'mfg-1',
      manufacturerName: 'Sri Lakshmi Foods',
      fpoId: 'sup-A',
      fpoName: 'Matched FPO',
      initiatedBy: 'manufacturer',
      rawMaterial: 'Red Chilli',
      qualityGrade: 'Grade A',
      quantity: 100,
      unit: 'kg',
      deliveryCharge: 0,
      deliveryBy: '2099-06-20',
      packaging: '',
      paymentTerms: '',
      notes: '',
      status: 'REQUESTED',
    },
    {
      id: 'q2',
      manufacturerId: 'mfg-1',
      manufacturerName: 'Sri Lakshmi Foods',
      fpoId: 'sup-B',
      fpoName: 'Other FPO',
      initiatedBy: 'manufacturer',
      rawMaterial: 'Red Chilli',
      qualityGrade: 'Grade A',
      quantity: 100,
      unit: 'kg',
      deliveryCharge: 0,
      deliveryBy: '2099-06-20',
      packaging: '',
      paymentTerms: '',
      notes: '',
      status: 'REQUESTED',
    },
  ];

  const counts = computeIncomingTabCounts(recipients, inquiries, 'sup-A');
  assert.deepEqual(counts, {
    all: 6,
    new: 3, // r1 (deduped), r2 (VIEWED), q1 (REQUESTED)
    quoted: 1,
    accepted: 1,
    declined: 1,
  });

  assert.equal(filterIncomingRecipients(recipients, 'all', 'sup-B').length, 1);
  assert.equal(filterSupplyInquiries(inquiries, 'new', 'sup-A').length, 1);
});

test('notification merge deduplicates shared IDs, resolves deep-link routes, and counts unread accurately', () => {
  const procNotifs: ProcurementNotification[] = [
    {
      id: 'pn-req-REQ-1-sup-A',
      recipientUserId: 'sup-A',
      recipientRole: 'supplier',
      eventType: 'REQUEST_SENT_TO_FPO',
      title: 'New Procurement Request: Raw Mango',
      body: 'Sri Lakshmi Foods requested 500 kg Raw Mango.',
      targetRoute: '/supplier/incoming-requests',
      referenceId: 'rec-REQ-1-sup-A',
      isRead: false,
      createdAt: '2026-05-01T10:00:00Z',
    },
    {
      id: 'pn-req-REQ-2-sup-A',
      recipientUserId: 'sup-A',
      recipientRole: 'supplier',
      eventType: 'REQUEST_SENT_TO_FPO',
      title: 'Older Request',
      body: 'Already read',
      targetRoute: '/supplier/incoming-requests?recipientId=rec-REQ-2-sup-A',
      referenceId: 'rec-REQ-2-sup-A',
      isRead: true,
      createdAt: '2026-04-30T10:00:00Z',
    },
  ];

  const legacyNotifs: AppNotification[] = [
    {
      id: 'pn-req-REQ-1-sup-A', // duplicate ID — procurement_notifications should win
      role: 'supplier',
      icon: 'megaphone-outline',
      title: 'Duplicate legacy copy',
      body: 'Old text',
      time: 'Just now',
      targetRoute: '/supplier/incoming-requests',
      unread: true,
    },
    {
      id: 'legacy-po-1',
      role: 'supplier',
      icon: 'clipboard-outline',
      title: 'PO Dispatched',
      body: 'PO-123 confirmed',
      time: 'Yesterday',
      targetRoute: '/supplier/orders',
      unread: true,
    },
  ];

  assert.equal(
    resolveProcurementNotificationRoute(procNotifs[0]),
    '/supplier/incoming-requests?recipientId=rec-REQ-1-sup-A'
  );
  assert.equal(
    resolveProcurementNotificationRoute(procNotifs[1]),
    '/supplier/incoming-requests?recipientId=rec-REQ-2-sup-A'
  );

  const merged = mergeNotificationsWithProcurement(legacyNotifs, procNotifs, 'supplier');
  assert.equal(merged.length, 3);
  assert.equal(
    merged[0].targetRoute,
    '/supplier/incoming-requests?recipientId=rec-REQ-1-sup-A'
  );
  assert.equal(countUnreadNotificationsForRole(legacyNotifs, procNotifs, 'supplier'), 2);
  assert.equal(dedupeById(merged).length, 3);
});

test('extractMatchedListingId only extracts real fpo_product_listings IDs and prevents FK crashes', () => {
  assert.equal(extractMatchedListingId('ing-lst-1749234567'), 'lst-1749234567');
  assert.equal(extractMatchedListingId('lst-abc123'), 'lst-abc123');
  assert.equal(extractMatchedListingId('ing-1749234567'), null);
  assert.equal(extractMatchedListingId('ing-mango'), null);
  assert.equal(extractMatchedListingId(''), null);
  assert.equal(extractMatchedListingId(undefined), null);
});

test('cultivar matching matches Totapuri Mango -> Raw Mango and blocks cross-form mismatches', () => {
  const mangoReq = makeRequirement({ rawMaterial: 'Raw Mango', maxPricePerUnit: 46 });
  const cultivarFpo = makeFpo({
    id: 'fpo-cultivar',
    orgName: 'Rayalaseema Mango FPO',
    inventory: [
      {
        id: 'ing-174900001',
        fpoId: 'fpo-cultivar',
        name: 'Totapuri Mango',
        category: 'Fruit & vegetables',
        grade: 'Grade A',
        lotId: 'LOT-TM-1',
        availableKg: 600,
        reservedKg: 0,
        minOrderKg: 50,
        pricePerKg: 60, // 30% over target budget -> negotiable PARTIAL, still dispatchable!
        unit: 'kg',
        status: 'Available',
        origin: 'Chittoor, AP',
        leadTime: '2 days',
        validUntil: '2099-12-31',
        image: '',
        description: '',
        lastUpdated: '',
      },
    ],
  });

  const chilliPowderFpo = makeFpo({
    id: 'fpo-powder',
    orgName: 'Guntur Spice Powder FPO',
    inventory: [
      {
        id: 'ing-174900002',
        fpoId: 'fpo-powder',
        name: 'Red Chilli Powder',
        category: 'Spices',
        grade: 'Grade A',
        lotId: 'LOT-CP-1',
        availableKg: 600,
        reservedKg: 0,
        minOrderKg: 50,
        pricePerKg: 70,
        unit: 'kg',
        status: 'Available',
        origin: 'Guntur, AP',
        leadTime: '2 days',
        validUntil: '2099-12-31',
        image: '',
        description: '',
        lastUpdated: '',
      },
    ],
  });

  const mangoRankings = evaluateFposForRequirement(mangoReq, [cultivarFpo]);
  assert.equal(mangoRankings[0].matchedIngredientId, 'ing-174900001');
  assert.equal(mangoRankings[0].eligibilityStatus, 'partially_eligible');
  assert.equal(selectDispatchableRankings(mangoRankings).length, 1);

  const greenChilliReq = makeRequirement({ rawMaterial: 'Green Chilli', maxPricePerUnit: 75 });
  const powderRankings = evaluateFposForRequirement(greenChilliReq, [chilliPowderFpo]);
  assert.equal(powderRankings[0].matchedIngredientId, undefined);
  assert.equal(powderRankings[0].eligibilityStatus, 'ineligible');
  assert.equal(selectDispatchableRankings(powderRankings).length, 0);
});
