import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_BATCHES,
  INITIAL_CHAT_MESSAGES,
  INITIAL_CONVERSATIONS,
  INITIAL_CUSTOMER_COMPLAINTS,
  INITIAL_CUSTOMER_ORDERS,
  INITIAL_CUSTOMER_PRODUCTS,
  INITIAL_FINISHED_GOODS,
  INITIAL_INVOICES,
  INITIAL_MANUFACTURER_COMPLAINTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_QUALITY_RECORDS,
  INITIAL_QUOTATIONS,
  INITIAL_RETURNS,
  INITIAL_SHIPMENTS,
  INITIAL_SUPPLIER_COMPARISON,
  INITIAL_SUPPLIER_INGREDIENTS,
  INITIAL_SUPPLIER_ORDERS,
  INITIAL_TASTE_PROFILE,
  INITIAL_TASTE_FEEDBACK,
  IMAGES,
} from '@/data/mock/pickleData';
import { ComboOffer, createComboCartItem } from '@/data/mock/comboOffers';
import { b2bSupabaseRepository } from '@/data/repositories/b2bSupabaseRepository';
import {
  applyI18nLanguage,
  persistLanguageLocally,
  syncLanguagePreferenceToUserMetadata,
} from '@/lib/i18n';
import {
  CustomerAuthUser,
  customerSupabaseRepository,
} from '@/data/repositories/customerSupabaseRepository';
import { manufacturerSupabaseRepository } from '@/data/repositories/manufacturerSupabaseRepository';
import { parseTasteProfile } from '@/services/tasteMatcher';
import {
  evaluateFposForRequirement,
  matchListingToOpenRequests,
} from '@/services/fpoRankingEngine';
import {
  dedupeById,
  mergeNotificationsWithProcurement,
  validateProcurementRequirementInput,
} from '@/services/procurementWorkflow';
import {
  INITIAL_MANUFACTURER_INVENTORY_LOTS,
  INITIAL_PICKLE_RECIPES,
  INITIAL_PLANT_EMPLOYEES,
  createInitialBatchDraft,
} from '@/data/mock/productionSeed';
import {
  addDaysToIsoDate,
  allocateFefoDeductions,
  buildInitialDateHistory,
  buildScaledAllocations,
  calculateExpectedCuringCompletion,
  calculatePackagedKgFromLines,
  computeBatchReconciliation,
  computeCuringMetrics,
  createTimelineEvent,
  deriveBatchDatesFromPackaging,
  estimatePlannedJars,
  evaluateBatchReleaseReadiness,
  evaluateLotEligibility,
  formatQtyWithUnit,
  getRemainingJarsInLot,
  getSellableLotsForProductSize,
  getTodayIsoDate,
  isAuthorizedQaApprover,
  parseJarGrams,
  roundQty,
} from '@/services/productionBatchEngine';
import { computeNotebookSummary } from '@/services/notebookExcelService';
import { computeNotebookFingerprint } from '@/services/demandForecastingEngine';
import {
  AppNotification,
  AuditLogEntry,
  BatchCreationDraft,
  BatchDateHistoryEntry,
  BatchMaterialReturn,
  BatchPackagingLine,
  BatchPackagingPlan,
  BatchProcessStage,
  BatchQualityCheckItem,
  BatchReconciliationRecord,
  BatchReleaseDecision,
  BatchReleaseDecisionRecord,
  BatchStatusHistoryEntry,
  CartItem,
  CategoryRecord,
  ChatMessage,
  ComplaintRecord,
  Conversation,
  CustomerOrder,
  CustomerProduct,
  CuringObservationEntry,
  FinishedBatchInventoryLot,
  FinishedGoodSku,
  FinishedInventoryLotStatus,
  FpoMarketplaceQuote,
  FpoProductListing,
  FpoRankingResult,
  FpoRequestRecipient,
  InvoiceRecord,
  LanguageCode,
  ManufacturerAuditLog,
  ManufacturerBankDetails,
  ManufacturerComplaint,
  ManufacturerDocument,
  ManufacturerInventoryLot,
  ManufacturerListingMatch,
  ManufacturerProduct,
  ManufacturerProfile,
  NotebookApprovalEvent,
  NotebookApprovalStatus,
  NotebookDigitizationRecord,
  PickleRecipe,
  PlantEmployee,
  ProcurementNotification,
  ProcurementRequirement,
  ProductionBatch,
  QualityCheckApprovalStatus,
  QualityCheckResultStatus,
  QualityRecord,
  QuotationRequest,
  RegisteredFpoRecord,
  ReturnRequest,
  Role,
  ShipmentTracking,
  SplitAllocationPlan,
  SupplierComparisonItem,
  SupplierIngredient,
  SupplierOrder,
  SupplierProfile,
  TasteProfile,
  DeliveryAddress,
  TasteFeedbackSubmission,
  InvestigationStatus,
  TasteComplaintCategory,
  WholesaleShopProspect,
  RepackagingJob,
  WholesaleOffer,
  WholesaleOrder,
  ShopOwnerProfile,
  ManufacturerOutletShop,
  OutletStockOffer,
  OutletShopRequest,
  OutletOrder,
  OutletOrderStatus,
} from '@/types';
import {
  INITIAL_WHOLESALE_SHOPS,
  INITIAL_REPACKAGING_JOBS,
  INITIAL_WHOLESALE_OFFERS,
  INITIAL_WHOLESALE_ORDERS,
} from '@/data/mock/slowStockSeed';

interface AppState {
  _hasHydrated: boolean;
  role: Role;
  authorizedRoles: Role[];
  language: LanguageCode;
  hasCompletedOnboarding: boolean;
  isAuthenticated: boolean;
  customerUser: CustomerAuthUser | null;
  supplierProfile: SupplierProfile | null;
  passwordRecoveryActive: boolean;
  toastMessage: string | null;

  // Customer
  categories: CategoryRecord[];
  customerProducts: CustomerProduct[];
  cart: CartItem[];
  wishlistIds: string[];
  customerOrders: CustomerOrder[];
  returns: ReturnRequest[];
  customerComplaints: ComplaintRecord[];
  tasteFeedbacks: TasteFeedbackSubmission[];
  tasteProfile: TasteProfile;
  selectedAddress: string;
  addresses: DeliveryAddress[];
  promoCode: string;
  exploreCarouselIndex: number;
  stockAlertProductIds: string[];
  localAvailabilityOverrides: Record<string, { isAvailable: boolean; manualOutOfStock: boolean }>;

  // Supplier
  supplierIngredients: SupplierIngredient[];
  quotations: QuotationRequest[];
  supplierOrders: SupplierOrder[];
  shipments: ShipmentTracking[];
  qualityRecords: QualityRecord[];
  invoices: InvoiceRecord[];

  // Manufacturer
  batches: ProductionBatch[];
  pickleRecipes: PickleRecipe[];
  inventoryLots: ManufacturerInventoryLot[];
  plantEmployees: PlantEmployee[];
  activePlantStaffId: string;
  batchCreationDraft: BatchCreationDraft | null;
  finishedGoods: FinishedGoodSku[];
  finishedInventoryLots: FinishedBatchInventoryLot[];
  releaseLocks: Record<string, boolean>;
  supplierComparisons: SupplierComparisonItem[];
  procurementRequests: ProcurementRequirement[];
  registeredFpos: RegisteredFpoRecord[];
  fpoRankingsByRequest: Record<string, FpoRankingResult[]>;
  fpoDataError: string | null;
  fpoMigrationPending: boolean;
  fpoLoading: boolean;
  manufacturerComplaints: ManufacturerComplaint[];
  auditLogs: AuditLogEntry[];
  manufacturerProfile: ManufacturerProfile | null;
  manufacturerBankDetails: ManufacturerBankDetails | null;
  manufacturerDocuments: ManufacturerDocument[];
  manufacturerProducts: ManufacturerProduct[];
  manufacturerOnboardingAuditLogs: ManufacturerAuditLog[];
  digitizedNotebooks: NotebookDigitizationRecord[];
  wholesaleShops: WholesaleShopProspect[];
  repackagingJobs: RepackagingJob[];
  wholesaleOffers: WholesaleOffer[];
  wholesaleOrders: WholesaleOrder[];
  shopProfile: ShopOwnerProfile | null;
  outletShops: ManufacturerOutletShop[];
  outletOffers: OutletStockOffer[];
  outletRequests: OutletShopRequest[];
  outletOrders: OutletOrder[];

  // Two-Way Marketplace
  myFpoListings: FpoProductListing[];
  marketplaceListings: FpoProductListing[];
  incomingRequests: FpoRequestRecipient[];
  listingMatches: ManufacturerListingMatch[];
  fpoQuotes: FpoMarketplaceQuote[];
  procurementNotifications: ProcurementNotification[];
  marketplaceLoading: boolean;
  marketplaceDataError: string | null;
  marketplaceMigrationPending: boolean;

  // Shared
  notifications: AppNotification[];
  conversations: Conversation[];
  chatMessages: ChatMessage[];
  activeConversationId: string;

