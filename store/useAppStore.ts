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
  AppNotification,
  AuditLogEntry,
  CartItem,
  CategoryRecord,
  ChatMessage,
  ComplaintRecord,
  Conversation,
  CustomerOrder,
  CustomerProduct,
  FinishedGoodSku,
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
  ManufacturerListingMatch,
  ManufacturerProduct,
  ManufacturerProfile,
  ProcurementNotification,
  ProcurementRequirement,
  ProductionBatch,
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
} from '@/types';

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

  // Supplier
  supplierIngredients: SupplierIngredient[];
  quotations: QuotationRequest[];
  supplierOrders: SupplierOrder[];
  shipments: ShipmentTracking[];
  qualityRecords: QualityRecord[];
  invoices: InvoiceRecord[];

  // Manufacturer
  batches: ProductionBatch[];
  finishedGoods: FinishedGoodSku[];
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
  addToCart: (product: CustomerProduct, sizeLabel?: string, unitPrice?: number) => void;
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
  saveTasteProfile: (profile: TasteProfile) => Promise<{ ok: boolean; error?: string }>;
  placeCustomerOrder: (paymentMethod: string) => CustomerOrder;
  cancelCustomerOrder: (orderId: string) => void;
  advanceCustomerOrderStep: (orderId: string) => void;
  submitReturnRequest: (req: Omit<ReturnRequest, 'id' | 'status' | 'createdAt'>) => ReturnRequest;
  submitCustomerComplaint: (c: Omit<ComplaintRecord, 'id' | 'status' | 'createdAt'>) => ComplaintRecord;
  submitTasteFeedback: (feedback: Omit<TasteFeedbackSubmission, 'id' | 'createdAt' | 'investigationStatus' | 'categories'> & { categories?: TasteFeedbackSubmission['categories'] }) => TasteFeedbackSubmission;
  updateTasteInvestigationStatus: (id: string, status: InvestigationStatus, assignedOwner?: string, findings?: string, possibleCauses?: string[], correctiveActions?: string[]) => void;
  addTasteInternalNote: (id: string, author: string, note: string) => void;

  // Supplier actions
  addSupplierIngredient: (item: Omit<SupplierIngredient, 'id' | 'lastUpdated' | 'reservedKg'>) => SupplierIngredient;
  updateSupplierIngredient: (id: string, patch: Partial<SupplierIngredient>) => void;
  adjustIngredientStock: (id: string, type: 'received' | 'dispatched' | 'spoilage' | 'correction', qtyKg: number) => void;
  submitQuotationOffer: (id: string, offeredPricePerKg: number, deliveryCharge: number, paymentTerms: string, isDraft?: boolean) => void;
  declineQuotation: (id: string) => void;
  acceptSupplierOrder: (orderId: string) => void;
  recordDispatch: (orderId: string, vehicleRef: string, packages: string, expectedDate: string) => ShipmentTracking;
  advanceShipmentStep: (shipmentId: string) => void;
  createInvoice: (buyerName: string, poId: string, amount: number) => InvoiceRecord;
  markInvoicePaid: (invoiceId: string) => void;
  addQualityRecord: (ingredientName: string, lotId: string, notes: string) => void;

  // Manufacturer actions
  createProductionBatch: (productName: string, recipeVersion: string, targetKg: number, operator: string) => ProductionBatch;
  updateBatchStatus: (batchId: string, status: ProductionBatch['status'], reviewNote?: string) => void;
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

      supplierIngredients: INITIAL_SUPPLIER_INGREDIENTS,
      quotations: INITIAL_QUOTATIONS,
      supplierOrders: INITIAL_SUPPLIER_ORDERS,
      shipments: INITIAL_SHIPMENTS,
      qualityRecords: INITIAL_QUALITY_RECORDS,
      invoices: INITIAL_INVOICES,

      batches: INITIAL_BATCHES,
      finishedGoods: INITIAL_FINISHED_GOODS,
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
      setLanguage: (language) => set({ language }),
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
          marketplaceLoading: false,
          marketplaceDataError: null,
          marketplaceMigrationPending: false,
        });
      },
      setCustomerUser: (customerUser) => set({ customerUser }),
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
          updates.customerUser = payload.user;
          updates.authorizedRoles = payload.authorizedRoles ?? payload.user.authorizedRoles ?? ['customer'];
          updates.supplierProfile = payload.supplierProfile ?? null;
          updates.isAuthenticated = true;
          updates.tasteProfile = payload.tasteProfile ?? INITIAL_TASTE_PROFILE;
          if (payload.addresses) {
            updates.addresses = payload.addresses;
            const def = payload.addresses.find((a) => a.isDefault) ?? payload.addresses[0];
            if (def) updates.selectedAddress = `${def.line1}, ${def.line2}`;
          }
          if (payload.wishlistIds) updates.wishlistIds = payload.wishlistIds;
          if (payload.cart) updates.cart = payload.cart;
          if (payload.orders) updates.customerOrders = payload.orders;
          if (payload.returns) updates.returns = payload.returns;
          if (payload.complaints) updates.customerComplaints = payload.complaints;
          const remoteNotifs = await b2bSupabaseRepository.hydrateNotifications();
          if (remoteNotifs && remoteNotifs.length > 0) {
            updates.notifications = remoteNotifs;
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
        if (payload.finishedGoods) updates.finishedGoods = payload.finishedGoods;
        if (payload.manufacturerComplaints) updates.manufacturerComplaints = payload.manufacturerComplaints;
        if (payload.auditLogs) updates.auditLogs = payload.auditLogs;
        if (payload.conversations) updates.conversations = payload.conversations;
        if (payload.chatMessages) updates.chatMessages = payload.chatMessages;
        if (payload.notifications) updates.notifications = payload.notifications;
        if (payload.procurementRequests) updates.procurementRequests = payload.procurementRequests;
        if (Object.keys(updates).length > 0) {
          set(updates);
        }
        await get().loadMarketplaceData();
      },
      showToast: (toastMessage) => set({ toastMessage }),
      clearToast: () => set({ toastMessage: null }),

      addToCart: (product, sizeLabel, unitPrice) => {
        const chosenSize = sizeLabel ?? product.weightLabel;
        const chosenPrice = unitPrice ?? product.price;
        const current = get().cart;
        const idx = current.findIndex(
          (i) => i.productId === product.id && i.sizeLabel === chosenSize
        );
        let syncedItem: CartItem;
        if (idx >= 0) {
          const updated = [...current];
          syncedItem = { ...updated[idx], quantity: updated[idx].quantity + 1 };
          updated[idx] = syncedItem;
          set({ cart: updated, toastMessage: `Added another ${product.name} (${chosenSize})` });
        } else {
          syncedItem = {
            productId: product.id,
            name: product.name,
            maker: product.maker,
            sizeLabel: chosenSize,
            unitPrice: chosenPrice,
            quantity: 1,
            image: product.image,
          };
          set({
            cart: [...current, syncedItem],
            toastMessage: `${product.name} added to cart`,
          });
        }
        customerSupabaseRepository.upsertCartItem(syncedItem).catch(() => {});
      },

      addComboToCart: (offer, products) => {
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
        const { cart, promoCode, selectedAddress, customerOrders } = get();
        const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
        const discount = promoCode ? Math.round(subtotal * 0.1) : 0;
        const tax = Math.round((subtotal - discount) * 0.085);
        const total = subtotal - discount + tax;
        const orderId = `PP-C-${Math.floor(290000 + Math.random() * 90000)}`;
        const newOrder: CustomerOrder = {
          id: orderId,
          date: '16 Jun 2026',
          status: 'CONFIRMED',
          expectedDate: '21 June 2026',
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
            { label: 'Delivered', timestamp: 'Expected 21 Jun', completed: false },
          ],
        };
        set({
          customerOrders: [newOrder, ...customerOrders],
          cart: [],
          promoCode: '',
          toastMessage: `Order #${orderId} confirmed`,
        });
        customerSupabaseRepository.createOrder(newOrder).catch(() => {});
        customerSupabaseRepository.clearCart().catch(() => {});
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

      addSupplierIngredient: (item) => {
        const newItem: SupplierIngredient = {
          ...item,
          id: `ing-${Date.now()}`,
          reservedKg: 0,
          lastUpdated: '16 Jun 2026',
        };
        set({
          supplierIngredients: [newItem, ...get().supplierIngredients],
          toastMessage: `${item.name} listing published`,
        });
        b2bSupabaseRepository.upsertIngredient(newItem).catch(() => {});
        return newItem;
      },

      updateSupplierIngredient: (id, patch) => {
        let updatedItem: SupplierIngredient | undefined;
        set({
          supplierIngredients: get().supplierIngredients.map((i) => {
            if (i.id !== id) return i;
            updatedItem = { ...i, ...patch, lastUpdated: '16 Jun 2026' };
            return updatedItem;
          }),
          toastMessage: 'Ingredient listing updated',
        });
        if (updatedItem) {
          b2bSupabaseRepository.upsertIngredient(updatedItem).catch(() => {});
        }
      },

      adjustIngredientStock: (id, type, qtyKg) => {
        let updatedItem: SupplierIngredient | undefined;
        set({
          supplierIngredients: get().supplierIngredients.map((i) => {
            if (i.id !== id) return i;
            let nextAvail = i.availableKg;
            if (type === 'received') nextAvail += qtyKg;
            else if (type === 'dispatched' || type === 'spoilage')
              nextAvail = Math.max(0, nextAvail - qtyKg);
            else nextAvail = qtyKg;
            const status =
              nextAvail === 0
                ? 'Unavailable'
                : nextAvail < 500
                ? 'Low stock'
                : 'Available';
            updatedItem = {
              ...i,
              availableKg: nextAvail,
              status,
              lastUpdated: '16 Jun 2026',
            };
            return updatedItem;
          }),
          toastMessage: 'Stock adjustment recorded',
        });
        if (updatedItem) {
          b2bSupabaseRepository.upsertIngredient(updatedItem).catch(() => {});
        }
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

      createProductionBatch: (productName, recipeVersion, targetKg, operator) => {
        const code = productName.slice(0, 3).toUpperCase();
        const batch: ProductionBatch = {
          id: `BAT-${code}-260616-${Math.floor(10 + Math.random() * 89)}`,
          productName,
          recipeVersion,
          targetKg,
          actualKg: 0,
          operator,
          startedAt: 'Just created',
          status: 'IN PROGRESS',
          validations: [
            { id: 'v1', title: 'Required ingredients recorded', detail: '6 of 6', status: 'PASS' },
            { id: 'v2', title: 'Source lots documented', detail: 'LOT-MNG-2026-032 linked', status: 'PASS' },
            { id: 'v3', title: 'Final quality review', detail: 'Pending production completion', status: 'NOT CHECKED' },
          ],
          lotsUsed: [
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

      updateBatchStatus: (batchId, status, reviewNote) => {
        let updatedBatch: ProductionBatch | undefined;
        const audit: AuditLogEntry = {
          id: `aud-${Date.now()}`,
          actor: get().customerUser?.fullName ?? 'K. Narayana (Owner)',
          action: reviewNote || `Updated batch status to ${status}`,
          targetId: batchId,
          timestamp: 'Just now',
        };
        set({
          batches: get().batches.map((b) => {
            if (b.id !== batchId) return b;
            const nextValidations =
              status === 'COMPLETED'
                ? b.validations.map((v) => ({ ...v, status: 'PASS' as const }))
                : b.validations;
            updatedBatch = {
              ...b,
              status,
              actualKg: status === 'COMPLETED' ? b.targetKg : b.actualKg,
              validations: nextValidations,
            };
            return updatedBatch;
          }),
          auditLogs: [audit, ...get().auditLogs],
          toastMessage: `Batch ${batchId} updated to ${status}`,
        });
        if (updatedBatch) {
          b2bSupabaseRepository.upsertProductionBatch(updatedBatch, audit).catch(() => {});
        }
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
        set({ fpoLoading: true, fpoDataError: null });
        let fpos = get().registeredFpos;
        if (fpos.length === 0) {
          const fetched = await b2bSupabaseRepository.fetchRegisteredFposForProcurement();
          fpos = fetched.fpos;
          set({
            registeredFpos: fpos,
            fpoDataError: fetched.error ?? null,
            fpoMigrationPending: Boolean(fetched.migrationPending),
          });
        } else {
          // Refresh live stock/quotes from Supabase before evaluating
          const refreshed = await b2bSupabaseRepository.fetchRegisteredFposForProcurement();
          if (!refreshed.error) {
            fpos = refreshed.fpos;
            set({
              registeredFpos: fpos,
              fpoMigrationPending: Boolean(refreshed.migrationPending),
            });
          }
        }

        const prevReqs = get().procurementRequests;
        const prevRankings = get().fpoRankingsByRequest;
        const manufacturerName =
          get().manufacturerProfile?.companyName ||
          get().customerUser?.fullName ||
          'Manufacturer';

        const req: ProcurementRequirement = {
          ...input,
          manufacturerId: input.manufacturerId ?? get().customerUser?.id,
          status: input.status ?? 'EVALUATED',
        };

        const results = evaluateFposForRequirement(req, fpos);
        const existingReqs = prevReqs;
        const exists = existingReqs.some((r) => r.id === req.id);
        const nextReqs = exists
          ? existingReqs.map((r) => (r.id === req.id ? req : r))
          : [req, ...existingReqs];

        set({
          procurementRequests: nextReqs,
          fpoRankingsByRequest: {
            ...prevRankings,
            [req.id]: results,
          },
          fpoLoading: false,
        });

        const saveReq = await b2bSupabaseRepository.saveProcurementRequest(req, manufacturerName);
        if (!saveReq.ok) {
          set({
            procurementRequests: prevReqs,
            fpoRankingsByRequest: prevRankings,
            fpoDataError: saveReq.error ?? 'Unable to save procurement request',
          });
          return {
            ok: false,
            results,
            error: saveReq.error,
          };
        }

        const saveRanks = await b2bSupabaseRepository.saveFpoRankingResults(req.id, results);
        if (!saveRanks.ok) {
          return {
            ok: false,
            results,
            error: saveRanks.error,
          };
        }

        const dispatchRes = await b2bSupabaseRepository.dispatchProcurementRequestToFpos(
          req.id,
          results
        );
        if (dispatchRes.migrationPending) {
          set({ marketplaceMigrationPending: true });
        }
        if (dispatchRes.error) {
          return {
            ok: false,
            results,
            dispatchedCount: 0,
            error: `Saved request, but failed to notify matching FPOs: ${dispatchRes.error}`,
          };
        }
        const dispatchedCount = dispatchRes.dispatchedCount;

        set({
          toastMessage:
            dispatchedCount > 0
              ? `Evaluated ${results.length} FPOs · Dispatched to ${dispatchedCount} matching FPO${dispatchedCount === 1 ? '' : 's'}`
              : `Evaluated ${results.length} registered FPOs for ${req.rawMaterial}`,
        });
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
          toastMessage: `RFQ ${res.quotation.id} sent to ${ranking.fpoName}`,
        });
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
          ] = await Promise.all([
            b2bSupabaseRepository.fetchMyFpoListings(),
            b2bSupabaseRepository.fetchActiveMarketplaceListings(),
            b2bSupabaseRepository.fetchIncomingManufacturerRequests(),
            b2bSupabaseRepository.fetchManufacturerListingMatches(),
            b2bSupabaseRepository.fetchFpoQuotes(),
            b2bSupabaseRepository.fetchProcurementNotifications(),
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

          const iconMap: Record<ProcurementNotification['eventType'], string> = {
            REQUEST_SENT_TO_FPO: 'git-compare-outline',
            LISTING_MATCHED_MANUFACTURER: 'sparkles-outline',
            QUOTE_SUBMITTED: 'document-text-outline',
            SUPPLY_REQUESTED: 'chatbubble-ellipses-outline',
            PO_CREATED: 'clipboard-outline',
            PO_STATUS_CHANGED: 'cube-outline',
          };

          const mappedNotifs: AppNotification[] = procNotifsRes.notifications.map((n) => ({
            id: n.id,
            role: n.recipientRole,
            icon: iconMap[n.eventType] ?? 'notifications-outline',
            title: n.title,
            body: n.body,
            time: new Date(n.createdAt).toLocaleString('en-IN', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            }),
            targetRoute: n.targetRoute,
            unread: !n.isRead,
          }));

          const existingIds = new Set(mappedNotifs.map((n) => n.id));
          const mergedNotifs = [
            ...mappedNotifs,
            ...get().notifications.filter((n) => !existingIds.has(n.id)),
          ];

          set({
            myFpoListings: myListingsRes.error ? get().myFpoListings : myListingsRes.listings,
            marketplaceListings: activeListingsRes.error
              ? get().marketplaceListings
              : activeListingsRes.listings,
            incomingRequests: incomingRes.error ? get().incomingRequests : incomingRes.requests,
            listingMatches: matchesRes.error ? get().listingMatches : matchesRes.matches,
            fpoQuotes: quotesRes.error ? get().fpoQuotes : quotesRes.quotes,
            procurementNotifications: procNotifsRes.error
              ? get().procurementNotifications
              : procNotifsRes.notifications,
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
        finishedGoods: state.finishedGoods,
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
