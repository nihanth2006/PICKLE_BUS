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
  InvoiceRecord,
  LanguageCode,
  ManufacturerAuditLog,
  ManufacturerBankDetails,
  ManufacturerComplaint,
  ManufacturerDocument,
  ManufacturerProduct,
  ManufacturerProfile,
  ProductionBatch,
  QualityRecord,
  QuotationRequest,
  ReturnRequest,
  Role,
  ShipmentTracking,
  SupplierComparisonItem,
  SupplierIngredient,
  SupplierOrder,
  TasteProfile,
  DeliveryAddress,
} from '@/types';

interface AppState {
  _hasHydrated: boolean;
  role: Role;
  language: LanguageCode;
  hasCompletedOnboarding: boolean;
  isAuthenticated: boolean;
  customerUser: CustomerAuthUser | null;
  toastMessage: string | null;

  // Customer
  categories: CategoryRecord[];
  customerProducts: CustomerProduct[];
  cart: CartItem[];
  wishlistIds: string[];
  customerOrders: CustomerOrder[];
  returns: ReturnRequest[];
  customerComplaints: ComplaintRecord[];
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
  manufacturerComplaints: ManufacturerComplaint[];
  auditLogs: AuditLogEntry[];
  manufacturerProfile: ManufacturerProfile | null;
  manufacturerBankDetails: ManufacturerBankDetails | null;
  manufacturerDocuments: ManufacturerDocument[];
  manufacturerProducts: ManufacturerProduct[];
  manufacturerOnboardingAuditLogs: ManufacturerAuditLog[];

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
  setManufacturerProfile: (profile: ManufacturerProfile | null) => void;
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
      language: 'en',
      hasCompletedOnboarding: false,
      isAuthenticated: false,
      customerUser: null,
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
      manufacturerComplaints: INITIAL_MANUFACTURER_COMPLAINTS,
      auditLogs: INITIAL_AUDIT_LOGS,
      manufacturerProfile: null,
      manufacturerBankDetails: null,
      manufacturerDocuments: [],
      manufacturerProducts: [],
      manufacturerOnboardingAuditLogs: [],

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
          tasteProfile: INITIAL_TASTE_PROFILE,
          manufacturerProfile: null,
          manufacturerBankDetails: null,
          manufacturerDocuments: [],
          manufacturerProducts: [],
          manufacturerOnboardingAuditLogs: [],
        });
      },
      setCustomerUser: (customerUser) => set({ customerUser }),
      setManufacturerProfile: (manufacturerProfile) => set({ manufacturerProfile }),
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

          if (payload.user.role === 'manufacturer' || payload.user.isAdmin) {
            await get().hydrateManufacturerFromSupabase();
          }

          const currentMfgStatus = get().manufacturerProfile?.status;
          const canAccessB2B =
            Boolean(payload.user.isAdmin) ||
            payload.user.role === 'admin' ||
            payload.user.role === 'supplier' ||
            (payload.user.role === 'manufacturer' && currentMfgStatus === 'Approved');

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
        if (Object.keys(updates).length > 0) {
          set(updates);
        }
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
        if (updatedOrder) b2bSupabaseRepository.upsertSupplierOrder(updatedOrder).catch(() => {});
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
        if (updatedOrder) b2bSupabaseRepository.upsertSupplierOrder(updatedOrder).catch(() => {});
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
        });
        b2bSupabaseRepository.markNotificationRead(id).catch(() => {});
      },

      markAllNotificationsRead: (role) => {
        set({
          notifications: get().notifications.map((n) =>
            n.role === role ? { ...n, unread: false } : n
          ),
          toastMessage: 'All notifications marked as read',
        });
        b2bSupabaseRepository.markAllNotificationsRead(role).catch(() => {});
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