  // Actions
  setHasHydrated: (hydrated: boolean) => void;
  setRole: (role: Role) => void;
  setLanguage: (lang: LanguageCode) => void;
  completeOnboarding: () => void;
  signIn: (role: Role) => void;
  signOut: () => void;
  setCustomerUser: (user: CustomerAuthUser | null) => void;
  updateCustomerAvatarUrl: (avatarUrl: string | null) => Promise<void>;
  setAuthorizedRoles: (roles: Role[]) => void;
  setSupplierProfile: (profile: SupplierProfile | null) => void;
  setManufacturerProfile: (profile: ManufacturerProfile | null) => void;
  setPasswordRecoveryActive: (active: boolean) => void;
  hydrateCustomerFromSupabase: () => Promise<void>;
  hydrateManufacturerFromSupabase: () => Promise<void>;
  hydrateB2BFromSupabase: () => Promise<void>;
  upsertManufacturerProduct: (input: {
    id?: string;
    name: string;
    category: string;
    packagingSizes: string[];
    shelfLife: string;
    sellingPrice: number;
    isActive: boolean;
    imageUrl: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  deleteManufacturerProduct: (productId: string) => Promise<{ ok: boolean; error?: string }>;
  showToast: (message: string) => void;
  clearToast: () => void;

  // Customer actions
  setExploreCarouselIndex: (index: number) => void;
  addToCart: (product: CustomerProduct, sizeLabel?: string, unitPrice?: number, quantity?: number) => void;
  addComboToCart: (offer: ComboOffer, products: CustomerProduct[]) => void;
  updateCartQty: (productId: string, sizeLabel: string, delta: number) => void;
  removeFromCart: (productId: string, sizeLabel: string) => void;
  applyPromoCode: (code: string) => boolean;
  clearPromoCode: () => void;
  setAddress: (address: string) => void;
  addAddress: (addr: Omit<DeliveryAddress, 'id'>) => void;
  updateAddress: (id: string, patch: Partial<DeliveryAddress>) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  toggleWishlist: (productId: string) => void;
  setProductAvailabilityLocal: (
    productId: string,
    isAvailable: boolean,
    manualOutOfStock?: boolean,
    isLocalDemoOverride?: boolean
  ) => void;
  syncLiveProductAvailability: (updates: Array<{ id: string; isAvailable: boolean; manualOutOfStock?: boolean }>) => void;
  setStockAlertProductIds: (ids: string[]) => void;
  addStockAlertProductId: (productId: string) => void;
  removeStockAlertProductId: (productId: string) => void;
  saveTasteProfile: (profile: TasteProfile) => Promise<{ ok: boolean; error?: string }>;
  placeCustomerOrder: (paymentMethod: string) => CustomerOrder | null;
  cancelCustomerOrder: (orderId: string) => void;
  advanceCustomerOrderStep: (orderId: string) => void;
  submitReturnRequest: (req: Omit<ReturnRequest, 'id' | 'status' | 'createdAt'>) => ReturnRequest;
  submitCustomerComplaint: (c: Omit<ComplaintRecord, 'id' | 'status' | 'createdAt'>) => ComplaintRecord;
  submitTasteFeedback: (feedback: Omit<TasteFeedbackSubmission, 'id' | 'createdAt' | 'investigationStatus' | 'categories'> & { categories?: TasteFeedbackSubmission['categories'] }) => TasteFeedbackSubmission;
  updateTasteInvestigationStatus: (id: string, status: InvestigationStatus, assignedOwner?: string, findings?: string, possibleCauses?: string[], correctiveActions?: string[]) => void;
  addTasteInternalNote: (id: string, author: string, note: string) => void;

  // Supplier actions
  submitQuotationOffer: (id: string, offeredPricePerKg: number, deliveryCharge: number, paymentTerms: string, isDraft?: boolean) => void;
  declineQuotation: (id: string) => void;
  acceptSupplierOrder: (orderId: string) => void;
  recordDispatch: (orderId: string, vehicleRef: string, packages: string, expectedDate: string) => ShipmentTracking;
  advanceShipmentStep: (shipmentId: string) => void;
  createInvoice: (buyerName: string, poId: string, amount: number) => InvoiceRecord;
  markInvoicePaid: (invoiceId: string) => void;
  addQualityRecord: (ingredientName: string, lotId: string, notes: string) => void;

  // Manufacturer actions
  setActivePlantStaff: (staffId: string) => void;
  createProductionBatch: (
    productName: string,
    recipeVersion: string,
    targetKg: number,
    operator: string,
    options?: {
      id?: string;
      productId?: string;
      recipeId?: string;
      productionLocation?: string;
      productionNotes?: string;
      lotsUsed?: ProductionBatch['lotsUsed'];
      packagingPlan?: BatchPackagingPlan;
    }
  ) => ProductionBatch;
  initOrLoadBatchDraft: (forceNew?: boolean) => BatchCreationDraft;
  updateBatchDraft: (patch: Partial<BatchCreationDraft>) => void;
  clearBatchDraft: () => void;
  saveBatchAsDraft: () => Promise<{ ok: boolean; batch?: ProductionBatch; error?: string }>;
  submitProductionBatchFromDraft: () => Promise<{ ok: boolean; batch?: ProductionBatch; error?: string }>;
  updateBatchStageExecution: (
    batchId: string,
    stageId: string,
    patch: Partial<BatchProcessStage>,
    actorName?: string
  ) => void;
  recordStageSupervisorVerification: (batchId: string, stageId: string, verifierName?: string) => { ok: boolean; error?: string };
  recordActualIngredientConsumption: (
    batchId: string,
    allocationId: string,
    actualQty: number,
    actorName?: string
  ) => void;
  returnUnusedBatchMaterial: (
    batchId: string,
    allocationId: string,
    lotRecordId: string,
    returnedQty: number,
    reason: string
  ) => { ok: boolean; error?: string };
  addCuringObservation: (batchId: string, observation: string, photoUri?: string) => void;
  extendBatchCuring: (batchId: string, extraDays: number, reason: string, actorName?: string) => { ok: boolean; error?: string };
  recordCuringInspection: (batchId: string, inspectionDateIso: string, note: string, actorName?: string, photoUri?: string) => void;
  completeBatchCuring: (batchId: string, approveRelease: boolean, actorName?: string) => { ok: boolean; error?: string };
  updateBatchQualityCheck: (
    batchId: string,
    checkId: string,
    status: QualityCheckResultStatus,
    notes?: string,
    actorName?: string
  ) => void;
  evaluateBatchQualityCheck: (
    batchId: string,
    checkId: string,
    payload: {
      expectedCriteria?: string;
      actualResult?: string;
      status: QualityCheckResultStatus;
      notes?: string;
      evidenceUri?: string;
      correctiveAction?: string;
      reinspectionResult?: string;
      approvalStatus?: QualityCheckApprovalStatus;
    }
  ) => { ok: boolean; error?: string };
  updateBatchPackagingExecution: (
    batchId: string,
    patch: Partial<BatchPackagingPlan>,
    actorName?: string
  ) => void;
  upsertBatchPackagingLine: (
    batchId: string,
    line: Omit<BatchPackagingLine, 'id' | 'jarGrams'> & { id?: string; jarGrams?: number }
  ) => { ok: boolean; error?: string };
  completeBatchPackagingLine: (
    batchId: string,
    lineId: string,
    finalInspectionPassed: boolean
  ) => { ok: boolean; error?: string };
  saveBatchReconciliation: (
    batchId: string,
    input: {
      preparedKg: number;
      finishedKg: number;
      samplesKg: number;
      processWastageKg: number;
      packagingLossKg: number;
      rejectedKg: number;
      varianceExplanation?: string;
    }
  ) => { ok: boolean; reconciliation?: BatchReconciliationRecord; error?: string };
  executeFinalBatchRelease: (
    batchId: string,
    decision: BatchReleaseDecision,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
  publishBatchToCustomerShop: (batchId: string) => Promise<{ ok: boolean; error?: string }>;
  updateReleasedBatchLotStatus: (
    batchId: string,
    status: FinishedInventoryLotStatus,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
  updateBatchStatus: (batchId: string, status: ProductionBatch['status'], reviewNote?: string) => void;
  saveDigitizedNotebookRecord: (
    input: Omit<
      NotebookDigitizationRecord,
      | 'id'
      | 'createdAt'
      | 'calculatedTotalQty'
      | 'calculatedTotalSales'
      | 'approvalStatus'
      | 'approvalHistory'
      | 'sourceFingerprint'
    > & {
      approveImmediately?: boolean;
      approvalNote?: string;
    }
  ) => NotebookDigitizationRecord;
  updateNotebookApprovalStatus: (
    recordId: string,
    status: NotebookApprovalStatus,
    note?: string
  ) => { ok: boolean; error?: string };
  prefillBatchDraftFromForecast: (params: {
    productId: string;
    recipeId: string;
    recommendedKg: number;
    forecastSummaryNote: string;
  }) => { ok: boolean; error?: string };
  createManufacturerPO: (supplierName: string, ingredientName: string, qtyKg: number, pricePerKg: number) => SupplierOrder;
  updateComplaintSeverity: (id: string, severity: ManufacturerComplaint['severity'], category?: string) => void;
  loadRegisteredFpos: () => Promise<RegisteredFpoRecord[]>;
  evaluateAndSaveProcurementRequest: (
    req: Omit<ProcurementRequirement, 'status'> & { status?: ProcurementRequirement['status'] }
  ) => Promise<{ ok: boolean; results: FpoRankingResult[]; dispatchedCount?: number; error?: string }>;
  removeProcurementRequest: (requestId: string) => Promise<{ ok: boolean; error?: string }>;
  requestFpoQuoteAction: (params: {
    request: ProcurementRequirement;
    ranking: FpoRankingResult;
    packaging: string;
    note: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  issueFpoPurchaseOrderAction: (params: {
    request: ProcurementRequirement;
    ranking: FpoRankingResult;
    quantity: number;
    deliveryCharge?: number;
    paymentTerms?: string;
  }) => Promise<{ ok: boolean; order?: SupplierOrder; error?: string }>;
  issueSplitFpoPurchaseOrdersAction: (params: {
    request: ProcurementRequirement;
    plan: SplitAllocationPlan;
    paymentTerms?: string;
  }) => Promise<{ ok: boolean; orders?: SupplierOrder[]; error?: string }>;

  // Two-Way Marketplace actions
  loadMarketplaceData: () => Promise<void>;
  publishFpoListingAction: (
    listing: Omit<
      FpoProductListing,
      'id' | 'fpoId' | 'fpoName' | 'reservedQuantity' | 'status' | 'createdAt' | 'updatedAt'
    > & { id?: string; fallbackImage?: string }
  ) => Promise<{ ok: boolean; listing?: FpoProductListing; notifiedCount: number; error?: string }>;
  respondToIncomingRequestAction: (params: {
    recipientId: string;
    action: 'QUOTE' | 'ACCEPT' | 'DECLINE' | 'DRAFT';
    quotedPrice?: number;
    deliveryCharge?: number;
    paymentTerms?: string;
    note?: string;
  }) => Promise<{ ok: boolean; quote?: FpoMarketplaceQuote; error?: string }>;
  markIncomingRequestViewedAction: (recipientId: string) => Promise<void>;
  respondToListingQuoteAction: (params: {
    quoteId: string;
    action: 'QUOTE' | 'ACCEPT' | 'DECLINE';
    quotedPrice?: number;
    deliveryCharge?: number;
    paymentTerms?: string;
    note?: string;
  }) => Promise<{ ok: boolean; quote?: FpoMarketplaceQuote; error?: string }>;
  requestSupplyFromListingAction: (params: {
    listing: FpoProductListing;
    quantity: number;
    targetPrice: number;
    deliveryBy: string;
    paymentTerms?: string;
    notes?: string;
    requestId?: string;
  }) => Promise<{ ok: boolean; quote?: FpoMarketplaceQuote; error?: string }>;
  createPoFromListingAction: (params: {
    listing: FpoProductListing;
    quantity: number;
    deliveryBy: string;
    deliveryAddress: string;
    deliveryCharge?: number;
    paymentTerms?: string;
    requestId?: string;
  }) => Promise<{ ok: boolean; order?: SupplierOrder; error?: string }>;
  advanceMarketplacePoStatusAction: (
    orderId: string,
    nextStatus: 'CONFIRMED' | 'PREPARING' | 'DISPATCHED' | 'COMPLETED'
  ) => Promise<void>;

  // Slow Stock & Redistribution actions
  addWholesaleShop: (shop: Omit<WholesaleShopProspect, 'id' | 'contactHistory'>) => WholesaleShopProspect;
  updateWholesaleShop: (id: string, patch: Partial<WholesaleShopProspect>) => void;
  addWholesaleShopContactNote: (shopId: string, actor: string, action: string, note: string) => void;
  executeRepackagingJob: (job: Omit<RepackagingJob, 'id' | 'createdAt'>) => RepackagingJob;
  createWholesaleOffer: (offer: Omit<WholesaleOffer, 'id' | 'createdAt'>) => WholesaleOffer;
  updateWholesaleOfferStatus: (offerId: string, status: WholesaleOffer['status']) => void;
  createWholesaleOrderFromOffer: (offerId: string, agreedPrice: number, paymentTerms: string) => WholesaleOrder;
  updateWholesaleOrderStatus: (orderId: string, status: WholesaleOrder['status']) => void;

  // Shared actions
  setActiveConversation: (id: string) => void;
  sendChatMessage: (conversationId: string, text: string, attachment?: Partial<ChatMessage>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (role: Role) => void;
  resetDemoData: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      _hasHydrated: false,
      role: 'customer',
      authorizedRoles: [],
      language: 'en',
      hasCompletedOnboarding: false,
      isAuthenticated: false,
      customerUser: null,
      supplierProfile: null,
      passwordRecoveryActive: false,
      toastMessage: null,

      categories: [],
      customerProducts: INITIAL_CUSTOMER_PRODUCTS,
      cart: [
        {
          productId: 'prod-avakaya',
          name: 'Andhra Avakaya',
          maker: 'Amma’s Pantry · Andhra Pradesh',
          sizeLabel: '500 g',
          unitPrice: 249,
          quantity: 1,
          image: IMAGES.pickle,
        },
        {
          productId: 'prod-lemon',
          name: 'Classic Lemon Pickle',
          maker: 'Sri Lakshmi Foods · Telangana',
          sizeLabel: '500 g',
          unitPrice: 199,
          quantity: 1,
          image: IMAGES.pickleJar,
        },
      ],
      wishlistIds: ['prod-avakaya', 'prod-gongura', 'prod-amla'],
      customerOrders: INITIAL_CUSTOMER_ORDERS,
      returns: INITIAL_RETURNS,
      customerComplaints: INITIAL_CUSTOMER_COMPLAINTS,
      tasteFeedbacks: INITIAL_TASTE_FEEDBACK,
      tasteProfile: INITIAL_TASTE_PROFILE,
      selectedAddress: 'Road No. 12, Banjara Hills, Hyderabad 500034',
      addresses: [
        { id: 'addr-1', label: 'Home', line1: 'Road No. 12, Banjara Hills', line2: 'Hyderabad, Telangana 500034', isDefault: true },
        { id: 'addr-2', label: 'Work', line1: 'HITEC City, Cyber Towers Floor 4', line2: 'Madhapur, Hyderabad 500081', isDefault: false },
        { id: 'addr-3', label: 'Friend', line1: 'Jubilee Hills Check Post', line2: 'Hyderabad, Telangana 500033', isDefault: false },
      ],
      promoCode: '',
      exploreCarouselIndex: 0,
      stockAlertProductIds: [],
      localAvailabilityOverrides: {},

      supplierIngredients: INITIAL_SUPPLIER_INGREDIENTS,
      quotations: INITIAL_QUOTATIONS,
      supplierOrders: INITIAL_SUPPLIER_ORDERS,
      shipments: INITIAL_SHIPMENTS,
      qualityRecords: INITIAL_QUALITY_RECORDS,
      invoices: INITIAL_INVOICES,

      batches: INITIAL_BATCHES,
      pickleRecipes: INITIAL_PICKLE_RECIPES,
      inventoryLots: INITIAL_MANUFACTURER_INVENTORY_LOTS,
      plantEmployees: INITIAL_PLANT_EMPLOYEES,
      activePlantStaffId: 'emp-8',
      batchCreationDraft: null,
      finishedGoods: INITIAL_FINISHED_GOODS,
      finishedInventoryLots: [],
      releaseLocks: {},
      supplierComparisons: INITIAL_SUPPLIER_COMPARISON,
      procurementRequests: [],
      registeredFpos: [],
      fpoRankingsByRequest: {},
      fpoDataError: null,
      fpoMigrationPending: false,
      fpoLoading: false,
      manufacturerComplaints: INITIAL_MANUFACTURER_COMPLAINTS,
      auditLogs: INITIAL_AUDIT_LOGS,
      manufacturerProfile: null,
      manufacturerBankDetails: null,
      manufacturerDocuments: [],
      manufacturerProducts: [],
      manufacturerOnboardingAuditLogs: [],
      digitizedNotebooks: [],
      wholesaleShops: INITIAL_WHOLESALE_SHOPS,
      repackagingJobs: INITIAL_REPACKAGING_JOBS,
      wholesaleOffers: INITIAL_WHOLESALE_OFFERS,
      wholesaleOrders: INITIAL_WHOLESALE_ORDERS,
      shopProfile: null,
      outletShops: [],
      outletOffers: [],
      outletRequests: [],
      outletOrders: [],

      myFpoListings: [],
      marketplaceListings: [],
      incomingRequests: [],
      listingMatches: [],
      fpoQuotes: [],
      procurementNotifications: [],
      marketplaceLoading: false,
      marketplaceDataError: null,
      marketplaceMigrationPending: false,

      notifications: INITIAL_NOTIFICATIONS,
      conversations: INITIAL_CONVERSATIONS,
      chatMessages: INITIAL_CHAT_MESSAGES,
      activeConversationId: 'conv-1',

      setHasHydrated: (_hasHydrated) => set({ _hasHydrated }),
      setRole: (role) => set({ role }),
      setLanguage: (language) => {
        set({ language });
        applyI18nLanguage(language).catch(() => {});
        persistLanguageLocally(language).catch(() => {});
        syncLanguagePreferenceToUserMetadata(language).catch(() => {});
      },
      completeOnboarding: () => set({ hasCompletedOnboarding: true }),
      signIn: (role) => set({ role, isAuthenticated: true }),
      signOut: () => {
        if (customerSupabaseRepository.isConfigured()) {
          customerSupabaseRepository.signOutCustomer().catch(() => {});
        }
        set({
          isAuthenticated: false,
          customerUser: null,
          authorizedRoles: [],
          supplierProfile: null,
          tasteProfile: INITIAL_TASTE_PROFILE,
          manufacturerProfile: null,
          manufacturerBankDetails: null,
          manufacturerDocuments: [],
          manufacturerProducts: [],
          manufacturerOnboardingAuditLogs: [],
          procurementRequests: [],
          registeredFpos: [],
          fpoRankingsByRequest: {},
          fpoDataError: null,
          fpoMigrationPending: false,
          myFpoListings: [],
          marketplaceListings: [],
          incomingRequests: [],
          listingMatches: [],
          fpoQuotes: [],
          procurementNotifications: [],
          notifications: customerSupabaseRepository.isConfigured() ? [] : INITIAL_NOTIFICATIONS,
          marketplaceLoading: false,
          marketplaceDataError: null,
          marketplaceMigrationPending: false,
        });
      },
      setCustomerUser: (customerUser) => set({ customerUser }),
      updateCustomerAvatarUrl: async (avatarUrl) => {
        const current = get().customerUser;
        if (current) {
          set({
            customerUser: {
              ...current,
              avatarUrl,
            },
          });
        }
        if (customerSupabaseRepository.isConfigured()) {
          await customerSupabaseRepository.updateCustomerProfile({ avatarUrl }).catch(() => {});
        }
      },
      setAuthorizedRoles: (authorizedRoles) => set({ authorizedRoles }),
      setSupplierProfile: (supplierProfile) => set({ supplierProfile }),
      setManufacturerProfile: (manufacturerProfile) => set({ manufacturerProfile }),
      setPasswordRecoveryActive: (passwordRecoveryActive) => set({ passwordRecoveryActive }),
      hydrateManufacturerFromSupabase: async () => {
        if (!manufacturerSupabaseRepository.isConfigured()) return;
        const detail = await manufacturerSupabaseRepository.fetchOwnOnboardingState();
        if (detail) {
          set({
            manufacturerProfile: detail.profile,
            manufacturerBankDetails: detail.bankDetails,
            manufacturerDocuments: detail.documents,
            manufacturerProducts: detail.products,
            manufacturerOnboardingAuditLogs: detail.auditLogs,
          });
        }
      },
      hydrateCustomerFromSupabase: async () => {
        if (!customerSupabaseRepository.isConfigured()) return;
        const payload = await customerSupabaseRepository.hydrateCustomerState();
        const updates: Partial<AppState> = {};
        if (payload.categories && payload.categories.length > 0) {
          updates.categories = payload.categories;
        }
        if (payload.products && payload.products.length > 0) {
          updates.customerProducts = payload.products;
        }
        if (payload.user) {
          const nextAuthorizedRoles =
            payload.authorizedRoles ?? payload.user.authorizedRoles ?? ['customer'];
          updates.customerUser = payload.user;
          updates.authorizedRoles = nextAuthorizedRoles;
          if (nextAuthorizedRoles.length > 0 && !nextAuthorizedRoles.includes(get().role)) {
            updates.role = nextAuthorizedRoles[0];
          }
          updates.supplierProfile = payload.supplierProfile ?? null;
          updates.isAuthenticated = true;
          updates.tasteProfile = payload.tasteProfile ?? INITIAL_TASTE_PROFILE;
          if (payload.addresses) {
            updates.addresses = payload.addresses;
            const def = payload.addresses.find((a) => a.isDefault) ?? payload.addresses[0];
            if (def) updates.selectedAddress = `${def.line1}, ${def.line2}`;
          }
          if (payload.wishlistIds) updates.wishlistIds = payload.wishlistIds;
          if (payload.cart && payload.cart.length > 0) updates.cart = payload.cart;
          if (payload.orders) updates.customerOrders = payload.orders;
          if (payload.returns) updates.returns = payload.returns;
          if (payload.complaints) updates.customerComplaints = payload.complaints;
          const remoteNotifs = await b2bSupabaseRepository.hydrateNotifications();
          if (remoteNotifs !== null) {
            updates.notifications = mergeNotificationsWithProcurement(
              remoteNotifs,
              get().procurementNotifications
            );
          }
          if (Object.keys(updates).length > 0) {
            set(updates);
          }

          const rolesList = payload.authorizedRoles ?? payload.user.authorizedRoles ?? [];
          if (rolesList.includes('manufacturer') || payload.user.role === 'manufacturer' || payload.user.isAdmin) {
            await get().hydrateManufacturerFromSupabase();
          }

          const currentMfgStatus = get().manufacturerProfile?.status;
          const canAccessB2B =
            Boolean(payload.user.isAdmin) ||
            payload.user.role === 'admin' ||
            rolesList.includes('verification_admin') ||
            rolesList.includes('supplier') ||
            payload.user.role === 'supplier' ||
            ((rolesList.includes('manufacturer') || payload.user.role === 'manufacturer') &&
              currentMfgStatus === 'Approved');

          if (canAccessB2B) {
            await get().hydrateB2BFromSupabase();
          }
          return;
        }
        if (Object.keys(updates).length > 0) {
          set(updates);
        }
      },
      upsertManufacturerProduct: async (input) => {
        if (!manufacturerSupabaseRepository.isConfigured()) {
          return { ok: false, error: 'Supabase is not configured' };
        }
        const res = await manufacturerSupabaseRepository.upsertOwnProduct(input);
        if (res.error || !res.product) {
          return { ok: false, error: res.error ?? 'Unable to save product' };
        }
        const saved = res.product;
        const exists = get().manufacturerProducts.some((p) => p.id === saved.id);
        set({
          manufacturerProducts: exists
            ? get().manufacturerProducts.map((p) => (p.id === saved.id ? saved : p))
            : [saved, ...get().manufacturerProducts],
          toastMessage: exists ? `${saved.name} updated` : `${saved.name} added`,
        });
        return { ok: true };
      },
      deleteManufacturerProduct: async (productId) => {
        if (!manufacturerSupabaseRepository.isConfigured()) {
          return { ok: false, error: 'Supabase is not configured' };
        }
        const res = await manufacturerSupabaseRepository.deleteOwnProduct(productId);
        if (!res.ok) {
          return { ok: false, error: res.error ?? 'Unable to delete product' };
        }
        set({
          manufacturerProducts: get().manufacturerProducts.filter((p) => p.id !== productId),
          toastMessage: 'Product removed',
        });
        return { ok: true };
      },
      hydrateB2BFromSupabase: async () => {
        if (!b2bSupabaseRepository.isConfigured()) return;
        const payload = await b2bSupabaseRepository.hydrateB2BState();
        const updates: Partial<AppState> = {};
        if (payload.supplierIngredients) updates.supplierIngredients = payload.supplierIngredients;
        if (payload.quotations) updates.quotations = payload.quotations;
        if (payload.supplierOrders) updates.supplierOrders = payload.supplierOrders;
        if (payload.shipments) updates.shipments = payload.shipments;
        if (payload.qualityRecords) updates.qualityRecords = payload.qualityRecords;
        if (payload.invoices) updates.invoices = payload.invoices;
        if (payload.batches) updates.batches = payload.batches;
        if (payload.pickleRecipes) updates.pickleRecipes = payload.pickleRecipes;
        if (payload.inventoryLots) updates.inventoryLots = payload.inventoryLots;
        if (payload.plantEmployees) updates.plantEmployees = payload.plantEmployees;
        if (payload.finishedGoods) updates.finishedGoods = payload.finishedGoods;
        if (payload.finishedInventoryLots) updates.finishedInventoryLots = payload.finishedInventoryLots;
        if (payload.digitizedNotebooks) updates.digitizedNotebooks = payload.digitizedNotebooks;
        if (payload.manufacturerComplaints) updates.manufacturerComplaints = payload.manufacturerComplaints;
        if (payload.auditLogs) updates.auditLogs = payload.auditLogs;
        if (payload.conversations) updates.conversations = payload.conversations;
        if (payload.chatMessages) updates.chatMessages = payload.chatMessages;
        if (payload.notifications !== undefined) {
          updates.notifications = mergeNotificationsWithProcurement(
            payload.notifications,
            get().procurementNotifications
          );
        }
        if (payload.procurementRequests) updates.procurementRequests = payload.procurementRequests;
        if (Object.keys(updates).length > 0) {
          set(updates);
        }
        await get().loadMarketplaceData();
      },
      showToast: (toastMessage) => set({ toastMessage }),
      clearToast: () => set({ toastMessage: null }),

      setExploreCarouselIndex: (exploreCarouselIndex) => set({ exploreCarouselIndex }),

      addToCart: (product, sizeLabel, unitPrice, quantity = 1) => {
        const liveProduct = get().customerProducts.find((p) => p.id === product.id) ?? product;
        if (liveProduct.isAvailable === false || liveProduct.manualOutOfStock === true) {
          set({
            toastMessage: `${liveProduct.name} is currently Out of Stock and cannot be added to cart.`,
          });
          return;
        }

        const addQty = Math.max(1, Math.round(quantity));
        const chosenSize = sizeLabel ?? product.weightLabel;
        const chosenPrice = unitPrice ?? product.price;
        const current = get().cart;
        const idx = current.findIndex(
          (i) => i.productId === product.id && i.sizeLabel === chosenSize
        );
        const existingQty = idx >= 0 ? current[idx].quantity : 0;

        // Strict FEFO cap when product is batch-managed via released inventory lots
        const allLots = get().finishedInventoryLots;
        const hasBatchLotsForProduct = allLots.some((l) => l.productId === product.id);
        if (hasBatchLotsForProduct) {
          const sellable = getSellableLotsForProductSize(allLots, product.id, chosenSize);
          const maxAvail = sellable.reduce((s, l) => s + getRemainingJarsInLot(l), 0);
          if (maxAvail <= 0) {
            set({ toastMessage: `${product.name} (${chosenSize}) has no published released jars available.` });
            return;
          }
          if (existingQty + addQty > maxAvail) {
            set({ toastMessage: `Only ${maxAvail} released jar(s) available for ${product.name} (${chosenSize}).` });
            return;
          }
        }

        let syncedItem: CartItem;
        if (idx >= 0) {
          const updated = [...current];
          syncedItem = { ...updated[idx], quantity: updated[idx].quantity + addQty };
          updated[idx] = syncedItem;
          set({
            cart: updated,
            toastMessage:
              addQty > 1
                ? `Added ${addQty} × ${product.name} (${chosenSize})`
                : `Added another ${product.name} (${chosenSize})`,
          });
        } else {
          syncedItem = {
            productId: product.id,
            name: product.name,
            maker: product.maker,
            sizeLabel: chosenSize,
            unitPrice: chosenPrice,
            quantity: addQty,
            image: product.image,
          };
          set({
            cart: [...current, syncedItem],
            toastMessage:
              addQty > 1
                ? `${addQty} × ${product.name} added to cart`
                : `${product.name} added to cart`,
          });
        }
        customerSupabaseRepository.upsertCartItem(syncedItem).catch(() => {});
      },

      addComboToCart: (offer, products) => {
        const storeProducts = get().customerProducts;
        const unavailableComponent = offer.items.find((comp) => {
          const matched = storeProducts.find((p) => p.id === comp.productId) ?? products.find((p) => p.id === comp.productId);
          return matched ? matched.isAvailable === false || matched.manualOutOfStock === true : false;
        });
        if (unavailableComponent) {
          set({
            toastMessage: `${offer.title} cannot be added because ${unavailableComponent.name} is currently Out of Stock.`,
          });
          return;
        }
        const comboItem = createComboCartItem(offer, products);
        const current = get().cart;
        const existing = current.find(
          (item) =>
            item.productId === comboItem.productId && item.sizeLabel === comboItem.sizeLabel
        );
        const updatedItem = existing
          ? { ...existing, quantity: existing.quantity + 1 }
          : comboItem;
        const next = existing
          ? current.map((item) =>
              item.productId === comboItem.productId && item.sizeLabel === comboItem.sizeLabel
                ? updatedItem
                : item
            )
          : [...current, updatedItem];

        set({
          cart: next,
          toastMessage: `${offer.title} added to cart`,
        });
        customerSupabaseRepository.upsertCartItem(updatedItem).catch(() => {});
      },

      updateCartQty: (productId, sizeLabel, delta) => {
        if (delta > 0) {
          const allLots = get().finishedInventoryLots;
          if (allLots.some((l) => l.productId === productId)) {
            const currentItem = get().cart.find((i) => i.productId === productId && i.sizeLabel === sizeLabel);
            const nextQty = (currentItem?.quantity ?? 0) + delta;
            const sellable = getSellableLotsForProductSize(allLots, productId, sizeLabel);
            const maxAvail = sellable.reduce((s, l) => s + getRemainingJarsInLot(l), 0);
            if (nextQty > maxAvail) {
              set({ toastMessage: `Cannot exceed ${maxAvail} released jar(s) in stock.` });
              return;
            }
          }
        }
        const next = get()
          .cart.map((item) =>
            item.productId === productId && item.sizeLabel === sizeLabel
              ? { ...item, quantity: item.quantity + delta }
              : item
          )
          .filter((item) => item.quantity > 0);
        set({ cart: next });
        const updated = next.find((i) => i.productId === productId && i.sizeLabel === sizeLabel);
        if (updated) {
          customerSupabaseRepository.upsertCartItem(updated).catch(() => {});
        } else {
          customerSupabaseRepository.removeCartItem(productId, sizeLabel).catch(() => {});
        }
      },

      removeFromCart: (productId, sizeLabel) => {
        set({
          cart: get().cart.filter(
            (i) => !(i.productId === productId && i.sizeLabel === sizeLabel)
          ),
          toastMessage: 'Item removed from cart',
        });
        customerSupabaseRepository.removeCartItem(productId, sizeLabel).catch(() => {});
      },

      applyPromoCode: (code) => {
        const normalized = code.trim().toUpperCase();
        if (normalized === 'AVAKAYA10' || normalized === 'PICKLE10') {
          set({ promoCode: normalized, toastMessage: `Promo ${normalized} applied (10% off)` });
          return true;
        }
        set({ toastMessage: 'Try promo code AVAKAYA10 for 10% demo discount' });
        return false;
      },

      clearPromoCode: () => {
        set({ promoCode: '', toastMessage: 'Promo code removed' });
      },

      setAddress: (selectedAddress) =>
        set({ selectedAddress, toastMessage: 'Delivery address updated' }),

      addAddress: (addr) => {
        const newAddr: DeliveryAddress = { ...addr, id: `addr-${Date.now()}` };
        const next = addr.isDefault
          ? get().addresses.map((a) => ({ ...a, isDefault: false })).concat(newAddr)
          : [...get().addresses, newAddr];
        const def = next.find((a) => a.isDefault) ?? next[0];
        set({
          addresses: next,
          selectedAddress: def ? `${def.line1}, ${def.line2}` : get().selectedAddress,
          toastMessage: 'New address added',
        });
        customerSupabaseRepository.syncAddresses(next).catch(() => {});
      },

      updateAddress: (id, patch) => {
        const next = get().addresses.map((a) => {
          if (a.id !== id) return a;
          return { ...a, ...patch };
        });
        const normalized = patch.isDefault
          ? next.map((a) => (a.id === id ? a : { ...a, isDefault: false }))
          : next;
        const def = normalized.find((a) => a.isDefault) ?? normalized[0];
        set({
          addresses: normalized,
          selectedAddress: def ? `${def.line1}, ${def.line2}` : get().selectedAddress,
          toastMessage: 'Address updated',
        });
        customerSupabaseRepository.syncAddresses(normalized).catch(() => {});
      },

      deleteAddress: (id) => {
        const remaining = get().addresses.filter((a) => a.id !== id);
        if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
          remaining[0].isDefault = true;
        }
        const def = remaining.find((a) => a.isDefault) ?? remaining[0];
        set({
          addresses: remaining,
          selectedAddress: def ? `${def.line1}, ${def.line2}` : '',
          toastMessage: 'Address deleted',
        });
        customerSupabaseRepository.syncAddresses(remaining).catch(() => {});
      },

      setDefaultAddress: (id) => {
        const next = get().addresses.map((a) => ({ ...a, isDefault: a.id === id }));
        const def = next.find((a) => a.id === id);
        set({
          addresses: next,
          selectedAddress: def ? `${def.line1}, ${def.line2}` : get().selectedAddress,
          toastMessage: 'Delivery address selected',
        });
        customerSupabaseRepository.syncAddresses(next).catch(() => {});
      },

      toggleWishlist: (productId) => {
        const exists = get().wishlistIds.includes(productId);
        const next = exists
          ? get().wishlistIds.filter((id) => id !== productId)
          : [...get().wishlistIds, productId];
        set({
          wishlistIds: next,
          toastMessage: exists ? 'Removed from wishlist' : 'Saved to wishlist',
        });
        customerSupabaseRepository.setWishlistItem(productId, !exists).catch(() => {});
      },

      setProductAvailabilityLocal: (
        productId,
        isAvailable,
        manualOutOfStock,
        isLocalDemoOverride = false
      ) =>
        set((state) => {
          const nextManual = manualOutOfStock !== undefined ? manualOutOfStock : !isAvailable;
          const nextOverrides = { ...(state.localAvailabilityOverrides || {}) };
          if (isLocalDemoOverride) {
            nextOverrides[productId] = { isAvailable, manualOutOfStock: nextManual };
          } else {
            delete nextOverrides[productId];
          }
          return {
            localAvailabilityOverrides: nextOverrides,
            customerProducts: state.customerProducts.map((p) =>
              p.id === productId
                ? {
                    ...p,
                    isAvailable,
                    manualOutOfStock: nextManual,
                  }
                : p
            ),
          };
        }),

      syncLiveProductAvailability: (updates) => {
        if (!updates.length) return;
        const map = new Map(updates.map((u) => [u.id, u]));
        set((state) => {
          const overrides = state.localAvailabilityOverrides || {};
          return {
            customerProducts: state.customerProducts.map((p) => {
              const override = overrides[p.id];
              if (override) {
                return {
                  ...p,
                  isAvailable: override.isAvailable,
                  manualOutOfStock: override.manualOutOfStock,
                };
              }
              const match = map.get(p.id);
              if (!match) return p;
              return {
                ...p,
                isAvailable: match.isAvailable,
                manualOutOfStock:
                  match.manualOutOfStock !== undefined
                    ? match.manualOutOfStock
                    : p.manualOutOfStock,
              };
            }),
          };
        });
      },

      setStockAlertProductIds: (stockAlertProductIds) =>
        set({ stockAlertProductIds: Array.from(new Set(stockAlertProductIds)) }),

      addStockAlertProductId: (productId) =>
        set((state) => ({
          stockAlertProductIds: state.stockAlertProductIds.includes(productId)
            ? state.stockAlertProductIds
            : [...state.stockAlertProductIds, productId],
        })),

      removeStockAlertProductId: (productId) =>
        set((state) => ({
          stockAlertProductIds: state.stockAlertProductIds.filter((id) => id !== productId),
        })),

      saveTasteProfile: async (tasteProfile) => {
        const result = await customerSupabaseRepository.saveTasteProfile(tasteProfile);
        if (!result.ok) return result;
        set({
          tasteProfile,
          toastMessage: 'Taste profile saved · Personalised matches updated',
        });
        return result;
      },

      placeCustomerOrder: (paymentMethod) => {
        const { cart, promoCode, selectedAddress, customerOrders, finishedInventoryLots, customerProducts } = get();
        const unavailableCartItem = cart.find((item) => {
          const prod = customerProducts.find((p) => p.id === item.productId);
          return prod ? prod.isAvailable === false || prod.manualOutOfStock === true : false;
        });
        if (unavailableCartItem) {
          set({
            toastMessage: `${unavailableCartItem.name} is currently Out of Stock. Remove it from your cart before ordering.`,
          });
          return null;
        }
        const fefoCheck = allocateFefoDeductions(finishedInventoryLots, cart);
        if (!fefoCheck.ok) {
          set({ toastMessage: fefoCheck.error || 'Selected items exceed released stock.' });
          return null;
        }

        const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
        const discount = promoCode ? Math.round(subtotal * 0.1) : 0;
        const tax = Math.round((subtotal - discount) * 0.085);
        const total = subtotal - discount + tax;
        const orderId = `PP-C-${Math.floor(290000 + Math.random() * 90000)}`;
        const newOrder: CustomerOrder = {
          id: orderId,
          date: getTodayIsoDate(),
          status: 'CONFIRMED',
          expectedDate: addDaysToIsoDate(getTodayIsoDate(), 5),
          items: [...cart],
          subtotal,
          discount,
          tax,
          total,
          address: selectedAddress,
          paymentMethod,
          timeline: [
            { label: 'Order placed', timestamp: 'Just now', completed: true },
            { label: 'Order confirmed', timestamp: 'Just now', completed: true, current: true },
            { label: 'Packed', timestamp: 'Scheduled tomorrow', completed: false },
            { label: 'Dispatched', timestamp: 'Pending', completed: false },
            { label: 'Out for delivery', timestamp: 'Pending', completed: false },
            { label: 'Delivered', timestamp: 'Expected in 5 days', completed: false },
          ],
        };
        // Automatic stock-zero rule: if any purchased product's tracked finished stock hits 0, mark Out of Stock
        const updatedProducts = customerProducts.map((p) => {
          const lotsForProd = fefoCheck.updatedLots.filter((l) => l.productId === p.id);
          if (lotsForProd.length === 0) return p;
          const remainingTotal = lotsForProd.reduce((sum, l) => sum + getRemainingJarsInLot(l), 0);
          if (remainingTotal <= 0) {
            return { ...p, isAvailable: false };
          }
          return p;
        });

        set({
          customerProducts: updatedProducts,
          customerOrders: [newOrder, ...customerOrders],
          finishedInventoryLots: fefoCheck.updatedLots,
          cart: [],
          promoCode: '',
          toastMessage: `Order #${orderId} confirmed`,
        });
        customerSupabaseRepository.createOrder(newOrder).catch(() => {});
        customerSupabaseRepository.clearCart().catch(() => {});
        if (fefoCheck.deductions.length > 0) {
          b2bSupabaseRepository
            .consumeShopInventoryFefoRemote(
              fefoCheck.deductions.map((d) => ({
                productId: d.productId,
                sizeLabel: d.jarSize,
                quantity: d.qty,
              }))
            )
            .catch(() => {});
        }
        return newOrder;
      },

      cancelCustomerOrder: (orderId) => {
        let updatedOrder: CustomerOrder | undefined;
        set({
          customerOrders: get().customerOrders.map((order) => {
            if (order.id !== orderId) return order;
            updatedOrder = {
              ...order,
              status: 'CANCELLED',
              expectedDate: 'Cancelled',
              timeline: [
                ...order.timeline.map((t) => ({ ...t, current: false })),
                {
                  label: 'Order cancelled',
                  timestamp: 'Just now',
                  completed: true,
                  current: true,
                  note: 'Cancelled by customer.',
                },
              ],
            };
            return updatedOrder;
          }),
          toastMessage: `Order #${orderId} cancelled`,
        });
        if (updatedOrder) {
          customerSupabaseRepository.updateOrder(updatedOrder).catch(() => {});
        }
      },

      advanceCustomerOrderStep: (orderId) => {
        let updatedOrder: CustomerOrder | undefined;
        set({
          customerOrders: get().customerOrders.map((order) => {
            if (order.id !== orderId || order.status === 'DELIVERED' || order.status === 'CANCELLED') {
              return order;
            }
            const nextIndex = order.timeline.findIndex((s) => !s.completed);
            if (nextIndex === -1) {
              updatedOrder = { ...order, status: 'DELIVERED' };
              return updatedOrder;
            }
            const updatedTimeline = order.timeline.map((step, idx) => {
              if (idx < nextIndex) {
                return { ...step, completed: true, current: false };
              }
              if (idx === nextIndex) {
                return {
                  ...step,
                  completed: true,
                  current: true,
                  timestamp: 'Just updated',
                };
              }
              return { ...step, current: false };
            });
            const isLast = nextIndex >= order.timeline.length - 1;
            const nextStatus: CustomerOrder['status'] = isLast
              ? 'DELIVERED'
              : nextIndex >= 3
              ? 'IN TRANSIT'
              : 'DISPATCHED';
            updatedOrder = {
              ...order,
              status: nextStatus,
              timeline: updatedTimeline,
            };
            return updatedOrder;
          }),
          toastMessage: `Tracking updated for #${orderId}`,
        });
        if (updatedOrder) {
          customerSupabaseRepository.updateOrder(updatedOrder).catch(() => {});
        }
      },

      submitReturnRequest: (req) => {
        const entry: ReturnRequest = {
          ...req,
          id: `RET-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          status: 'UNDER REVIEW',
          createdAt: '16 Jun 2026',
        };
        set({
          returns: [entry, ...get().returns],
          toastMessage: `Return request ${entry.id} submitted`,
        });
        customerSupabaseRepository.createReturnRequest(entry).catch(() => {});
        return entry;
      },

      submitCustomerComplaint: (c) => {
        const entry: ComplaintRecord = {
          ...c,
          id: `CR-2026-${Math.floor(1050 + Math.random() * 8900)}`,
          status: 'UNDER REVIEW',
          createdAt: '16 Jun 2026',
        };
        set({
          customerComplaints: [entry, ...get().customerComplaints],
          toastMessage: `Complaint ${entry.id} recorded for review`,
        });
        customerSupabaseRepository.createComplaint(entry).catch(() => {});
        return entry;
      },

      submitTasteFeedback: (feedbackData) => {
        const autoCategories: { category: TasteComplaintCategory; subcategory: string; confidence: number }[] = [];

        if (feedbackData.spiceFeedback !== 'Just right') {
          autoCategories.push({ category: 'Spice Level', subcategory: feedbackData.spiceFeedback, confidence: 0.95 });
        }
        if (feedbackData.sournessFeedback !== 'Just right') {
          autoCategories.push({ category: 'Sourness', subcategory: feedbackData.sournessFeedback, confidence: 0.95 });
        }
        if (feedbackData.saltinessFeedback !== 'Just right') {
          autoCategories.push({ category: 'Saltiness', subcategory: feedbackData.saltinessFeedback, confidence: 0.95 });
        }
        if (feedbackData.oilFeedback !== 'Just right') {
          autoCategories.push({ category: 'Oil Level', subcategory: feedbackData.oilFeedback, confidence: 0.92 });
        }
        if (feedbackData.sweetnessFeedback !== 'Balanced') {
          autoCategories.push({ category: 'Sweetness', subcategory: feedbackData.sweetnessFeedback, confidence: 0.90 });
        }

        (feedbackData.additionalIssues ?? []).forEach((issue) => {
          let cat: TasteComplaintCategory = 'Other Taste Issues';
          if (issue === 'Bitter taste') cat = 'Bitterness';
          else if (issue === 'Unusual smell' || issue === 'Unusual taste') cat = 'Aroma and Smell';
          else if (issue === 'Unpleasant mango texture' || issue === 'Hard mango pieces') cat = 'Texture';
          else if (issue === 'Too much chilli flavour') cat = 'Spice Level';
          else if (issue === 'Too much salt flavour') cat = 'Saltiness';

          if (!autoCategories.some((c) => c.category === cat && c.subcategory === issue)) {
            autoCategories.push({ category: cat, subcategory: issue, confidence: 0.90 });
          }
        });

        // Optional intelligent text analysis on writtenComment
        const comment = (feedbackData.writtenComment ?? '').toLowerCase();
        if (comment) {
          if ((comment.includes('smell') || comment.includes('aroma') || comment.includes('odour')) && !autoCategories.some((c) => c.category === 'Aroma and Smell')) {
            autoCategories.push({ category: 'Aroma and Smell', subcategory: 'Comment analysis: Aroma / Smell concern', confidence: 0.85 });
          }
          if ((comment.includes('bitter') || comment.includes('kauda')) && !autoCategories.some((c) => c.category === 'Bitterness')) {
            autoCategories.push({ category: 'Bitterness', subcategory: 'Comment analysis: Bitterness reported', confidence: 0.88 });
          }
          if ((comment.includes('hard') || comment.includes('tough') || comment.includes('mushy') || comment.includes('texture')) && !autoCategories.some((c) => c.category === 'Texture')) {
            autoCategories.push({ category: 'Texture', subcategory: 'Comment analysis: Texture concern', confidence: 0.86 });
          }
        }

        if (autoCategories.length === 0 && feedbackData.overallRating <= 3) {
          autoCategories.push({ category: 'Other Taste Issues', subcategory: 'General taste dissatisfaction', confidence: 0.80 });
        }

        const newSubmission: TasteFeedbackSubmission = {
          ...feedbackData,
          id: `tf-${Date.now()}`,
          categories: feedbackData.categories && feedbackData.categories.length > 0 ? feedbackData.categories : autoCategories,
          investigationStatus: 'New',
          internalNotes: [],
          createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        };

        set({
          tasteFeedbacks: [newSubmission, ...get().tasteFeedbacks],
          toastMessage: 'Taste feedback submitted and automatically classified for manufacturer review!',
        });
        return newSubmission;
      },

      updateTasteInvestigationStatus: (id, status, assignedOwner, findings, possibleCauses, correctiveActions) => {
        set({
          tasteFeedbacks: get().tasteFeedbacks.map((tf) => {
            if (tf.id !== id) return tf;
            return {
              ...tf,
              investigationStatus: status,
              assignedOwner: assignedOwner ?? tf.assignedOwner,
              findings: findings ?? tf.findings,
              possibleCauses: possibleCauses ?? tf.possibleCauses,
              correctiveActions: correctiveActions ?? tf.correctiveActions,
              completedAt: status === 'Investigation Completed' || status === 'Closed' ? new Date().toISOString().replace('T', ' ').slice(0, 16) : tf.completedAt,
            };
          }),
          toastMessage: 'Taste complaint investigation updated',
        });
      },

      addTasteInternalNote: (id, author, note) => {
        set({
          tasteFeedbacks: get().tasteFeedbacks.map((tf) => {
            if (tf.id !== id) return tf;
            const newNote = {
              id: `tn-${Date.now()}`,
              author,
              note,
              createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
            };
            return {
              ...tf,
              internalNotes: [...(tf.internalNotes ?? []), newNote],
            };
          }),
          toastMessage: 'Internal QA note recorded',
        });
      },

      submitQuotationOffer: (id, offeredPricePerKg, deliveryCharge, paymentTerms, isDraft = false) => {
        let updatedQ: QuotationRequest | undefined;
        set({
          quotations: get().quotations.map((q) => {
            if (q.id !== id) return q;
            updatedQ = {
              ...q,
              offeredPricePerKg,
              deliveryCharge,
              paymentTerms,
              status: isDraft ? 'DRAFT' : 'SUBMITTED',
              timeRemaining: isDraft ? 'Draft saved' : 'Submitted',
            };
            return updatedQ;
          }),
          toastMessage: isDraft ? 'Quotation draft saved' : `Quotation ${id} submitted`,
        });
        if (updatedQ) {
          b2bSupabaseRepository.updateQuotation(updatedQ).catch(() => {});
        }
      },

      declineQuotation: (id) => {
        let updatedQ: QuotationRequest | undefined;
        set({
          quotations: get().quotations.map((q) => {
            if (q.id !== id) return q;
            updatedQ = { ...q, status: 'DECLINED' };
            return updatedQ;
          }),
          toastMessage: `Quotation ${id} declined`,
        });
        if (updatedQ) {
          b2bSupabaseRepository.updateQuotation(updatedQ).catch(() => {});
        }
      },

      acceptSupplierOrder: (orderId) => {
        const order = get().supplierOrders.find((o) => o.id === orderId);
        let updatedOrder: SupplierOrder | undefined;
        let updatedIng: SupplierIngredient | undefined;
        set({
          supplierOrders: get().supplierOrders.map((o) => {
            if (o.id !== orderId) return o;
            updatedOrder = { ...o, status: 'CONFIRMED' };
            return updatedOrder;
          }),
          supplierIngredients: order
            ? get().supplierIngredients.map((ing) => {
                if (ing.lotId !== order.lotId) return ing;
                updatedIng = {
                  ...ing,
                  availableKg: Math.max(0, ing.availableKg - order.quantityKg),
                  reservedKg: ing.reservedKg + order.quantityKg,
                };
                return updatedIng;
              })
            : get().supplierIngredients,
          toastMessage: `Order ${orderId} confirmed & stock reserved`,
        });
        if (updatedOrder) {
          b2bSupabaseRepository.upsertSupplierOrder(updatedOrder).catch(() => {});
          b2bSupabaseRepository.updateMarketplacePoStatus(orderId, 'CONFIRMED').catch(() => {});
        }
        if (updatedIng) b2bSupabaseRepository.upsertIngredient(updatedIng).catch(() => {});
      },

      recordDispatch: (orderId, vehicleRef, packages, expectedDate) => {
        const order = get().supplierOrders.find((o) => o.id === orderId);
        const shp: ShipmentTracking = {
          id: `SHP-2026-${Math.floor(100 + Math.random() * 899)}`,
          orderId,
          buyerName: order?.manufacturerName ?? 'Sri Lakshmi Foods',
          ingredientSummary: `${order?.quantityKg ?? 1200} kg ${order?.ingredientName ?? 'Raw Mango'}`,
          origin: 'Chittoor, Andhra Pradesh',
          destination: order?.address ?? 'Hyderabad, Telangana',
          dispatchedDate: '18 June',
          expectedDate,
          vehicleRef: vehicleRef || 'AP 03 TX 4582',
          packages: packages || '60 crates',
          status: 'IN TRANSIT',
          currentStepIndex: 4,
          steps: [
            { label: 'Order confirmed', timestamp: '16 Jun, 11:20 AM', completed: true },
            { label: 'Preparing', timestamp: '17 Jun, 9:15 AM', completed: true },
            { label: 'Ready for dispatch', timestamp: '18 Jun, 7:40 AM', completed: true },
            { label: 'Dispatched', timestamp: 'Just now', completed: true },
            {
              label: 'In transit',
              timestamp: 'Active transit',
              completed: true,
              current: true,
              note: `Vehicle ${vehicleRef || 'AP 03 TX 4582'} en route to ${order?.manufacturerName ?? 'buyer'}.`,
            },
            { label: 'Delivered', timestamp: 'Awaiting receipt confirmation', completed: false },
          ],
        };
        let updatedOrder: SupplierOrder | undefined;
        set({
          supplierOrders: get().supplierOrders.map((o) => {
            if (o.id !== orderId) return o;
            updatedOrder = { ...o, status: 'DISPATCHED' };
            return updatedOrder;
          }),
          shipments: [shp, ...get().shipments],
          toastMessage: `Dispatch ${shp.id} recorded`,
        });
        if (updatedOrder) {
          b2bSupabaseRepository.upsertSupplierOrder(updatedOrder).catch(() => {});
          b2bSupabaseRepository.updateMarketplacePoStatus(orderId, 'DISPATCHED').catch(() => {});
        }
        b2bSupabaseRepository.upsertShipment(shp).catch(() => {});
        return shp;
      },

      advanceShipmentStep: (shipmentId) => {
        let updatedShipment: ShipmentTracking | undefined;
        set({
          shipments: get().shipments.map((s) => {
            if (s.id !== shipmentId) return s;
            const nextSteps = s.steps.map((st, idx) => ({
              ...st,
              completed: true,
              current: idx === s.steps.length - 1,
              timestamp: idx === s.steps.length - 1 ? 'Just confirmed' : st.timestamp,
            }));
            updatedShipment = {
              ...s,
              status: 'DELIVERED',
              currentStepIndex: s.steps.length - 1,
              steps: nextSteps,
            };
            return updatedShipment;
          }),
          toastMessage: 'Delivery receipt recorded',
        });
        if (updatedShipment) b2bSupabaseRepository.upsertShipment(updatedShipment).catch(() => {});
      },

      createInvoice: (buyerName, poId, amount) => {
        const inv: InvoiceRecord = {
          id: `INV-2026-${Math.floor(18 + Math.random() * 80)}`,
          buyerName,
          poId,
          amount,
          dueLabel: 'Due 30 Jun',
          status: 'Pending',
          issuedDate: '16 Jun 2026',
          gstin: '36AABCS1429B1Z5',
        };
        set({
          invoices: [inv, ...get().invoices],
          toastMessage: `Invoice ${inv.id} generated`,
        });
        b2bSupabaseRepository.upsertInvoice(inv).catch(() => {});
        return inv;
      },

      markInvoicePaid: (invoiceId) => {
        let updatedInv: InvoiceRecord | undefined;
        set({
          invoices: get().invoices.map((inv) => {
            if (inv.id !== invoiceId) return inv;
            updatedInv = { ...inv, status: 'Paid', dueLabel: 'Paid 16 Jun' };
            return updatedInv;
          }),
          toastMessage: `Invoice ${invoiceId} marked as Paid`,
        });
        if (updatedInv) b2bSupabaseRepository.upsertInvoice(updatedInv).catch(() => {});
      },

      addQualityRecord: (ingredientName, lotId, notes) => {
        const rec: QualityRecord = {
          id: `QC-2026-${Math.floor(100 + Math.random() * 899)}`,
          ingredientName,
          lotId,
          origin: 'Chittoor, Andhra Pradesh',
          inspectionDate: '16 Jun 2026',
          moisturePct: '78.9%',
          gradeResult: 'Grade A · Verified',
          certificateNo: `FPO-QC-AP-${Math.floor(1000 + Math.random() * 9000)}`,
          status: 'ACCEPTED',
          image: IMAGES.mango,
          inspector: 'R. Venkata Rao (FPO QA Lead)',
          notes,
        };
        set({
          qualityRecords: [rec, ...get().qualityRecords],
          toastMessage: `Quality record ${rec.certificateNo} saved`,
        });
        b2bSupabaseRepository.upsertQualityRecord(rec).catch(() => {});
      },

      createProductionBatch: (productName, recipeVersion, targetKg, operator, options) => {
        const code = productName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'PPK';
        const resolvedId = options?.id || `BAT-${code}-260616-${Math.floor(10 + Math.random() * 89)}`;
        const existingBatch = get().batches.find((b) => b.id === resolvedId);
        if (existingBatch) {
          return existingBatch;
        }
        const batch: ProductionBatch = {
          id: resolvedId,
          productName,
          recipeVersion,
          targetKg,
          actualKg: 0,
          operator,
          startedAt: 'Just created',
          status: 'IN PROGRESS',
          productId: options?.productId,
          recipeId: options?.recipeId,
          productionLocation: options?.productionLocation,
          productionNotes: options?.productionNotes,
          packagingPlan: options?.packagingPlan,
          validations: [
            { id: 'v1', title: 'Required ingredients recorded', detail: `${options?.lotsUsed?.length ?? 6} verified`, status: 'PASS' },
            { id: 'v2', title: 'Source lots documented', detail: 'Cost simulator allocation linked', status: 'PASS' },
            { id: 'v3', title: 'Final quality review', detail: 'Pending production completion', status: 'NOT CHECKED' },
          ],
          lotsUsed: options?.lotsUsed && options.lotsUsed.length > 0
            ? options.lotsUsed
            : [
                { ingredient: 'Raw Mango', lotId: 'LOT-MNG-2026-032', quantityLabel: `${Math.round(targetKg * 0.62)} kg` },
                { ingredient: 'Groundnut Oil', lotId: 'LOT-OIL-2026-021', quantityLabel: `${Math.round(targetKg * 0.16)} L` },
              ],
        };
        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor: operator,
          action: `Started production batch (${targetKg} kg)`,
          targetId: batch.id,
          timestamp: 'Just now',
        };
        set({
          batches: [batch, ...get().batches],
          auditLogs: [audit, ...get().auditLogs],
          toastMessage: `Batch ${batch.id} created`,
        });
        b2bSupabaseRepository.upsertProductionBatch(batch, audit).catch(() => {});
        return batch;
      },

      initOrLoadBatchDraft: (forceNew = false) => {
        const existing = get().batchCreationDraft;
        if (existing && !forceNew) return existing;
        const recipes = get().pickleRecipes;
        const lots = get().inventoryLots;
        const defaultRecipe = recipes.find((r) => r.approvalStatus === 'Approved') ?? recipes[0];
        const fresh = createInitialBatchDraft(
          get().batches.map((b) => b.id),
          defaultRecipe,
          lots
        );
        set({ batchCreationDraft: fresh });
        return fresh;
      },

      updateBatchDraft: (patch) => {
        const current = get().batchCreationDraft ?? get().initOrLoadBatchDraft();
        set({
          batchCreationDraft: {
            ...current,
            ...patch,
          },
        });
      },

      clearBatchDraft: () => set({ batchCreationDraft: null }),

      saveBatchAsDraft: async () => {
        const draft = get().batchCreationDraft;
        if (!draft) return { ok: false, error: 'No active batch draft found.' };
        const actorName = get().customerUser?.fullName ?? draft.team.supervisor ?? 'Plant Manager';
        const nowIso = new Date().toISOString();

        const lotsUsed = draft.allocations.flatMap((alloc) =>
          alloc.selectedLots.map((lot) => ({
            ingredient: alloc.ingredientName,
            lotId: lot.lotId,
            quantityLabel: formatQtyWithUnit(lot.allocatedQty, lot.unit),
          }))
        );

        const dateHistory = buildInitialDateHistory({
          createdAt: draft.createdAt,
          plannedStartDate: draft.plannedStartDate,
          expectedCompletionDate: draft.expectedCompletionDate,
          allocations: draft.allocations,
          curing: draft.curing,
          packagingPlannedDate: draft.packaging.plannedDate,
          actorName,
        });

        const statusEntry: BatchStatusHistoryEntry = {
          id: `bsh-${Date.now()}`,
          fromStatus: null,
          toStatus: 'PLANNED',
          changedBy: actorName,
          reason: 'Saved production batch draft (stock not deducted)',
          createdAt: nowIso,
        };

        const batch: ProductionBatch = {
          id: draft.batchId,
          productName: draft.productName,
          recipeVersion: draft.recipeVersion,
          targetKg: draft.targetKg,
          actualKg: 0,
          operator: draft.team.leadOperator,
          startedAt: `Draft · Planned ${draft.plannedStartDate}`,
          status: 'PLANNED',
          validations: [
            { id: 'v1', title: 'Required ingredients recorded', detail: `${draft.allocations.length} recipe items`, status: 'NOT CHECKED' },
            { id: 'v2', title: 'Source lots documented', detail: `${lotsUsed.length} lots staged (not deducted)`, status: lotsUsed.length > 0 ? 'PASS' : 'NOT CHECKED' },
          ],
          lotsUsed,
          isDraft: true,
          batchType: draft.batchType,
          productId: draft.productId,
          recipeId: draft.recipeId,
          productionLocation: draft.productionLocation,
          productionNotes: draft.productionNotes,
          timezone: draft.timezone,
          team: draft.team,
          allocations: draft.allocations,
          stages: draft.stages,
          curing: draft.curing,
          qualityPlan: draft.qualityChecks,
          packagingPlan: draft.packaging,
          dates: {
            createdAt: draft.createdAt,
            plannedStartDate: draft.plannedStartDate,
            expectedCompletionDate: draft.expectedCompletionDate,
          },
          dateHistory,
          statusHistory: [statusEntry],
        };

        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor: actorName,
          action: `Saved batch draft ${batch.id} (${batch.targetKg} kg, no stock deducted)`,
          targetId: batch.id,
          timestamp: 'Just now',
        };

        const existingIdx = get().batches.findIndex((b) => b.id === batch.id);
        set({
          batches:
            existingIdx >= 0
              ? get().batches.map((b) => (b.id === batch.id ? batch : b))
              : [batch, ...get().batches],
          batchCreationDraft: { ...draft, lastSavedAt: nowIso },
          auditLogs: [audit, ...get().auditLogs],
          toastMessage: `Draft ${batch.id} saved (inventory unchanged)`,
        });

        await b2bSupabaseRepository.saveStructuredProductionBatch(batch, audit, dateHistory, statusEntry, []);
        return { ok: true, batch };
      },

      submitProductionBatchFromDraft: async () => {
        const draft = get().batchCreationDraft;
        if (!draft) return { ok: false, error: 'No active batch draft found.' };

        const existingNonDraft = get().batches.find((b) => b.id === draft.batchId && !b.isDraft);
        if (existingNonDraft) {
          return { ok: false, error: `Batch ${draft.batchId} has already been created.` };
        }

        const actorName = get().customerUser?.fullName ?? draft.team.supervisor ?? 'Plant Manager';
        const nowIso = new Date().toISOString();

        // Validate lot eligibility and reserve allocated lot quantities upon final confirmation
        const currentLots = get().inventoryLots;
        const lotReservationAdditions = new Map<string, number>();
        for (const alloc of draft.allocations) {
          for (const pick of alloc.selectedLots) {
            lotReservationAdditions.set(
              pick.lotRecordId,
              roundQty((lotReservationAdditions.get(pick.lotRecordId) ?? 0) + pick.allocatedQty)
            );
          }
        }

        for (const [lotRecordId, requestedQty] of lotReservationAdditions.entries()) {
          const lot = currentLots.find((l) => l.id === lotRecordId);
          if (!lot) {
            return { ok: false, error: `Selected inventory lot ${lotRecordId} no longer exists.` };
          }
          const check = evaluateLotEligibility(lot);
          if (!check.eligible) {
            return { ok: false, error: `Lot ${lot.lotId} cannot be allocated: ${check.reason}` };
          }
          if (requestedQty > check.effectiveAvailable + 0.001) {
            return {
              ok: false,
              error: `Requested quantity (${requestedQty} ${lot.unit}) exceeds available stock (${check.effectiveAvailable} ${lot.unit}) on ${lot.lotId}.`,
            };
          }
        }

        const updatedLots: ManufacturerInventoryLot[] = [];
        const nextInventoryLots = currentLots.map((lot) => {
          const addReserved = lotReservationAdditions.get(lot.id);
          if (!addReserved) return lot;
          const updated = {
            ...lot,
            reservedQty: roundQty(Math.min(lot.availableQty, lot.reservedQty + addReserved)),
          };
          updatedLots.push(updated);
          return updated;
        });

        const lotsUsed = draft.allocations.flatMap((alloc) =>
          alloc.selectedLots.map((lot) => ({
            ingredient: alloc.ingredientName,
            lotId: lot.lotId,
            quantityLabel: formatQtyWithUnit(lot.allocatedQty, lot.unit),
          }))
        );

        const hasDeviated = draft.allocations.some((a) => a.allocationStatus === 'Deviated');
        const hasInsufficient = draft.allocations.some((a) => a.allocationStatus === 'Insufficient');
        const curingMetrics = computeCuringMetrics(draft.curing);

        const validations = [
          {
            id: 'v1',
            title: 'Required ingredients recorded',
            detail: `${draft.allocations.length} of ${draft.allocations.length}`,
            status: 'PASS' as const,
          },
          {
            id: 'v2',
            title: 'Source lots documented & allocated',
            detail: `${lotsUsed.length} lot references linked`,
            status: lotsUsed.length > 0 ? ('PASS' as const) : ('FAIL' as const),
          },
          {
            id: 'v3',
            title: 'Recipe tolerance & deviations',
            detail: hasInsufficient
              ? 'Insufficient stock flagged'
              : hasDeviated
              ? 'Approved recipe deviation recorded'
              : 'Within approved recipe specification',
            status: hasInsufficient ? ('FAIL' as const) : ('PASS' as const),
          },
          {
            id: 'v4',
            title: 'Curing & final QA release gate',
            detail: draft.curing.curingRequired
              ? `${draft.curing.expectedDurationDays}d curing (${curingMetrics.effectiveExpectedCompletion}) · Manual QA approval required`
              : 'Curing Not Applicable · Pending final QA sign-off',
            status: 'NOT CHECKED' as const,
          },
        ];

        const stampedAllocations = draft.allocations.map((alloc) => ({
          ...alloc,
          selectedLots: alloc.selectedLots.map((l) => ({ ...l, allocatedAt: nowIso })),
        }));

        const dateHistory = buildInitialDateHistory({
          createdAt: draft.createdAt,
          plannedStartDate: draft.plannedStartDate,
          expectedCompletionDate: draft.expectedCompletionDate,
          allocations: stampedAllocations,
          curing: draft.curing,
          packagingPlannedDate: draft.packaging.plannedDate,
          actorName,
        });

        const statusEntry: BatchStatusHistoryEntry = {
          id: `bsh-${Date.now()}`,
          fromStatus: draft.lastSavedAt ? 'PLANNED' : null,
          toStatus: 'IN PROGRESS',
          changedBy: actorName,
          reason: `Confirmed batch creation & lot allocation (${draft.batchType})`,
          createdAt: nowIso,
        };

        const batch: ProductionBatch = {
          id: draft.batchId,
          productName: draft.productName,
          recipeVersion: draft.recipeVersion,
          targetKg: draft.targetKg,
          actualKg: 0,
          operator: draft.team.leadOperator,
          startedAt: `Planned ${draft.plannedStartDate}`,
          status: hasInsufficient ? 'QUALITY REVIEW' : 'IN PROGRESS',
          validations,
          lotsUsed,
          isDraft: false,
          batchType: draft.batchType,
          productId: draft.productId,
          recipeId: draft.recipeId,
          productionLocation: draft.productionLocation,
          productionNotes: draft.productionNotes,
          timezone: draft.timezone,
          team: draft.team,
          allocations: stampedAllocations,
          stages: draft.stages,
          curing: {
            ...draft.curing,
            status: draft.curing.curingRequired ? curingMetrics.derivedStatus : 'Not Applicable',
          },
          qualityPlan: draft.qualityChecks,
          packagingPlan: draft.packaging,
          dates: {
            createdAt: draft.createdAt,
            plannedStartDate: draft.plannedStartDate,
            expectedCompletionDate: draft.expectedCompletionDate,
          },
          dateHistory,
          statusHistory: [statusEntry],
        };

        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor: actorName,
          action: `Created & allocated batch ${batch.id} (${batch.targetKg} kg · ${lotsUsed.length} lots)`,
          targetId: batch.id,
          timestamp: 'Just now',
        };

        const existingIdx = get().batches.findIndex((b) => b.id === batch.id);
        set({
          batches:
            existingIdx >= 0
              ? get().batches.map((b) => (b.id === batch.id ? batch : b))
              : [batch, ...get().batches],
          inventoryLots: nextInventoryLots,
          batchCreationDraft: null,
          auditLogs: [audit, ...get().auditLogs],
          toastMessage: `Batch ${batch.id} created & lots allocated`,
        });

        await b2bSupabaseRepository.saveStructuredProductionBatch(
          batch,
          audit,
          dateHistory,
          statusEntry,
          updatedLots
        );
        return { ok: true, batch };
      },

      setActivePlantStaff: (staffId) => {
        const found = get().plantEmployees.find((e) => e.id === staffId && e.isActive);
        if (!found) return;
        set({
          activePlantStaffId: found.id,
          toastMessage: `Active plant staff: ${found.fullName} (${found.role})`,
        });
      },

      updateBatchStageExecution: (batchId, stageId, patch, actorName) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const actor = actorName ?? activeStaff?.fullName ?? get().customerUser?.fullName ?? 'Floor Operator';
        const actorRole = activeStaff?.role ?? 'Operator';
        const nowIso = new Date().toISOString();
        let updatedBatch: ProductionBatch | undefined;
        let newDateEntries: BatchDateHistoryEntry[] = [];
        let timelineEvent = createTimelineEvent({
          batchId,
          eventType: 'STAGE_EXECUTION_UPDATED',
          actorName: actor,
          actorRole,
          previousValue: '',
          newValue: patch.status ?? 'Updated',
          reason: patch.observations || `Updated stage ${stageId}`,
        });

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.stages) return b;
            const nextStages = b.stages.map((st) => {
              if (st.id !== stageId) return st;
              timelineEvent.previousValue = st.status;
              const merged = { ...st, ...patch };
              if (patch.status === 'In Progress' && !st.actualStartAt) {
                merged.actualStartAt = nowIso;
                newDateEntries.push({
                  id: `dh-stg-start-${st.stageNumber}-${Date.now()}`,
                  domain: 'stage',
                  eventLabel: `Stage ${st.stageNumber} (${st.title}) started`,
                  dateKind: 'actual',
                  recordedAt: nowIso,
                  actorName: actor,
                });
              }
              if (patch.status === 'Completed' && !st.actualCompletionAt) {
                merged.actualCompletionAt = nowIso;
                newDateEntries.push({
                  id: `dh-stg-end-${st.stageNumber}-${Date.now()}`,
                  domain: 'stage',
                  eventLabel: `Stage ${st.stageNumber} (${st.title}) completed`,
                  dateKind: 'actual',
                  recordedAt: nowIso,
                  actorName: actor,
                });
              }
              return merged;
            });

            const allDone = nextStages.every((s) => s.status === 'Completed' || s.status === 'Verified');
            const totalWastage = roundQty(nextStages.reduce((s, st) => s + Math.max(0, st.wastageQuantityKg ?? 0), 0));
            const totalRejected = roundQty(nextStages.reduce((s, st) => s + Math.max(0, st.rejectedQuantityKg ?? 0), 0));
            const nextDates = { ...(b.dates ?? { createdAt: nowIso, plannedStartDate: getTodayIsoDate(), expectedCompletionDate: getTodayIsoDate() }) };
            if (!nextDates.actualStartDate && nextStages.some((s) => Boolean(s.actualStartAt))) {
              nextDates.actualStartDate = nowIso;
            }
            if (allDone && !nextDates.productionCompletionDate) {
              nextDates.productionCompletionDate = nowIso;
            }

            updatedBatch = {
              ...b,
              stages: nextStages,
              wastageKg: totalWastage > 0 ? totalWastage : b.wastageKg,
              rejectedKg: totalRejected > 0 ? totalRejected : b.rejectedKg,
              dates: nextDates,
              dateHistory: [...newDateEntries, ...(b.dateHistory ?? [])],
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: 'Stage execution updated',
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Updated stage ${stageId} on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, newDateEntries, undefined, [], timelineEvent)
            .catch(() => {});
        }
      },

      recordStageSupervisorVerification: (batchId, stageId, verifierName) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const auth = isAuthorizedQaApprover(activeStaff?.role, get().role);
        if (!auth.authorized && !verifierName) {
          set({ toastMessage: auth.reason || 'Supervisor or QA Inspector role required' });
          return { ok: false, error: auth.reason };
        }
        const actor = verifierName ?? activeStaff?.fullName ?? 'Supervisor';
        const nowIso = new Date().toISOString();
        let updatedBatch: ProductionBatch | undefined;
        let dhEntry: BatchDateHistoryEntry | undefined;
        let timelineEvent: ReturnType<typeof createTimelineEvent> | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.stages) return b;
            const nextStages = b.stages.map((st) => {
              if (st.id !== stageId) return st;
              dhEntry = {
                id: `dh-stg-ver-${st.stageNumber}-${Date.now()}`,
                domain: 'stage',
                eventLabel: `Stage ${st.stageNumber} (${st.title}) supervisor verified`,
                dateKind: 'actual',
                recordedAt: nowIso,
                actorName: actor,
              };
              timelineEvent = createTimelineEvent({
                batchId,
                eventType: 'STAGE_VERIFIED',
                actorName: actor,
                actorRole: activeStaff?.role ?? 'Supervisor',
                previousValue: st.status,
                newValue: 'Verified',
                reason: `Supervisor verification on stage ${st.stageNumber}`,
              });
              return {
                ...st,
                status: 'Verified' as const,
                supervisorVerified: true,
                verifiedBy: actor,
                verifiedAt: nowIso,
                actualCompletionAt: st.actualCompletionAt ?? nowIso,
              };
            });
            updatedBatch = {
              ...b,
              stages: nextStages,
              dateHistory: dhEntry ? [dhEntry, ...(b.dateHistory ?? [])] : b.dateHistory,
              timelineEvents: timelineEvent ? [timelineEvent, ...(b.timelineEvents ?? [])] : b.timelineEvents,
            };
            return updatedBatch;
          }),
          toastMessage: 'Stage verified by supervisor',
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Verified stage ${stageId} on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, dhEntry ? [dhEntry] : [], undefined, [], timelineEvent)
            .catch(() => {});
        }
        return { ok: true };
      },

      recordActualIngredientConsumption: (batchId, allocationId, actualQty, actorName) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const actor = actorName ?? activeStaff?.fullName ?? get().customerUser?.fullName ?? 'Floor Operator';
        const nowIso = new Date().toISOString();
        let updatedBatch: ProductionBatch | undefined;
        let dhEntry: BatchDateHistoryEntry | undefined;
        let timelineEvent: ReturnType<typeof createTimelineEvent> | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.allocations) return b;
            const nextAllocs = b.allocations.map((a) => {
              if (a.id !== allocationId) return a;
              const safeActual = Math.max(0, roundQty(actualQty));
              dhEntry = {
                id: `dh-cons-${allocationId}-${Date.now()}`,
                domain: 'raw_material',
                eventLabel: `${a.ingredientName} actual consumption recorded (${formatQtyWithUnit(safeActual, a.unit)})`,
                dateKind: 'actual',
                recordedAt: nowIso,
                actorName: actor,
              };
              timelineEvent = createTimelineEvent({
                batchId,
                eventType: 'MATERIAL_CONSUMED',
                actorName: actor,
                actorRole: activeStaff?.role ?? 'Operator',
                previousValue: String(a.actualConsumedQty ?? a.allocatedQty),
                newValue: `${safeActual} ${a.unit}`,
                reason: `${a.ingredientName} consumed from allocated lots`,
              });
              return {
                ...a,
                actualConsumedQty: safeActual,
                varianceQty: roundQty(safeActual - a.requiredQty),
                allocationStatus: 'Consumed' as const,
                selectedLots: a.selectedLots.map((l) => ({ ...l, consumedAt: nowIso })),
              };
            });
            updatedBatch = {
              ...b,
              allocations: nextAllocs,
              dateHistory: dhEntry ? [dhEntry, ...(b.dateHistory ?? [])] : b.dateHistory,
              timelineEvents: timelineEvent ? [timelineEvent, ...(b.timelineEvents ?? [])] : b.timelineEvents,
            };
            return updatedBatch;
          }),
          toastMessage: 'Actual ingredient consumption recorded',
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Recorded actual ingredient consumption on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, dhEntry ? [dhEntry] : [], undefined, [], timelineEvent)
            .catch(() => {});
        }
      },

      returnUnusedBatchMaterial: (batchId, allocationId, lotRecordId, returnedQty, reason) => {
        if (returnedQty <= 0) {
          return { ok: false, error: 'Returned quantity must be greater than zero.' };
        }
        if (!reason || reason.trim().length < 4) {
          return { ok: false, error: 'Enter a clear traceability reason for returning unused material.' };
        }
        const batch = get().batches.find((b) => b.id === batchId);
        const alloc = batch?.allocations?.find((a) => a.id === allocationId);
        const pickedLot = alloc?.selectedLots.find((l) => l.lotRecordId === lotRecordId) ?? alloc?.selectedLots[0];
        if (!batch || !alloc || !pickedLot) {
          return { ok: false, error: 'Allocation or source lot not found on this batch.' };
        }
        const alreadyReturned = alloc.returnedQty ?? 0;
        const maxReturnable = Math.max(0, roundQty(alloc.allocatedQty - alreadyReturned));
        if (returnedQty > maxReturnable + 0.001) {
          return {
            ok: false,
            error: `Cannot return ${returnedQty} ${alloc.unit}; maximum returnable is ${maxReturnable} ${alloc.unit}.`,
          };
        }

        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const actor = activeStaff?.fullName ?? get().customerUser?.fullName ?? 'Plant Operator';
        const nowIso = new Date().toISOString();
        const safeReturn = roundQty(returnedQty);

        const updatedInventoryLots: ManufacturerInventoryLot[] = [];
        const nextLots = get().inventoryLots.map((lot) => {
          if (lot.id !== pickedLot.lotRecordId) return lot;
          const nextLot: ManufacturerInventoryLot = {
            ...lot,
            availableQty: roundQty(lot.availableQty + safeReturn),
            reservedQty: Math.max(0, roundQty(lot.reservedQty - safeReturn)),
          };
          updatedInventoryLots.push(nextLot);
          return nextLot;
        });

        const returnRecord: BatchMaterialReturn = {
          id: `ret-${Date.now()}`,
          batchId,
          allocationId,
          lotRecordId: pickedLot.lotRecordId,
          lotCode: pickedLot.lotId,
          ingredientName: alloc.ingredientName,
          returnedQty: safeReturn,
          unit: alloc.unit,
          reason: reason.trim(),
          returnedBy: actor,
          returnedAt: nowIso,
        };

        const dhEntry: BatchDateHistoryEntry = {
          id: `dh-ret-${Date.now()}`,
          domain: 'raw_material',
          eventLabel: `Returned ${formatQtyWithUnit(safeReturn, alloc.unit)} unused ${alloc.ingredientName} to ${pickedLot.lotId}`,
          dateKind: 'actual',
          recordedAt: nowIso,
          actorName: actor,
          note: reason.trim(),
        };

        const timelineEvent = createTimelineEvent({
          batchId,
          eventType: 'MATERIAL_RETURNED',
          actorName: actor,
          actorRole: activeStaff?.role ?? 'Operator',
          previousValue: `${alloc.allocatedQty} ${alloc.unit} allocated`,
          newValue: `${roundQty(alreadyReturned + safeReturn)} ${alloc.unit} returned`,
          reason: `${pickedLot.lotId}: ${reason.trim()}`,
        });

        let updatedBatch: ProductionBatch | undefined;
        const nextBatches = get().batches.map((b) => {
          if (b.id !== batchId) return b;
          updatedBatch = {
            ...b,
            allocations: b.allocations?.map((a) =>
              a.id === allocationId
                ? {
                    ...a,
                    returnedQty: roundQty((a.returnedQty ?? 0) + safeReturn),
                    returnReason: reason.trim(),
                    returnedAt: nowIso,
                    returnedBy: actor,
                  }
                : a
            ),
            materialReturns: [returnRecord, ...(b.materialReturns ?? [])],
            dateHistory: [dhEntry, ...(b.dateHistory ?? [])],
            timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
          };
          return updatedBatch;
        });

        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor,
          action: `Returned ${safeReturn} ${alloc.unit} unused ${alloc.ingredientName} to ${pickedLot.lotId}`,
          targetId: batchId,
          timestamp: 'Just now',
        };

        set({
          batches: nextBatches,
          inventoryLots: nextLots,
          auditLogs: [audit, ...get().auditLogs],
          toastMessage: `Returned ${formatQtyWithUnit(safeReturn, alloc.unit)} to ${pickedLot.lotId}`,
        });

        if (updatedBatch) {
          b2bSupabaseRepository
            .saveStructuredProductionBatch(
              updatedBatch,
              audit,
              [dhEntry],
              undefined,
              updatedInventoryLots,
              timelineEvent,
              returnRecord
            )
            .catch(() => {});
        }
        return { ok: true };
      },

      addCuringObservation: (batchId, observation, photoUri) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const actor = activeStaff?.fullName ?? get().customerUser?.fullName ?? 'QA Inspector';
        const nowIso = new Date().toISOString();
        const entry: CuringObservationEntry = {
          id: `cobs-${Date.now()}`,
          recordedAt: nowIso,
          observerName: actor,
          eventKind: 'Observation',
          observation: observation.trim(),
          photoUri,
        };
        const timelineEvent = createTimelineEvent({
          batchId,
          eventType: 'CURING_OBSERVATION',
          actorName: actor,
          actorRole: activeStaff?.role ?? 'Operator',
          previousValue: '',
          newValue: 'Observation logged',
          reason: observation.trim(),
        });
        let updatedBatch: ProductionBatch | undefined;
        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.curing) return b;
            updatedBatch = {
              ...b,
              curing: {
                ...b.curing,
                observationLogs: [entry, ...(b.curing.observationLogs ?? [])],
              },
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: 'Curing observation recorded',
        });
        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Logged curing observation on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, [], undefined, [], timelineEvent)
            .catch(() => {});
        }
      },

      extendBatchCuring: (batchId, extraDays, reason, actorName) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const auth = isAuthorizedQaApprover(activeStaff?.role, get().role);
        if (!auth.authorized && !actorName) {
          set({ toastMessage: auth.reason || 'QA Inspector or Supervisor role required to extend curing' });
          return { ok: false, error: auth.reason };
        }
        const actor = actorName ?? activeStaff?.fullName ?? 'QA Supervisor';
        const nowIso = new Date().toISOString();
        let updatedBatch: ProductionBatch | undefined;
        let dhEntry: BatchDateHistoryEntry | undefined;
        let timelineEvent: ReturnType<typeof createTimelineEvent> | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.curing || !b.curing.curingRequired) return b;
            const currentEnd = b.curing.revisedCompletionDate || b.curing.expectedCompletionDate;
            const revisedCompletionDate = addDaysToIsoDate(currentEnd, extraDays);
            dhEntry = {
              id: `dh-cure-ext-${Date.now()}`,
              domain: 'curing',
              eventLabel: `Curing extended by +${extraDays} day(s) to ${revisedCompletionDate}`,
              dateKind: 'extended',
              recordedAt: nowIso,
              actorName: actor,
              note: reason,
            };
            const obsEntry: CuringObservationEntry = {
              id: `cobs-ext-${Date.now()}`,
              recordedAt: nowIso,
              observerName: actor,
              eventKind: 'Extension',
              observation: `Extended +${extraDays}d (revised end ${revisedCompletionDate}): ${reason}`,
            };
            timelineEvent = createTimelineEvent({
              batchId,
              eventType: 'CURING_EXTENDED',
              actorName: actor,
              actorRole: activeStaff?.role ?? 'Supervisor',
              previousValue: currentEnd,
              newValue: revisedCompletionDate,
              reason,
            });
            updatedBatch = {
              ...b,
              curing: {
                ...b.curing,
                revisedCompletionDate,
                extensionReason: reason,
                extendedBy: actor,
                extendedAt: nowIso,
                status: 'Extended',
                observationLogs: [obsEntry, ...(b.curing.observationLogs ?? [])],
              },
              dateHistory: [dhEntry, ...(b.dateHistory ?? [])],
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: `Curing extended by ${extraDays} days`,
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Extended curing on ${batchId} by ${extraDays}d: ${reason}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          set({ auditLogs: [audit, ...get().auditLogs] });
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, dhEntry ? [dhEntry] : [], undefined, [], timelineEvent)
            .catch(() => {});
        }
        return { ok: true };
      },

      recordCuringInspection: (batchId, inspectionDateIso, note, actorName, photoUri) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const actor = actorName ?? activeStaff?.fullName ?? get().customerUser?.fullName ?? 'QA Inspector';
        const nowIso = new Date().toISOString();
        let updatedBatch: ProductionBatch | undefined;
        let dhEntry: BatchDateHistoryEntry | undefined;
        let timelineEvent: ReturnType<typeof createTimelineEvent> | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.curing || !b.curing.curingRequired) return b;
            const actualDates = Array.from(
              new Set([...b.curing.actualInspectionDates, inspectionDateIso])
            );
            dhEntry = {
              id: `dh-cure-insp-${Date.now()}`,
              domain: 'curing',
              eventLabel: `Curing inspection recorded (${inspectionDateIso})`,
              dateKind: 'actual',
              recordedAt: nowIso,
              actorName: actor,
              note,
            };
            const obsEntry: CuringObservationEntry = {
              id: `cobs-insp-${Date.now()}`,
              recordedAt: nowIso,
              observerName: actor,
              eventKind: 'Inspection',
              observation: `${inspectionDateIso}: ${note}`,
              photoUri,
            };
            timelineEvent = createTimelineEvent({
              batchId,
              eventType: 'CURING_INSPECTION',
              actorName: actor,
              actorRole: activeStaff?.role ?? 'QA Inspector',
              previousValue: b.curing.status,
              newValue: `Inspected ${inspectionDateIso}`,
              reason: note,
            });
            updatedBatch = {
              ...b,
              curing: {
                ...b.curing,
                actualInspectionDates: actualDates,
                status: 'In Progress',
                observationLogs: [obsEntry, ...(b.curing.observationLogs ?? [])],
              },
              dateHistory: [dhEntry, ...(b.dateHistory ?? [])],
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: 'Curing inspection recorded',
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Logged curing inspection on ${batchId}: ${note}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, dhEntry ? [dhEntry] : [], undefined, [], timelineEvent)
            .catch(() => {});
        }
      },

      completeBatchCuring: (batchId, approveRelease, actorName) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        if (approveRelease) {
          const auth = isAuthorizedQaApprover(activeStaff?.role, get().role);
          if (!auth.authorized && !actorName) {
            set({ toastMessage: auth.reason || 'QA Inspector or Supervisor approval required' });
            return { ok: false, error: auth.reason };
          }
        }
        const actor = actorName ?? activeStaff?.fullName ?? 'QA Lead';
        const nowIso = new Date().toISOString();
        let updatedBatch: ProductionBatch | undefined;
        const newEntries: BatchDateHistoryEntry[] = [];
        let timelineEvent: ReturnType<typeof createTimelineEvent> | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.curing || !b.curing.curingRequired) return b;
            newEntries.push({
              id: `dh-cure-comp-${Date.now()}`,
              domain: 'curing',
              eventLabel: 'Actual curing completion recorded',
              dateKind: 'actual',
              recordedAt: nowIso,
              actorName: actor,
            });
            if (approveRelease) {
              newEntries.push({
                id: `dh-cure-appr-${Date.now() + 1}`,
                domain: 'curing',
                eventLabel: 'Final curing QA approval granted',
                dateKind: 'actual',
                recordedAt: nowIso,
                actorName: actor,
              });
            }
            const obsEntry: CuringObservationEntry = {
              id: `cobs-comp-${Date.now()}`,
              recordedAt: nowIso,
              observerName: actor,
              eventKind: approveRelease ? 'QA Approval' : 'Completion',
              observation: approveRelease
                ? 'Curing completed and formally approved by QA'
                : 'Curing vessel emptied — submitted for final QA inspection',
            };
            timelineEvent = createTimelineEvent({
              batchId,
              eventType: approveRelease ? 'CURING_QA_APPROVED' : 'CURING_COMPLETED',
              actorName: actor,
              actorRole: activeStaff?.role ?? 'QA Inspector',
              previousValue: b.curing.status,
              newValue: approveRelease ? 'Completed' : 'Quality Review Required',
              reason: obsEntry.observation,
            });
            const actualComp = b.curing.actualCompletionDate ?? nowIso;
            updatedBatch = {
              ...b,
              curing: {
                ...b.curing,
                actualCompletionDate: actualComp,
                finalApprovalDate: approveRelease ? nowIso : b.curing.finalApprovalDate,
                approvedBy: approveRelease ? actor : b.curing.approvedBy,
                status: approveRelease ? 'Completed' : 'Quality Review Required',
                observationLogs: [obsEntry, ...(b.curing.observationLogs ?? [])],
              },
              dates: b.dates ? { ...b.dates, curingCompletionDate: actualComp } : b.dates,
              dateHistory: [...newEntries, ...(b.dateHistory ?? [])],
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: approveRelease
            ? 'Curing completed and QA approved'
            : 'Curing completed — awaiting QA review',
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: approveRelease
              ? `Approved curing completion for ${batchId}`
              : `Marked curing complete pending QA review for ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          set({ auditLogs: [audit, ...get().auditLogs] });
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, newEntries, undefined, [], timelineEvent)
            .catch(() => {});
        }
        return { ok: true };
      },

      updateBatchQualityCheck: (batchId, checkId, status, notes, actorName) => {
        get().evaluateBatchQualityCheck(batchId, checkId, {
          status,
          actualResult: status === 'Pass' ? 'Within specification' : notes || status,
          notes,
          approvalStatus: status === 'Pass' ? 'Approved' : status === 'Fail' ? 'Rejected' : 'Pending',
        });
      },

      evaluateBatchQualityCheck: (batchId, checkId, payload) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        if (payload.approvalStatus === 'Approved' || payload.approvalStatus === 'Rejected') {
          const auth = isAuthorizedQaApprover(activeStaff?.role, get().role);
          if (!auth.authorized) {
            set({ toastMessage: auth.reason || 'Authorised QA Inspector or Supervisor required' });
            return { ok: false, error: auth.reason };
          }
        }
        const actor = activeStaff?.fullName ?? get().customerUser?.fullName ?? 'QA Inspector';
        const nowIso = new Date().toISOString();
        let updatedBatch: ProductionBatch | undefined;
        let timelineEvent: ReturnType<typeof createTimelineEvent> | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.qualityPlan) return b;
            const nextQuality = b.qualityPlan.map((q) => {
              if (q.id !== checkId) return q;
              timelineEvent = createTimelineEvent({
                batchId,
                eventType: 'QUALITY_CHECK_EVALUATED',
                actorName: actor,
                actorRole: activeStaff?.role ?? 'QA Inspector',
                previousValue: `${q.name}: ${q.status}`,
                newValue: `${payload.status} (${payload.approvalStatus ?? q.approvalStatus ?? 'Pending'})`,
                reason: payload.correctiveAction || payload.notes || payload.actualResult || q.name,
              });
              return {
                ...q,
                expectedCriteria: payload.expectedCriteria ?? q.expectedCriteria ?? q.acceptanceCriteria,
                actualResult: payload.actualResult ?? q.actualResult,
                status: payload.status,
                notes: payload.notes ?? q.notes,
                evidenceUri: payload.evidenceUri ?? q.evidenceUri,
                correctiveAction: payload.correctiveAction ?? q.correctiveAction,
                reinspectionResult: payload.reinspectionResult ?? q.reinspectionResult,
                reinspectedAt: payload.reinspectionResult ? nowIso : q.reinspectedAt,
                approvalStatus: payload.approvalStatus ?? q.approvalStatus ?? 'Pending',
                checkedBy: actor,
                checkedAt: nowIso,
              };
            });
            const allApproved = nextQuality.filter((q) => q.applicable).every((q) => q.approvalStatus === 'Approved');
            updatedBatch = {
              ...b,
              qualityPlan: nextQuality,
              dates:
                allApproved && b.dates
                  ? { ...b.dates, finalQualityApprovalDate: nowIso }
                  : b.dates,
              timelineEvents: timelineEvent ? [timelineEvent, ...(b.timelineEvents ?? [])] : b.timelineEvents,
            };
            return updatedBatch;
          }),
          toastMessage: `Quality check updated (${payload.status})`,
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Evaluated quality check ${checkId} (${payload.status}) on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          set({ auditLogs: [audit, ...get().auditLogs] });
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, [], undefined, [], timelineEvent)
            .catch(() => {});
        }
        return { ok: true };
      },

      updateBatchPackagingExecution: (batchId, patch, actorName) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const actor = actorName ?? activeStaff?.fullName ?? get().customerUser?.fullName ?? 'Packaging Lead';
        let updatedBatch: ProductionBatch | undefined;
        const newEntries: BatchDateHistoryEntry[] = [];

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId || !b.packagingPlan) return b;
            if (patch.startDate && !b.packagingPlan.startDate) {
              newEntries.push({
                id: `dh-pkg-start-${Date.now()}`,
                domain: 'packaging',
                eventLabel: 'Packaging started',
                dateKind: 'actual',
                recordedAt: patch.startDate,
                actorName: actor,
              });
            }
            if (patch.fillingDate && !b.packagingPlan.fillingDate) {
              newEntries.push({
                id: `dh-pkg-fill-${Date.now()}`,
                domain: 'packaging',
                eventLabel: 'Jar filling recorded',
                dateKind: 'actual',
                recordedAt: patch.fillingDate,
                actorName: actor,
              });
            }
            if (patch.completionDate && !b.packagingPlan.completionDate) {
              newEntries.push({
                id: `dh-pkg-comp-${Date.now()}`,
                domain: 'packaging',
                eventLabel: 'Packaging completed',
                dateKind: 'actual',
                recordedAt: patch.completionDate,
                actorName: actor,
              });
            }
            if (patch.finalInspectionDate && !b.packagingPlan.finalInspectionDate) {
              newEntries.push({
                id: `dh-pkg-insp-${Date.now() + 1}`,
                domain: 'packaging',
                eventLabel: 'Final packaging inspection recorded',
                dateKind: 'actual',
                recordedAt: patch.finalInspectionDate,
                actorName: actor,
              });
            }
            const nextBatch: ProductionBatch = {
              ...b,
              packagingPlan: { ...b.packagingPlan, ...patch },
              dateHistory: [...newEntries, ...(b.dateHistory ?? [])],
            };
            const recipe = get().pickleRecipes.find(
              (r) => r.id === b.recipeId || r.productId === b.productId
            );
            const derived = deriveBatchDatesFromPackaging(nextBatch, recipe);
            updatedBatch = {
              ...nextBatch,
              manufacturingDate: derived.manufacturingDate ?? nextBatch.manufacturingDate,
              expiryDate: derived.expiryDate ?? nextBatch.expiryDate,
              dates: nextBatch.dates
                ? {
                    ...nextBatch.dates,
                    packagingDate: derived.packagingDate ?? nextBatch.dates.packagingDate,
                    manufacturingDate: derived.manufacturingDate ?? nextBatch.dates.manufacturingDate,
                    expiryDate: derived.expiryDate ?? nextBatch.dates.expiryDate,
                  }
                : undefined,
            };
            return updatedBatch;
          }),
          toastMessage: 'Packaging execution dates updated',
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Updated packaging execution on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, newEntries)
            .catch(() => {});
        }
      },

      upsertBatchPackagingLine: (batchId, lineInput) => {
        if (lineInput.jarsFilled < 0 || lineInput.acceptedJars < 0 || lineInput.rejectedJars < 0 || lineInput.packagingWastageKg < 0) {
          return { ok: false, error: 'Negative jar counts or wastage values are not allowed.' };
        }
        if (lineInput.acceptedJars + lineInput.rejectedJars > lineInput.jarsFilled) {
          return { ok: false, error: 'Accepted + rejected jars cannot exceed total filled jars.' };
        }
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const actor = activeStaff?.fullName ?? 'Packaging Lead';
        const lineId = lineInput.id || `pkg-${Date.now()}`;
        const jarGrams = lineInput.jarGrams || parseJarGrams(lineInput.jarSize);
        const newLine: BatchPackagingLine = {
          ...lineInput,
          id: lineId,
          jarGrams,
        };

        let updatedBatch: ProductionBatch | undefined;
        let timelineEvent: ReturnType<typeof createTimelineEvent> | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId) return b;
            const prevLines = b.packagingLines ?? [];
            const exists = prevLines.some((l) => l.id === lineId);
            const nextLines = exists
              ? prevLines.map((l) => (l.id === lineId ? newLine : l))
              : [...prevLines, newLine];

            const packagedKg = calculatePackagedKgFromLines(nextLines);
            const recipe = get().pickleRecipes.find((r) => r.id === b.recipeId || r.productId === b.productId);
            const tempBatch: ProductionBatch = { ...b, packagingLines: nextLines, packagedKg };
            const derived = deriveBatchDatesFromPackaging(tempBatch, recipe);

            const baseFinished = b.reconciliation?.finishedKg ?? (b.actualKg > 0 ? b.actualKg : b.targetKg);
            const nextRecon = computeBatchReconciliation({
              targetKg: b.targetKg,
              preparedKg: b.reconciliation?.preparedKg ?? b.preparedKg ?? b.targetKg,
              finishedKg: baseFinished,
              samplesKg: b.reconciliation?.samplesKg ?? b.samplesKg ?? 0,
              processWastageKg: b.reconciliation?.processWastageKg ?? b.wastageKg ?? 0,
              packagingLossKg: b.reconciliation?.packagingLossKg ?? 0,
              rejectedKg: b.reconciliation?.rejectedKg ?? b.rejectedKg ?? 0,
              packagingLines: nextLines,
              varianceExplanation: b.reconciliation?.varianceExplanation,
            });

            timelineEvent = createTimelineEvent({
              batchId,
              eventType: 'PACKAGING_LINE_SAVED',
              actorName: actor,
              actorRole: activeStaff?.role ?? 'Lead Operator',
              previousValue: '',
              newValue: `${newLine.jarSize}: ${newLine.acceptedJars} accepted jars (${packagedKg} kg)`,
              reason: `Batch code ${newLine.batchCode} · Lot ${newLine.materialLot}`,
            });

            updatedBatch = {
              ...tempBatch,
              reconciliation: nextRecon,
              manufacturingDate: derived.manufacturingDate ?? b.manufacturingDate,
              expiryDate: derived.expiryDate ?? b.expiryDate,
              dates: b.dates
                ? {
                    ...b.dates,
                    packagingDate: derived.packagingDate ?? b.dates.packagingDate,
                    manufacturingDate: derived.manufacturingDate ?? b.dates.manufacturingDate,
                    expiryDate: derived.expiryDate ?? b.dates.expiryDate,
                  }
                : undefined,
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: `Saved packaging line (${lineInput.jarSize})`,
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Saved ${lineInput.jarSize} packaging line on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, [], undefined, [], timelineEvent)
            .catch(() => {});
        }
        return { ok: true };
      },

      completeBatchPackagingLine: (batchId, lineId, finalInspectionPassed) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const auth = isAuthorizedQaApprover(activeStaff?.role, get().role);
        if (finalInspectionPassed && !auth.authorized) {
          set({ toastMessage: auth.reason || 'QA Inspector or Supervisor role required for packaging sign-off' });
          return { ok: false, error: auth.reason };
        }
        const actor = activeStaff?.fullName ?? 'QA Inspector';
        const nowIso = new Date().toISOString();
        const todayIso = getTodayIsoDate();
        let updatedBatch: ProductionBatch | undefined;
        let timelineEvent: ReturnType<typeof createTimelineEvent> | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId) return b;
            const nextLines = (b.packagingLines ?? []).map((l) =>
              l.id === lineId
                ? {
                    ...l,
                    packagingCompletionDate: l.packagingCompletionDate || todayIso,
                    fillingDate: l.fillingDate || todayIso,
                    finalInspectionPassed,
                    finalInspectionDate: nowIso,
                    approvedDate: finalInspectionPassed ? nowIso : undefined,
                    inspectorName: actor,
                  }
                : l
            );
            const recipe = get().pickleRecipes.find((r) => r.id === b.recipeId || r.productId === b.productId);
            const tempBatch: ProductionBatch = { ...b, packagingLines: nextLines };
            const derived = deriveBatchDatesFromPackaging(tempBatch, recipe);
            timelineEvent = createTimelineEvent({
              batchId,
              eventType: finalInspectionPassed ? 'PACKAGING_INSPECTION_PASSED' : 'PACKAGING_INSPECTION_FAILED',
              actorName: actor,
              actorRole: activeStaff?.role ?? 'QA Inspector',
              previousValue: 'Pending inspection',
              newValue: finalInspectionPassed ? `Approved (Mfg ${derived.manufacturingDate} / Exp ${derived.expiryDate})` : 'Failed inspection',
              reason: `Line ${lineId} inspected`,
            });
            updatedBatch = {
              ...tempBatch,
              manufacturingDate: derived.manufacturingDate ?? b.manufacturingDate,
              expiryDate: derived.expiryDate ?? b.expiryDate,
              dates: b.dates
                ? {
                    ...b.dates,
                    packagingDate: derived.packagingDate ?? b.dates.packagingDate,
                    manufacturingDate: derived.manufacturingDate ?? b.dates.manufacturingDate,
                    expiryDate: derived.expiryDate ?? b.dates.expiryDate,
                  }
                : undefined,
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: finalInspectionPassed
            ? 'Packaging inspection passed · Mfg & Expiry dates derived'
            : 'Packaging inspection failed',
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Final packaging inspection ${finalInspectionPassed ? 'PASSED' : 'FAILED'} on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, [], undefined, [], timelineEvent)
            .catch(() => {});
        }
        return { ok: true };
      },

      saveBatchReconciliation: (batchId, input) => {
        if (
          input.preparedKg < 0 ||
          input.finishedKg < 0 ||
          input.samplesKg < 0 ||
          input.processWastageKg < 0 ||
          input.packagingLossKg < 0 ||
          input.rejectedKg < 0
        ) {
          return { ok: false, error: 'Negative quantities are not permitted in reconciliation.' };
        }
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: 'Batch not found.' };

        const recon = computeBatchReconciliation({
          targetKg: batch.targetKg,
          preparedKg: input.preparedKg,
          finishedKg: input.finishedKg,
          samplesKg: input.samplesKg,
          processWastageKg: input.processWastageKg,
          packagingLossKg: input.packagingLossKg,
          rejectedKg: input.rejectedKg,
          packagingLines: batch.packagingLines ?? [],
          varianceExplanation: input.varianceExplanation,
        });

        if (recon.packagedKg > recon.acceptedKg + 0.05) {
          return {
            ok: false,
            error: `Packaged weight (${recon.packagedKg} kg) cannot exceed accepted yield (${recon.acceptedKg} kg). Prevented negative inventory.`,
          };
        }
        if (recon.requiresExplanation && recon.varianceExplanation.length < 5) {
          return {
            ok: false,
            error: `Variance (${recon.varianceKg > 0 ? '+' : ''}${recon.varianceKg} kg / ${recon.variancePct}%) exceeds 5% tolerance and requires a written explanation.`,
          };
        }

        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const actor = activeStaff?.fullName ?? 'Plant Supervisor';
        const timelineEvent = createTimelineEvent({
          batchId,
          eventType: 'RECONCILIATION_SAVED',
          actorName: actor,
          actorRole: activeStaff?.role ?? 'Supervisor',
          previousValue: `${batch.actualKg} kg`,
          newValue: `${recon.finishedKg} kg finished · ${recon.packagedKg} kg packaged`,
          reason: recon.varianceExplanation || 'Mass balance reconciled',
        });

        let updatedBatch: ProductionBatch | undefined;
        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId) return b;
            updatedBatch = {
              ...b,
              actualKg: recon.finishedKg,
              preparedKg: recon.preparedKg,
              samplesKg: recon.samplesKg,
              wastageKg: recon.processWastageKg,
              rejectedKg: recon.rejectedKg,
              packagedKg: recon.packagedKg,
              reconciliation: recon,
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: 'Finished product reconciliation saved',
        });

        if (updatedBatch) {
          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor,
            action: `Saved reconciliation (${recon.acceptedKg} kg accepted, ${recon.packagedKg} kg packaged) on ${batchId}`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          b2bSupabaseRepository
            .saveStructuredProductionBatch(updatedBatch, audit, [], undefined, [], timelineEvent)
            .catch(() => {});
        }
        return { ok: true, reconciliation: recon };
      },

      executeFinalBatchRelease: async (batchId, decision, reason) => {
        if (get().releaseLocks[batchId]) {
          return { ok: false, error: 'Release is already being processed for this batch.' };
        }
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch) return { ok: false, error: 'Production batch not found.' };
        if (batch.releasedAt || batch.status === 'COMPLETED') {
          return { ok: false, error: 'Batch has already been released. Duplicate release prevented.' };
        }

        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const auth = isAuthorizedQaApprover(activeStaff?.role, get().role);
        if (!auth.authorized || !activeStaff) {
          const msg = auth.reason || 'Only an active QA Inspector or Supervisor may perform final batch release.';
          set({ toastMessage: msg });
          return { ok: false, error: msg };
        }
        if (!reason || reason.trim().length < 5) {
          return { ok: false, error: 'Enter a formal approval, hold, or rejection reason (min 5 characters).' };
        }

        const approverRole = activeStaff.role as 'Supervisor' | 'QA Inspector';
        const nowIso = new Date().toISOString();
        set({ releaseLocks: { ...get().releaseLocks, [batchId]: true } });

        try {
          if (decision !== 'Approve & Release') {
            const nextStatus = decision === 'Reject Batch' ? 'REJECTED' : 'BLOCKED';
            const timelineEvent = createTimelineEvent({
              batchId,
              eventType: decision === 'Reject Batch' ? 'BATCH_REJECTED' : 'BATCH_PLACED_ON_HOLD',
              actorName: activeStaff.fullName,
              actorRole: approverRole,
              previousValue: batch.status,
              newValue: nextStatus,
              reason: reason.trim(),
            });
            const statusEntry: BatchStatusHistoryEntry = {
              id: `bsh-rel-${Date.now()}`,
              fromStatus: batch.status,
              toStatus: nextStatus,
              changedBy: activeStaff.fullName,
              reason: reason.trim(),
              createdAt: nowIso,
            };
            const releaseRecord: BatchReleaseDecisionRecord = {
              decision,
              approverName: activeStaff.fullName,
              approverRole,
              approvedAt: nowIso,
              reason: reason.trim(),
              releasedKg: 0,
              releasedJars: 0,
            };
            let updatedBatch: ProductionBatch | undefined;
            set({
              batches: get().batches.map((b) => {
                if (b.id !== batchId) return b;
                updatedBatch = {
                  ...b,
                  status: nextStatus,
                  releaseRecord,
                  statusHistory: [statusEntry, ...(b.statusHistory ?? [])],
                  timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
                };
                return updatedBatch;
              }),
              toastMessage: `Batch ${batchId}: ${decision}`,
            });
            if (updatedBatch) {
              const audit: AuditLogEntry = {
                id: `aud-${Date.now()}`,
                actor: activeStaff.fullName,
                action: `${decision} on ${batchId}: ${reason.trim()}`,
                targetId: batchId,
                timestamp: 'Just now',
              };
              await b2bSupabaseRepository.saveStructuredProductionBatch(
                updatedBatch,
                audit,
                [],
                statusEntry,
                [],
                timelineEvent
              );
            }
            return { ok: true };
          }

          const recipe = get().pickleRecipes.find((r) => r.id === batch.recipeId || r.productId === batch.productId);
          const readiness = evaluateBatchReleaseReadiness(batch, recipe, activeStaff.role);
          if (!readiness.canRelease) {
            const blockerMsg = readiness.blockers[0]?.detail || 'Batch has unresolved release blockers.';
            set({ toastMessage: blockerMsg });
            return { ok: false, error: blockerMsg };
          }

          const derived = deriveBatchDatesFromPackaging(batch, recipe);
          if (!derived.manufacturingDate || !derived.expiryDate) {
            return {
              ok: false,
              error: 'Recipe shelf life or completed packaging date is missing; cannot derive Mfg & Expiry dates.',
            };
          }

          const existingLotsForBatch = get().finishedInventoryLots.filter((l) => l.batchId === batchId);
          if (existingLotsForBatch.length > 0) {
            return { ok: false, error: 'Finished inventory lots already exist for this batch. Duplicate stock prevented.' };
          }

          const lines = (batch.packagingLines ?? []).filter(
            (l) => l.acceptedJars > 0 && l.finalInspectionPassed && Boolean(l.packagingCompletionDate)
          );
          const productCatalogMatch = get().customerProducts.find(
            (p) => p.id === (batch.productId || recipe?.productId)
          );
          const resolvedProductId = batch.productId || recipe?.productId || 'prod-avakaya';
          const storageInstructions =
            batch.packagingPlan?.storageInstructions ||
            recipe?.defaultPackaging.storageInstructions ||
            productCatalogMatch?.storage ||
            'Store in a cool dry place.';

          const createdLots: FinishedBatchInventoryLot[] = lines.map((line) => {
            const matchedSizePrice =
              productCatalogMatch?.sizes.find((s) => s.label.toLowerCase() === line.jarSize.toLowerCase())?.price ??
              productCatalogMatch?.price ??
              249;
            return {
              id: `${batchId}-${line.jarSize.replace(/\s+/g, '')}`,
              batchId,
              productId: resolvedProductId,
              productName: batch.productName,
              jarSize: line.jarSize,
              jarGrams: line.jarGrams,
              acceptedJars: line.acceptedJars,
              reservedJars: 0,
              soldJars: 0,
              sellingPrice: matchedSizePrice,
              manufacturingDate: derived.manufacturingDate!,
              expiryDate: derived.expiryDate!,
              batchCode: line.batchCode || batchId,
              labelVersion: line.labelVersion || batch.packagingPlan?.labelVersion || 'R1',
              storageInstructions,
              shelfLifeLabel: derived.shelfLifeLabel || recipe?.shelfLifeLabel || 'Per recipe specification',
              releasedAt: nowIso,
              releasedBy: activeStaff.fullName,
              publishedToShop: false,
              status: 'Released',
              statusReason: reason.trim(),
            };
          });

          const totalReleasedJars = createdLots.reduce((s, l) => s + l.acceptedJars, 0);
          const totalReleasedKg = calculatePackagedKgFromLines(lines);

          const releaseRecord: BatchReleaseDecisionRecord = {
            decision: 'Approve & Release',
            approverName: activeStaff.fullName,
            approverRole,
            approvedAt: nowIso,
            reason: reason.trim(),
            releasedKg: totalReleasedKg,
            releasedJars: totalReleasedJars,
            manufacturingDate: derived.manufacturingDate,
            expiryDate: derived.expiryDate,
          };

          const timelineEvent = createTimelineEvent({
            batchId,
            eventType: 'BATCH_RELEASED',
            actorName: activeStaff.fullName,
            actorRole: approverRole,
            previousValue: batch.status,
            newValue: `COMPLETED (${totalReleasedJars} jars / ${totalReleasedKg} kg)`,
            reason: `${reason.trim()} · Mfg ${derived.manufacturingDate} · Exp ${derived.expiryDate}`,
          });

          const statusEntry: BatchStatusHistoryEntry = {
            id: `bsh-rel-${Date.now()}`,
            fromStatus: batch.status,
            toStatus: 'COMPLETED',
            changedBy: activeStaff.fullName,
            reason: reason.trim(),
            createdAt: nowIso,
          };

          const dateEntry: BatchDateHistoryEntry = {
            id: `dh-rel-${Date.now()}`,
            domain: 'batch',
            eventLabel: `Batch approved & released (Mfg ${derived.manufacturingDate} · Exp ${derived.expiryDate})`,
            dateKind: 'actual',
            recordedAt: nowIso,
            actorName: activeStaff.fullName,
            note: `${totalReleasedJars} accepted jars released to finished inventory`,
          };

          const newFinishedGoods = [...get().finishedGoods];
          for (const lot of createdLots) {
            const skuCode = `${batchId}-${lot.jarSize.replace(/\s+/g, '').toUpperCase()}`;
            if (!newFinishedGoods.some((fg) => fg.sku === skuCode)) {
              newFinishedGoods.unshift({
                id: `fg-${lot.id}`,
                name: `${batch.productName} (${lot.jarSize})`,
                sku: skuCode,
                jarSize: lot.jarSize,
                inStockJars: lot.acceptedJars,
                reservedJars: 0,
                sellingPrice: lot.sellingPrice,
                batchRef: batchId,
                status: lot.acceptedJars < 30 ? 'Low stock' : 'Available',
              });
            }
          }

          let updatedBatch: ProductionBatch | undefined;
          set({
            batches: get().batches.map((b) => {
              if (b.id !== batchId) return b;
              updatedBatch = {
                ...b,
                status: 'COMPLETED',
                actualKg: totalReleasedKg,
                packagedKg: totalReleasedKg,
                manufacturingDate: derived.manufacturingDate,
                expiryDate: derived.expiryDate,
                releasedAt: nowIso,
                releasedBy: activeStaff.fullName,
                publishedToShop: false,
                releaseRecord,
                validations: b.validations.map((v) => ({ ...v, status: 'PASS' as const })),
                dates: b.dates
                  ? {
                      ...b.dates,
                      actualCompletionDate: nowIso,
                      batchReleaseDate: nowIso,
                      manufacturingDate: derived.manufacturingDate,
                      expiryDate: derived.expiryDate,
                    }
                  : undefined,
                dateHistory: [dateEntry, ...(b.dateHistory ?? [])],
                statusHistory: [statusEntry, ...(b.statusHistory ?? [])],
                timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
              };
              return updatedBatch;
            }),
            finishedInventoryLots: [...createdLots, ...get().finishedInventoryLots],
            finishedGoods: newFinishedGoods,
            toastMessage: `Batch ${batchId} released (${totalReleasedJars} jars)`,
          });

          const audit: AuditLogEntry = {
            id: `aud-${Date.now()}`,
            actor: activeStaff.fullName,
            action: `Approved & released ${batchId} (${totalReleasedJars} jars, Exp ${derived.expiryDate})`,
            targetId: batchId,
            timestamp: 'Just now',
          };
          set({ auditLogs: [audit, ...get().auditLogs] });

          if (updatedBatch) {
            await b2bSupabaseRepository.saveStructuredProductionBatch(
              updatedBatch,
              audit,
              [dateEntry],
              statusEntry,
              [],
              timelineEvent
            );
            await b2bSupabaseRepository.releaseProductionBatchRemote({
              batchId,
              approverName: activeStaff.fullName,
              approverRole,
              reason: reason.trim(),
              manufacturingDate: derived.manufacturingDate,
              expiryDate: derived.expiryDate,
              lots: createdLots,
            });
          }
          return { ok: true };
        } finally {
          const nextLocks = { ...get().releaseLocks };
          delete nextLocks[batchId];
          set({ releaseLocks: nextLocks });
        }
      },

      publishBatchToCustomerShop: async (batchId) => {
        const batch = get().batches.find((b) => b.id === batchId);
        if (!batch || batch.status !== 'COMPLETED' || !batch.releasedAt) {
          return { ok: false, error: 'Batch must be QA-approved and released before publishing to Customer Shop.' };
        }
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const auth = isAuthorizedQaApprover(activeStaff?.role, get().role);
        if (!auth.authorized || !activeStaff) {
          return { ok: false, error: auth.reason || 'QA Inspector or Supervisor role required.' };
        }
        const todayIso = getTodayIsoDate();
        if (batch.expiryDate && batch.expiryDate <= todayIso) {
          return { ok: false, error: 'Expired batch cannot be published to Customer Shop.' };
        }

        const matchingLots = get().finishedInventoryLots.filter((l) => l.batchId === batchId);
        if (matchingLots.length === 0) {
          return { ok: false, error: 'No finished inventory lots found for this batch.' };
        }

        const nowIso = new Date().toISOString();
        const timelineEvent = createTimelineEvent({
          batchId,
          eventType: 'SHOP_PUBLISHED',
          actorName: activeStaff.fullName,
          actorRole: activeStaff.role,
          previousValue: 'Released (Internal)',
          newValue: 'Published in Customer Shop',
          reason: `Linked ${matchingLots.length} finished lot(s) to existing catalog product without duplication`,
        });

        let updatedBatch: ProductionBatch | undefined;
        set({
          finishedInventoryLots: get().finishedInventoryLots.map((l) =>
            l.batchId === batchId && (l.status === 'Released' || l.status === 'Published')
              ? { ...l, status: 'Published', publishedToShop: true, publishedAt: l.publishedAt || nowIso }
              : l
          ),
          batches: get().batches.map((b) => {
            if (b.id !== batchId) return b;
            updatedBatch = {
              ...b,
              publishedToShop: true,
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: `${batch.productName} (${batchId}) is now live in Customer Shop`,
        });

        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor: activeStaff.fullName,
          action: `Published released batch ${batchId} to Customer Shop`,
          targetId: batchId,
          timestamp: 'Just now',
        };
        set({ auditLogs: [audit, ...get().auditLogs] });

        if (updatedBatch) {
          await b2bSupabaseRepository.saveStructuredProductionBatch(updatedBatch, audit, [], undefined, [], timelineEvent);
          await b2bSupabaseRepository.publishBatchToShopRemote({
            batchId,
            actorName: activeStaff.fullName,
            actorRole: activeStaff.role as 'QA Inspector' | 'Supervisor',
          });
        }
        return { ok: true };
      },

      updateReleasedBatchLotStatus: async (batchId, status, reason) => {
        const activeStaff = get().plantEmployees.find((e) => e.id === get().activePlantStaffId);
        const auth = isAuthorizedQaApprover(activeStaff?.role, get().role);
        if (!auth.authorized || !activeStaff) {
          return { ok: false, error: auth.reason || 'QA Inspector or Supervisor role required.' };
        }
        if (!reason || reason.trim().length < 4) {
          return { ok: false, error: 'Enter a formal reason for this lot status transition.' };
        }

        const timelineEvent = createTimelineEvent({
          batchId,
          eventType: `LOT_STATUS_${status.toUpperCase().replace(/\s+/g, '_')}`,
          actorName: activeStaff.fullName,
          actorRole: activeStaff.role,
          previousValue: 'Released / Published',
          newValue: status,
          reason: reason.trim(),
        });

        const isShopLive = status === 'Published';
        let updatedBatch: ProductionBatch | undefined;
        set({
          finishedInventoryLots: get().finishedInventoryLots.map((l) =>
            l.batchId === batchId
              ? { ...l, status, publishedToShop: isShopLive, statusReason: reason.trim() }
              : l
          ),
          batches: get().batches.map((b) => {
            if (b.id !== batchId) return b;
            updatedBatch = {
              ...b,
              publishedToShop: isShopLive,
              status: status === 'Blocked' || status === 'On Hold' || status === 'Recalled' ? 'BLOCKED' : b.status,
              timelineEvents: [timelineEvent, ...(b.timelineEvents ?? [])],
            };
            return updatedBatch;
          }),
          toastMessage: `Batch ${batchId} inventory marked ${status}`,
        });

        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor: activeStaff.fullName,
          action: `Updated released batch ${batchId} inventory status to ${status}: ${reason.trim()}`,
          targetId: batchId,
          timestamp: 'Just now',
        };
        set({ auditLogs: [audit, ...get().auditLogs] });

        if (updatedBatch) {
          await b2bSupabaseRepository.saveStructuredProductionBatch(updatedBatch, audit, [], undefined, [], timelineEvent);
          await b2bSupabaseRepository.updateFinishedLotStatusRemote(batchId, status, reason.trim());
        }
        return { ok: true };
      },

      updateBatchStatus: (batchId, status, reviewNote) => {
        let updatedBatch: ProductionBatch | undefined;
        const actor = get().customerUser?.fullName ?? 'K. Narayana (Owner)';
        const nowIso = new Date().toISOString();
        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor,
          action: reviewNote || `Updated batch status to ${status}`,
          targetId: batchId,
          timestamp: 'Just now',
        };
        let newStatusEntry: BatchStatusHistoryEntry | undefined;
        let newDateEntry: BatchDateHistoryEntry | undefined;

        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId) return b;
            const nextValidations =
              status === 'COMPLETED'
                ? b.validations.map((v) => ({ ...v, status: 'PASS' as const }))
                : b.validations;
            newStatusEntry = {
              id: `bsh-${Date.now()}`,
              fromStatus: b.status,
              toStatus: status,
              changedBy: actor,
              reason: reviewNote || `Status updated to ${status}`,
              createdAt: nowIso,
            };
            if (status === 'COMPLETED') {
              newDateEntry = {
                id: `dh-batch-comp-${Date.now()}`,
                domain: 'batch',
                eventLabel: 'Actual batch completion & QA release',
                dateKind: 'actual',
                recordedAt: nowIso,
                actorName: actor,
              };
            }
            updatedBatch = {
              ...b,
              status,
              actualKg: status === 'COMPLETED' ? b.targetKg : b.actualKg,
              validations: nextValidations,
              dates: b.dates
                ? {
                    ...b.dates,
                    actualCompletionDate:
                      status === 'COMPLETED' ? nowIso : b.dates.actualCompletionDate,
                  }
                : undefined,
              dateHistory: newDateEntry ? [newDateEntry, ...(b.dateHistory ?? [])] : b.dateHistory,
              statusHistory: [newStatusEntry, ...(b.statusHistory ?? [])],
            };
            return updatedBatch;
          }),
          auditLogs: [audit, ...get().auditLogs],
          toastMessage: `Batch ${batchId} updated to ${status}`,
        });
        if (updatedBatch) {
          b2bSupabaseRepository
            .saveStructuredProductionBatch(
              updatedBatch,
              audit,
              newDateEntry ? [newDateEntry] : [],
              newStatusEntry
            )
            .catch(() => {});
        }
      },

      saveDigitizedNotebookRecord: (input) => {
        const { approveImmediately, approvalNote, ...baseInput } = input;
        const summary = computeNotebookSummary(baseInput.entries);
        const nowIso = new Date().toISOString();
        const actor =
          baseInput.confirmedBy ||
          get().customerUser?.fullName ||
          get().manufacturerProfile?.contactPersonName ||
          'Manufacturer';
        const approvalStatus: NotebookApprovalStatus = approveImmediately
          ? 'Approved'
          : 'Pending Approval';
        const initialEvent: NotebookApprovalEvent = {
          id: `nba-${Date.now()}`,
          status: approvalStatus,
          actorName: actor,
          note:
            approvalNote?.trim() ||
            (approveImmediately
              ? 'Confirmed & approved by manufacturer for Demand Forecasting'
              : 'Saved OCR extraction pending manufacturer approval'),
          recordedAt: nowIso,
        };
        const sourceFingerprint = computeNotebookFingerprint(
          baseInput.entries,
          nowIso.slice(0, 10)
        );
        const saved: NotebookDigitizationRecord = {
          ...baseInput,
          id: `nb-${Date.now()}`,
          calculatedTotalQty: summary.totalQty,
          calculatedTotalSales: summary.totalSales,
          createdAt: nowIso,
          approvalStatus,
          approvedBy: approveImmediately ? actor : undefined,
          approvedAt: approveImmediately ? nowIso : undefined,
          approvalNote: initialEvent.note,
          approvalHistory: [initialEvent],
          sourceFingerprint,
        };
        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor,
          action: `${approveImmediately ? 'Approved' : 'Saved pending'} digitized notebook "${saved.title}" (${saved.entries.length} rows, ₹${summary.totalSales.toLocaleString('en-IN')})`,
          targetId: saved.id,
          timestamp: 'Just now',
        };
        set({
          digitizedNotebooks: [saved, ...get().digitizedNotebooks],
          auditLogs: [audit, ...get().auditLogs],
          toastMessage: approveImmediately
            ? `Approved "${saved.title}" (${saved.entries.length} rows) for Demand Forecasting.`
            : `Saved "${saved.title}" as Pending Approval (excluded from forecast until approved).`,
        });
        b2bSupabaseRepository.upsertNotebookDigitization(saved).catch(() => {});
        return saved;
      },

      updateNotebookApprovalStatus: (recordId, status, note) => {
        const existing = get().digitizedNotebooks.find((n) => n.id === recordId);
        if (!existing) {
          return { ok: false, error: 'Digitized notebook record not found.' };
        }
        const nowIso = new Date().toISOString();
        const actor =
          get().customerUser?.fullName ||
          get().manufacturerProfile?.contactPersonName ||
          get().manufacturerProfile?.companyName ||
          'Manufacturer Owner';
        const cleanNote =
          note?.trim() ||
          (status === 'Approved'
            ? 'Manufacturer verified & approved for Demand Forecasting'
            : status === 'Rejected'
            ? 'Rejected and excluded from Demand Forecasting'
            : 'Reverted to Pending Approval');
        const nextEvent: NotebookApprovalEvent = {
          id: `nba-${Date.now()}`,
          status,
          actorName: actor,
          note: cleanNote,
          recordedAt: nowIso,
        };
        const updated: NotebookDigitizationRecord = {
          ...existing,
          approvalStatus: status,
          approvedBy: status === 'Approved' ? actor : existing.approvedBy,
          approvedAt: status === 'Approved' ? nowIso : existing.approvedAt,
          approvalNote: cleanNote,
          approvalHistory: [nextEvent, ...(existing.approvalHistory ?? [])],
        };
        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor,
          action: `Set notebook "${existing.title}" approval status to ${status}`,
          targetId: recordId,
          timestamp: 'Just now',
        };
        set({
          digitizedNotebooks: get().digitizedNotebooks.map((n) =>
            n.id === recordId ? updated : n
          ),
          auditLogs: [audit, ...get().auditLogs],
          toastMessage:
            status === 'Approved'
              ? `"${existing.title}" approved for Demand Forecasting.`
              : `"${existing.title}" marked ${status}.`,
        });
        b2bSupabaseRepository.upsertNotebookDigitization(updated).catch(() => {});
        return { ok: true };
      },

      prefillBatchDraftFromForecast: ({
        productId,
        recipeId,
        recommendedKg,
        forecastSummaryNote,
      }) => {
        const recipes = get().pickleRecipes;
        const recipe =
          recipes.find((r) => r.id === recipeId && r.approvalStatus === 'Approved') ??
          recipes.find((r) => r.productId === productId && r.approvalStatus === 'Approved');
        if (!recipe) {
          return {
            ok: false,
            error: 'No Approved recipe found for this product. Approve a recipe before creating a batch.',
          };
        }
        const safeTargetKg = Math.max(1, roundQty(recommendedKg));
        const lots = get().inventoryLots;
        const fresh = createInitialBatchDraft(
          get().batches.map((b) => b.id),
          recipe,
          lots
        );
        const scaledAllocations = buildScaledAllocations(
          recipe,
          safeTargetKg,
          fresh.lotPicksByIngredient,
          [],
          lots
        );
        const plannedJars = estimatePlannedJars(
          safeTargetKg,
          fresh.packaging.jarSize
        );
        const prefilled: BatchCreationDraft = {
          ...fresh,
          currentStep: 1,
          targetKg: safeTargetKg,
          allocations: scaledAllocations,
          productionNotes: forecastSummaryNote,
          packaging: {
            ...fresh.packaging,
            plannedJars,
          },
        };
        set({
          batchCreationDraft: prefilled,
          toastMessage: `Prefilled 6-step batch wizard for ${recipe.productName} (${safeTargetKg} kg). Review and submit when ready.`,
        });
        return { ok: true };
      },

      createManufacturerPO: (supplierName, ingredientName, qtyKg, pricePerKg) => {
        const po: SupplierOrder = {
          id: `PO-2026-${Math.floor(85 + Math.random() * 900)}`,
          manufacturerName: supplierName,
          address: 'Jeedimetla Industrial Area, Hyderabad 500055',
          createdDate: '16 Jun 2026',
          deliveryBy: '23 June 2026',
          ingredientName,
          grade: 'Grade A',
          lotId: 'LOT-NEW-2026',
          quantityKg: qtyKg,
          pricePerKg,
          deliveryCharge: 3500,
          totalValue: qtyKg * pricePerKg + 3500,
          paymentTerms: '50% advance · Balance in 15 days',
          status: 'NEW',
          image: IMAGES.mango,
        };
        set({
          supplierOrders: [po, ...get().supplierOrders],
          toastMessage: `Purchase order ${po.id} sent to ${supplierName}`,
        });
        b2bSupabaseRepository.upsertSupplierOrder(po).catch(() => {});
        return po;
      },

      updateComplaintSeverity: (id, severity, category) => {
        set({
          manufacturerComplaints: get().manufacturerComplaints.map((c) =>
            c.id === id
              ? {
                  ...c,
                  severity,
                  suggestedCategory: category ?? c.suggestedCategory,
                }
              : c
          ),
          toastMessage: `Complaint ${id} updated`,
        });
        b2bSupabaseRepository.updateComplaintSeverity(id, severity, category).catch(() => {});
      },

      loadRegisteredFpos: async () => {
        set({ fpoLoading: true, fpoDataError: null });
        const res = await b2bSupabaseRepository.fetchRegisteredFposForProcurement();
        set({
          registeredFpos: res.fpos,
          fpoDataError: res.error ?? null,
          fpoMigrationPending: Boolean(res.migrationPending),
          fpoLoading: false,
        });
        // Re-evaluate existing procurement requests with fresh Supabase FPO data
        const reqs = get().procurementRequests;
        if (reqs.length > 0 && res.fpos.length > 0) {
          const nextMap: Record<string, FpoRankingResult[]> = { ...get().fpoRankingsByRequest };
          for (const req of reqs) {
            nextMap[req.id] = evaluateFposForRequirement(req, res.fpos);
          }
          set({ fpoRankingsByRequest: nextMap });
        }
        return res.fpos;
      },

      evaluateAndSaveProcurementRequest: async (input) => {
        const validation = validateProcurementRequirementInput(input);
        if (!validation.valid) {
          return { ok: false, results: [], dispatchedCount: 0, error: validation.error };
        }

        const manufacturerId = input.manufacturerId ?? get().customerUser?.id;
        if (!manufacturerId) {
          return {
            ok: false,
            results: [],
            dispatchedCount: 0,
            error: 'Authenticated manufacturer session is required to submit a procurement request.',
          };
        }

        if (!b2bSupabaseRepository.isConfigured()) {
          return {
            ok: false,
            results: [],
            dispatchedCount: 0,
            error: 'Supabase connection is not configured. Cannot persist procurement request.',
          };
        }

        set({ fpoLoading: true, fpoDataError: null });
        const fetched = await b2bSupabaseRepository.fetchRegisteredFposForProcurement();
        if (fetched.error) {
          set({
            fpoLoading: false,
            fpoDataError: fetched.error,
            fpoMigrationPending: Boolean(fetched.migrationPending),
          });
          return {
            ok: false,
            results: [],
            dispatchedCount: 0,
            error: `Unable to load registered FPOs from Supabase: ${fetched.error}`,
          };
        }

        const fpos = fetched.fpos;
        set({
          registeredFpos: fpos,
          fpoMigrationPending: Boolean(fetched.migrationPending),
        });

        const prevReqs = get().procurementRequests;
        const prevRankings = get().fpoRankingsByRequest;
        const manufacturerName =
          get().manufacturerProfile?.companyName ||
          get().customerUser?.fullName ||
          'Manufacturer';

        const nowIso = new Date().toISOString();
        const req: ProcurementRequirement = {
          ...input,
          manufacturerId,
          status: input.status ?? 'EVALUATED',
          createdAt: input.createdAt ?? nowIso,
          updatedAt: nowIso,
        };

        const results = evaluateFposForRequirement(req, fpos);

        // Step 1: Persist procurement_requests in Supabase first (never local-only)
        const saveReq = await b2bSupabaseRepository.saveProcurementRequest(req, manufacturerName);
        if (!saveReq.ok) {
          set({
            fpoLoading: false,
            fpoDataError: saveReq.error ?? 'Unable to save procurement request',
          });
          return {
            ok: false,
            results,
            dispatchedCount: 0,
            error: saveReq.error ?? 'Unable to save procurement request in Supabase.',
          };
        }

        // Step 2: Persist fpo_ranking_results in Supabase
        const saveRanks = await b2bSupabaseRepository.saveFpoRankingResults(req.id, results);
        if (!saveRanks.ok) {
          set({
            fpoLoading: false,
            fpoDataError: saveRanks.error ?? 'Unable to save FPO ranking results',
          });
          return {
            ok: false,
            results,
            dispatchedCount: 0,
            error: saveRanks.error ?? 'Saved request, but failed to persist FPO ranking results.',
          };
        }

        // Step 3: Atomically dispatch to matched eligible & partially eligible suppliers + notify them
        const dispatchRes = await b2bSupabaseRepository.dispatchProcurementRequestToFpos(
          req.id,
          results
        );
        if (dispatchRes.migrationPending) {
          set({ marketplaceMigrationPending: true });
        }
        if (dispatchRes.error) {
          set({
            fpoLoading: false,
            fpoDataError: dispatchRes.error,
          });
          return {
            ok: false,
            results,
            dispatchedCount: 0,
            error: `Saved request, but failed to dispatch and notify matching FPOs: ${dispatchRes.error}`,
          };
        }

        const dispatchedCount = dispatchRes.dispatchedCount;
        const exists = prevReqs.some((r) => r.id === req.id);
        const nextReqs = exists
          ? prevReqs.map((r) => (r.id === req.id ? req : r))
          : [req, ...prevReqs];

        set({
          procurementRequests: nextReqs,
          fpoRankingsByRequest: {
            ...prevRankings,
            [req.id]: results,
          },
          fpoLoading: false,
          fpoDataError: null,
          toastMessage:
            dispatchedCount > 0
              ? `Saved & dispatched to ${dispatchedCount} matching FPO${dispatchedCount === 1 ? '' : 's'} (out of ${results.length} evaluated)`
              : `Saved requirement · 0 eligible FPOs currently match ${req.rawMaterial}`,
        });

        get().loadMarketplaceData().catch(() => {});
        return { ok: true, results, dispatchedCount };
      },

      removeProcurementRequest: async (requestId) => {
        const res = await b2bSupabaseRepository.deleteProcurementRequest(requestId);
        const nextMap = { ...get().fpoRankingsByRequest };
        delete nextMap[requestId];
        set({
          procurementRequests: get().procurementRequests.filter((r) => r.id !== requestId),
          fpoRankingsByRequest: nextMap,
          toastMessage: res.ok ? 'Procurement request removed' : res.error ?? 'Removed locally',
        });
        return res;
      },

      requestFpoQuoteAction: async ({ request, ranking, packaging, note }) => {
        const manufacturerName =
          get().manufacturerProfile?.companyName ||
          get().customerUser?.fullName ||
          'Manufacturer';
        const res = await b2bSupabaseRepository.requestFpoQuote({
          request,
          ranking,
          manufacturerName,
          packaging,
          note,
        });
        if (res.error || !res.quotation) {
          return { ok: false, error: res.error ?? 'Failed to send quote request' };
        }
        set({
          quotations: [res.quotation, ...get().quotations],
          procurementRequests: get().procurementRequests.map((r) =>
            r.id === request.id ? { ...r, status: 'QUOTED' } : r
          ),
          toastMessage: `RFQ ${res.quotation.id} sent to ${ranking.fpoName} & delivered to Incoming Requests`,
        });
        get().loadMarketplaceData().catch(() => {});
        return { ok: true };
      },

      issueFpoPurchaseOrderAction: async ({
        request,
        ranking,
        quantity,
        deliveryCharge,
        paymentTerms,
      }) => {
        if (ranking.verificationStatus !== 'Verified') {
          return {
            ok: false,
            error:
              'Direct POs are blocked until FPO verification is approved. Use Request Quote to negotiate first.',
          };
        }

        const res = await b2bSupabaseRepository.issueFpoPurchaseOrder({
          request,
          ranking,
          quantity,
          deliveryCharge,
          paymentTerms,
        });
        if (res.error || !res.order) {
          return { ok: false, error: res.error ?? 'Unable to issue purchase order' };
        }

        const createdOrder = res.order;
        set({
          supplierOrders: [createdOrder, ...get().supplierOrders],
          procurementRequests: get().procurementRequests.map((r) =>
            r.id === request.id ? { ...r, status: 'ORDERED' } : r
          ),
          toastMessage: `PO ${createdOrder.id} issued to ${ranking.fpoName}`,
        });

        // Refresh FPO inventory & rankings after atomic stock deduction
        await get().loadRegisteredFpos();
        await get().loadMarketplaceData();
        return { ok: true, order: createdOrder };
      },

      issueSplitFpoPurchaseOrdersAction: async ({ request, plan, paymentTerms }) => {
        const fpoById = new Map(get().registeredFpos.map((f) => [f.id, f]));
        const unverified = plan.allocations.find(
          (a) => fpoById.get(a.fpoId)?.verificationStatus !== 'Verified'
        );
        if (unverified) {
          return {
            ok: false,
            error: `Direct POs are blocked for unverified FPO "${unverified.fpoName}". Remove unverified FPOs or negotiate via Quote first.`,
          };
        }

        const res = await b2bSupabaseRepository.issueSplitFpoPurchaseOrders({
          request,
          plan,
          paymentTerms,
        });
        if (res.error || !res.orders) {
          return { ok: false, error: res.error ?? 'Unable to issue split purchase orders' };
        }
        const nextStatus: ProcurementRequirement['status'] = plan.isFullyCovered
          ? 'ORDERED'
          : 'PARTIALLY_ORDERED';

        set({
          supplierOrders: [...res.orders, ...get().supplierOrders],
          procurementRequests: get().procurementRequests.map((r) =>
            r.id === request.id ? { ...r, status: nextStatus } : r
          ),
          toastMessage: `${res.orders.length} split POs issued (${plan.allocatedQuantity} ${plan.unit})`,
        });

        await get().loadRegisteredFpos();
        await get().loadMarketplaceData();
        return { ok: true, orders: res.orders };
      },

      loadMarketplaceData: async () => {
        if (!b2bSupabaseRepository.isConfigured()) return;
        set({ marketplaceLoading: true, marketplaceDataError: null });
        try {
          const [
            myListingsRes,
            activeListingsRes,
            incomingRes,
            matchesRes,
            quotesRes,
            procNotifsRes,
            baseNotifsRes,
          ] = await Promise.all([
            b2bSupabaseRepository.fetchMyFpoListings(),
            b2bSupabaseRepository.fetchActiveMarketplaceListings(),
            b2bSupabaseRepository.fetchIncomingManufacturerRequests(),
            b2bSupabaseRepository.fetchManufacturerListingMatches(),
            b2bSupabaseRepository.fetchFpoQuotes(),
            b2bSupabaseRepository.fetchProcurementNotifications(),
            b2bSupabaseRepository.hydrateNotifications(),
          ]);

          const migrationPending = Boolean(
            myListingsRes.migrationPending ||
              activeListingsRes.migrationPending ||
              incomingRes.migrationPending
          );

          const activeRole = get().role;
          const prioritizedError =
            activeRole === 'supplier'
              ? incomingRes.error || myListingsRes.error || quotesRes.error || procNotifsRes.error
              : activeListingsRes.error ||
                matchesRes.error ||
                quotesRes.error ||
                procNotifsRes.error;

          const nextProcNotifs = procNotifsRes.error
            ? get().procurementNotifications
            : dedupeById(procNotifsRes.notifications);

          const baseNotifs = baseNotifsRes !== null ? baseNotifsRes : get().notifications;
          const mergedNotifs = mergeNotificationsWithProcurement(
            baseNotifs,
            nextProcNotifs
          );

          set({
            myFpoListings: myListingsRes.error ? get().myFpoListings : dedupeById(myListingsRes.listings),
            marketplaceListings: activeListingsRes.error
              ? get().marketplaceListings
              : dedupeById(activeListingsRes.listings),
            incomingRequests: incomingRes.error
              ? get().incomingRequests
              : dedupeById(incomingRes.requests),
            listingMatches: matchesRes.error ? get().listingMatches : dedupeById(matchesRes.matches),
            fpoQuotes: quotesRes.error ? get().fpoQuotes : dedupeById(quotesRes.quotes),
            procurementNotifications: nextProcNotifs,
            notifications: mergedNotifs,
            marketplaceDataError: prioritizedError ?? null,
            marketplaceMigrationPending: migrationPending,
            marketplaceLoading: false,
          });
        } catch (e: any) {
          set({
            marketplaceLoading: false,
            marketplaceDataError: e?.message ?? 'Unable to synchronize marketplace data',
          });
        }
      },

      publishFpoListingAction: async (listingInput) => {
        const userId = get().customerUser?.id || 'fpo-self';
        const fpoName =
          get().supplierProfile?.orgName || get().customerUser?.fullName || 'Registered FPO';
        const openRequests = await b2bSupabaseRepository.fetchOpenRequestsForMatching();

        const previewListing: FpoProductListing = {
          ...listingInput,
          id: listingInput.id || `lst-preview-${Date.now()}`,
          fpoId: userId,
          fpoName,
          reservedQuantity: 0,
          status: 'ACTIVE',
          verificationStatus: get().supplierProfile?.verificationStatus ?? 'Pending',
          docsVerified: get().supplierProfile?.verificationStatus === 'Verified',
        };

        const matches = matchListingToOpenRequests(previewListing, openRequests);

        const res = await b2bSupabaseRepository.publishFpoListingAndMatch({
          listing: listingInput,
          matches,
        });

        if (res.migrationPending) {
          set({ marketplaceMigrationPending: true });
        }

        if (res.error || !res.listing) {
          return {
            ok: false,
            notifiedCount: 0,
            error: res.error ?? 'Unable to publish raw material listing',
          };
        }

        const saved = res.listing;
        set({
          myFpoListings: [saved, ...get().myFpoListings.filter((l) => l.id !== saved.id)],
          marketplaceListings: [
            saved,
            ...get().marketplaceListings.filter((l) => l.id !== saved.id),
          ],
          toastMessage:
            matches.length > 0
              ? `Published ${saved.rawMaterial} · Notified ${matches.length} matching manufacturer${matches.length === 1 ? '' : 's'}`
              : `Published ${saved.rawMaterial} to Supplier Marketplace`,
        });

        await Promise.all([
          get().hydrateB2BFromSupabase(),
          get().loadMarketplaceData(),
        ]);

        return { ok: true, listing: saved, notifiedCount: matches.length };
      },

      respondToIncomingRequestAction: async (params) => {
        const res = await b2bSupabaseRepository.respondToIncomingRequest(params);
        if (res.error || !res.quote) {
          return { ok: false, error: res.error ?? 'Failed to respond to request' };
        }
        const statusLabel =
          params.action === 'DECLINE'
            ? 'declined'
            : params.action === 'DRAFT'
            ? 'saved as draft'
            : 'submitted to manufacturer';
        set({
          fpoQuotes: [res.quote, ...get().fpoQuotes.filter((q) => q.id !== res.quote!.id)],
          toastMessage: `Quotation ${statusLabel}`,
        });
        await get().loadMarketplaceData();
        return { ok: true, quote: res.quote };
      },

      markIncomingRequestViewedAction: async (recipientId) => {
        const target = get().incomingRequests.find((r) => r.id === recipientId);
        if (!target || target.status !== 'NEW') return;
        set({
          incomingRequests: get().incomingRequests.map((r) =>
            r.id === recipientId ? { ...r, status: 'VIEWED' } : r
          ),
        });
        await b2bSupabaseRepository.markIncomingRequestViewed(recipientId);
      },

      respondToListingQuoteAction: async (params) => {
        const res = await b2bSupabaseRepository.respondToListingQuote(params);
        if (res.error || !res.quote) {
          return { ok: false, error: res.error ?? 'Failed to respond to supply inquiry' };
        }
        set({
          fpoQuotes: [res.quote, ...get().fpoQuotes.filter((q) => q.id !== res.quote!.id)],
          toastMessage:
            params.action === 'DECLINE'
              ? 'Supply inquiry declined'
              : params.action === 'ACCEPT'
              ? 'Supply inquiry accepted'
              : 'Quotation sent to manufacturer',
        });
        await get().loadMarketplaceData();
        return { ok: true, quote: res.quote };
      },

      requestSupplyFromListingAction: async ({
        listing,
        quantity,
        targetPrice,
        deliveryBy,
        paymentTerms,
        notes,
        requestId,
      }) => {
        const res = await b2bSupabaseRepository.requestSupplyFromListing({
          listingId: listing.id,
          quantity,
          targetPrice,
          deliveryBy,
          paymentTerms,
          notes,
          requestId,
        });
        if (res.error || !res.quote) {
          return { ok: false, error: res.error ?? 'Unable to send supply request' };
        }
        set({
          fpoQuotes: [res.quote, ...get().fpoQuotes.filter((q) => q.id !== res.quote!.id)],
          toastMessage: `Supply request sent to ${listing.fpoName}`,
        });
        await get().loadMarketplaceData();
        return { ok: true, quote: res.quote };
      },

      createPoFromListingAction: async ({
        listing,
        quantity,
        deliveryBy,
        deliveryAddress,
        deliveryCharge,
        paymentTerms,
        requestId,
      }) => {
        if (listing.verificationStatus !== 'Verified') {
          return {
            ok: false,
            error:
              'Direct POs are blocked until FPO verification is approved. Use Request Supply / Negotiate Quote instead.',
          };
        }
        const res = await b2bSupabaseRepository.createPoFromMarketplaceListing({
          listingId: listing.id,
          quantity,
          deliveryBy,
          deliveryAddress,
          deliveryCharge,
          paymentTerms,
          requestId,
        });
        if (res.error || !res.order) {
          return { ok: false, error: res.error ?? 'Unable to issue purchase order' };
        }
        set({
          supplierOrders: [res.order, ...get().supplierOrders],
          toastMessage: `PO ${res.order.id} issued to ${listing.fpoName}`,
        });
        await Promise.all([
          get().loadMarketplaceData(),
          get().loadRegisteredFpos(),
        ]);
        return { ok: true, order: res.order };
      },

      advanceMarketplacePoStatusAction: async (orderId, nextStatus) => {
        await b2bSupabaseRepository.updateMarketplacePoStatus(orderId, nextStatus);
        await get().loadMarketplaceData();
      },

      setActiveConversation: (activeConversationId) => set({ activeConversationId }),

      sendChatMessage: (conversationId, text, attachment) => {
        const msg: ChatMessage = {
          id: `msg-${Date.now()}`,
          conversationId,
          from: 'me',
          text,
          time: 'Now',
          state: 'Sent',
          ...attachment,
        };
        set({
          chatMessages: [...get().chatMessages, msg],
          conversations: get().conversations.map((c) =>
            c.id === conversationId
              ? { ...c, lastMessage: text, timestamp: 'Now', unreadCount: 0 }
              : c
          ),
        });
        b2bSupabaseRepository.sendChatMessage(msg).catch(() => {});
      },

      markNotificationRead: (id) => {
        set({
          notifications: get().notifications.map((n) =>
            n.id === id ? { ...n, unread: false } : n
          ),
          procurementNotifications: get().procurementNotifications.map((n) =>
            n.id === id ? { ...n, isRead: true } : n
          ),
        });
        b2bSupabaseRepository.markNotificationRead(id).catch(() => {});
        b2bSupabaseRepository.markProcurementNotificationRead(id).catch(() => {});
      },

      markAllNotificationsRead: (role) => {
        set({
          notifications: get().notifications.map((n) =>
            n.role === role ? { ...n, unread: false } : n
          ),
          procurementNotifications: get().procurementNotifications.map((n) =>
            n.recipientRole === role ? { ...n, isRead: true } : n
          ),
          toastMessage: 'All notifications marked as read',
        });
        b2bSupabaseRepository.markAllNotificationsRead(role).catch(() => {});
        if (role === 'supplier' || role === 'manufacturer') {
          b2bSupabaseRepository.markAllProcurementNotificationsRead(role).catch(() => {});
        }
      },

      addWholesaleShop: (input) => {
        const newShop: WholesaleShopProspect = {
          ...input,
          id: `shop-${Date.now()}`,
          contactHistory: [],
        };
        set({
          wholesaleShops: [newShop, ...get().wholesaleShops],
          toastMessage: `Saved shop prospect: ${newShop.shopName}`,
        });
        b2bSupabaseRepository.upsertWholesaleShop(newShop).catch(() => {});
        return newShop;
      },
      updateWholesaleShop: (id, patch) => {
        const updatedShops = get().wholesaleShops.map((s) => (s.id === id ? { ...s, ...patch } : s));
        set({
          wholesaleShops: updatedShops,
          toastMessage: 'Updated shop details',
        });
        const target = updatedShops.find((s) => s.id === id);
        if (target) b2bSupabaseRepository.upsertWholesaleShop(target).catch(() => {});
      },
      addWholesaleShopContactNote: (shopId, actor, action, note) => {
        const log = { id: `log-${Date.now()}`, date: getTodayIsoDate(), actor, action, note };
        const updatedShops = get().wholesaleShops.map((s) =>
          s.id === shopId ? { ...s, lastContactDate: getTodayIsoDate(), contactHistory: [log, ...s.contactHistory] } : s
        );
        set({
          wholesaleShops: updatedShops,
          toastMessage: 'Added contact log note',
        });
        const target = updatedShops.find((s) => s.id === shopId);
        if (target) b2bSupabaseRepository.upsertWholesaleShop(target).catch(() => {});
      },
      executeRepackagingJob: (input) => {
        const job: RepackagingJob = {
          ...input,
          id: `repack-${Date.now()}`,
          createdAt: new Date().toISOString(),
          status: 'Completed',
        };
        set({
          repackagingJobs: [job, ...get().repackagingJobs],
          toastMessage: `Repackaging completed: ${job.actualPackets} packets of ${job.packetSizeGrams}g`,
        });
        b2bSupabaseRepository.upsertRepackagingJob(job).catch(() => {});
        return job;
      },
      createWholesaleOffer: (input) => {
        const offer: WholesaleOffer = {
          ...input,
          id: `offer-${Date.now()}`,
          createdAt: new Date().toISOString(),
          status: 'Offer Sent',
        };
        set({
          wholesaleOffers: [offer, ...get().wholesaleOffers],
          toastMessage: `Wholesale offer sent to ${offer.shopName}`,
        });
        b2bSupabaseRepository.upsertWholesaleOffer(offer).catch(() => {});
        return offer;
      },
      updateWholesaleOfferStatus: (offerId, status) => {
        const updatedOffers = get().wholesaleOffers.map((o) => (o.id === offerId ? { ...o, status } : o));
        set({
          wholesaleOffers: updatedOffers,
          toastMessage: `Updated offer status to ${status}`,
        });
        const target = updatedOffers.find((o) => o.id === offerId);
        if (target) b2bSupabaseRepository.upsertWholesaleOffer(target).catch(() => {});
      },

      saveShopProfile: (profile) => set({ shopProfile: profile, toastMessage: 'Shop profile saved' }),
      addOutletShop: (shop) => set({ outletShops: [shop, ...get().outletShops], toastMessage: `Registered shop ${shop.shopName} added` }),
      createOutletOffer: (offer) => set({ outletOffers: [offer, ...get().outletOffers], toastMessage: 'Outlet offer published' }),
      createOutletRequest: (req) => set({ outletRequests: [req, ...get().outletRequests], toastMessage: 'Stock request sent to manufacturer' }),
      respondOutletRequest: (id, status, revised) => set({
        outletRequests: get().outletRequests.map((r) => r.id === id ? { ...r, status, ...(revised || {}) } : r),
        toastMessage: `Request ${status.toLowerCase()}`,
      }),
      convertOutletRequestToOrder: (requestId) => {
        const req = get().outletRequests.find((r) => r.id === requestId);
        if (!req) return null;
        const subtotal = req.estimatedAmountInr;
        const order: OutletOrder = {
          id: `OR-${Date.now().toString().slice(-6)}`,
          requestId: req.id,
          shopId: req.shopId,
          shopName: req.shopName,
          manufacturerId: req.manufacturerId,
          productId: req.productId,
          productName: req.productName,
          batchId: 'BATCH-2026-042',
          packetSize: req.packetSize,
          packetCount: req.revisedPacketCount ?? req.packetCount,
          totalQuantityKg: ((req.revisedPacketCount ?? req.packetCount) * 100) / 1000,
          unitPricePerPacket: req.revisedPricePerPacket ?? Math.round(req.estimatedAmountInr / req.packetCount),
          subtotal,
          taxInr: Math.round(subtotal * 0.05),
          deliveryChargeInr: req.revisedDeliveryCharge ?? 100,
          grandTotalInr: subtotal + Math.round(subtotal * 0.05) + (req.revisedDeliveryCharge ?? 100),
          expectedDeliveryDate: req.revisedDeliveryDate ?? req.preferredDeliveryDate,
          status: 'Confirmed',
          paymentStatus: 'Unpaid',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          timeline: [
            { label: 'Order Confirmed', timestamp: 'Just now', completed: true, current: true },
            { label: 'Processing', timestamp: 'Pending', completed: false },
            { label: 'Packing', timestamp: 'Pending', completed: false },
            { label: 'Dispatched', timestamp: 'Pending', completed: false },
            { label: 'Delivered', timestamp: 'Pending', completed: false },
          ],
        };
        set({
          outletOrders: [order, ...get().outletOrders],
          outletRequests: get().outletRequests.map((r) => r.id === requestId ? { ...r, status: 'CONVERTED_TO_ORDER' } : r),
          toastMessage: `Order ${order.id} confirmed and stock reserved`,
        });
        return order;
      },
      updateOutletOrderStatus: (orderId, status) => set({
        outletOrders: get().outletOrders.map((o) => o.id === orderId ? { ...o, status, updatedAt: new Date().toISOString() } : o),
        toastMessage: `Order status updated to ${status}`,
      }),
      createWholesaleOrderFromOffer: (offerId, agreedPrice, paymentTerms) => {
        const offer = get().wholesaleOffers.find((o) => o.id === offerId);
        const shopName = offer ? offer.shopName : 'Wholesale Retailer';
        const order: WholesaleOrder = {
          id: `WSO-${Date.now().toString().slice(-6)}`,
          offerId,
          shopId: offer?.shopId || 'shop-1',
          shopName,
          productId: offer?.productId || 'prod-avakaya',
          productName: offer?.productName || 'Pickle Product',
          batchId: offer?.batchId || 'BATCH-2026-001',
          packetSize: offer?.packetSize || '50 g',
          packetCount: offer?.packetCount || 50,
          totalQuantityKg: offer?.totalQuantityKg || 5,
          agreedPricePerPacket: agreedPrice,
          totalValueInr: roundQty(agreedPrice * (offer?.packetCount || 50)),
          expectedDeliveryDate: addDaysToIsoDate(getTodayIsoDate(), 3),
          status: 'Order Confirmed',
          paymentTerms,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          timeline: [
            { label: 'Order Confirmed', timestamp: 'Just now', completed: true, current: true },
            { label: 'Repackaged & Packed', timestamp: 'Pending', completed: false },
            { label: 'Ready for Dispatch', timestamp: 'Pending', completed: false },
            { label: 'Dispatched', timestamp: 'Pending', completed: false },
            { label: 'Delivered', timestamp: 'Pending', completed: false },
          ],
        };
        set({
          wholesaleOrders: [order, ...get().wholesaleOrders],
          wholesaleOffers: get().wholesaleOffers.map((o) => (o.id === offerId ? { ...o, status: 'Accepted' } : o)),
          toastMessage: `Created confirmed wholesale order ${order.id}`,
        });
        b2bSupabaseRepository.upsertWholesaleOrder(order).catch(() => {});
        const acceptedOffer = get().wholesaleOffers.find((o) => o.id === offerId);
        if (acceptedOffer) b2bSupabaseRepository.upsertWholesaleOffer(acceptedOffer).catch(() => {});
        return order;
      },
      updateWholesaleOrderStatus: (orderId, status) => {
        const updatedOrders = get().wholesaleOrders.map((o) =>
          o.id === orderId ? { ...o, status, updatedAt: new Date().toISOString() } : o
        );
        set({
          wholesaleOrders: updatedOrders,
          toastMessage: `Updated wholesale order status to ${status}`,
        });
        const target = updatedOrders.find((o) => o.id === orderId);
        if (target) b2bSupabaseRepository.upsertWholesaleOrder(target).catch(() => {});
      },

      resetDemoData: () => {
        set({
          customerProducts: INITIAL_CUSTOMER_PRODUCTS,
          customerOrders: INITIAL_CUSTOMER_ORDERS,
          returns: INITIAL_RETURNS,
          customerComplaints: INITIAL_CUSTOMER_COMPLAINTS,
          tasteProfile: INITIAL_TASTE_PROFILE,
          supplierIngredients: INITIAL_SUPPLIER_INGREDIENTS,
          quotations: INITIAL_QUOTATIONS,
          supplierOrders: INITIAL_SUPPLIER_ORDERS,
          shipments: INITIAL_SHIPMENTS,
          qualityRecords: INITIAL_QUALITY_RECORDS,
          invoices: INITIAL_INVOICES,
          batches: INITIAL_BATCHES,
          finishedGoods: INITIAL_FINISHED_GOODS,
          finishedInventoryLots: [],
          activePlantStaffId: 'emp-8',
          manufacturerComplaints: INITIAL_MANUFACTURER_COMPLAINTS,
          auditLogs: INITIAL_AUDIT_LOGS,
          notifications: INITIAL_NOTIFICATIONS,
          conversations: INITIAL_CONVERSATIONS,
          chatMessages: INITIAL_CHAT_MESSAGES,
          toastMessage: 'Demo data restored to defaults',
        });
      },
    }),
    {
      name: 'picklepro-demo-storage-v1',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      migrate: (persistedState: unknown, _version: number) => {
        const persisted =
          persistedState && typeof persistedState === 'object'
            ? (persistedState as Partial<AppState>)
            : {};
        return {
          ...persisted,
          tasteProfile:
            parseTasteProfile(persisted.tasteProfile) ?? INITIAL_TASTE_PROFILE,
        } as AppState;
      },
      partialize: (state) => ({
        role: state.role,
        language: state.language,
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        isAuthenticated: state.isAuthenticated,
        customerUser: state.customerUser,
        cart: state.cart,
        wishlistIds: state.wishlistIds,
        stockAlertProductIds: state.stockAlertProductIds,
        localAvailabilityOverrides: state.localAvailabilityOverrides,
        customerOrders: state.customerOrders,
        returns: state.returns,
        customerComplaints: state.customerComplaints,
        tasteProfile: state.tasteProfile,
        selectedAddress: state.selectedAddress,
        addresses: state.addresses,
        supplierIngredients: state.supplierIngredients,
        quotations: state.quotations,
        supplierOrders: state.supplierOrders,
        shipments: state.shipments,
        qualityRecords: state.qualityRecords,
        invoices: state.invoices,
        batches: state.batches,
        pickleRecipes: state.pickleRecipes,
        inventoryLots: state.inventoryLots,
        plantEmployees: state.plantEmployees,
        activePlantStaffId: state.activePlantStaffId,
        batchCreationDraft: state.batchCreationDraft,
        finishedGoods: state.finishedGoods,
        finishedInventoryLots: state.finishedInventoryLots,
        digitizedNotebooks: state.digitizedNotebooks,
        manufacturerComplaints: state.manufacturerComplaints,
        auditLogs: state.auditLogs,
        notifications: state.notifications,
        conversations: state.conversations,
        chatMessages: state.chatMessages,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
