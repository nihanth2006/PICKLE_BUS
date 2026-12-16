import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getPickleProImage } from '@/data/mock/images';
import { parseProductTasteAttributes, parseTasteProfile } from '@/services/tasteMatcher';
import {
  CartItem,
  CategoryRecord,
  ComplaintRecord,
  CustomerOrder,
  CustomerProduct,
  DeliveryAddress,
  ManufacturerApplicationStatus,
  ProductImageRecord,
  ReturnRequest,
  Role,
  SupplierProfile,
  TasteProfile,
} from '@/types';

import { normalizeProfileAvatarUrl } from '@/services/newProfileAvatarRules';
import { isHardAuthSessionError } from '@/services/newAuthSessionHelper';

export type CustomerGenderValue = 'Male' | 'Female';

function normalizeCustomerGender(raw: unknown): CustomerGenderValue | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'male') return 'Male';
  if (cleaned === 'female') return 'Female';
  return undefined;
}

export interface CustomerAuthUser {
  id: string;
  email: string;
  fullName: string;
  mobile?: string;
  gender?: CustomerGenderValue;
  avatarUrl?: string | null;
  role?: 'customer' | 'supplier' | 'manufacturer' | 'admin';
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  platformRoles?: string[];
  authorizedRoles?: Role[];
}

export interface CustomerSyncPayload {
  user: CustomerAuthUser | null;
  sessionState?: 'authenticated' | 'unauthenticated' | 'transient_error';
  authorizedRoles?: Role[];
  supplierProfile?: SupplierProfile | null;
  categories?: CategoryRecord[];
  products?: CustomerProduct[];
  tasteProfile?: TasteProfile;
  addresses?: DeliveryAddress[];
  wishlistIds?: string[];
  cart?: CartItem[];
  orders?: CustomerOrder[];
  returns?: ReturnRequest[];
  complaints?: ComplaintRecord[];
}

function mapCategoryRow(row: any): CategoryRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? '',
    displayOrder: Number(row.display_order ?? 0),
  };
}

function mapProductImageRow(row: any): ProductImageRecord {
  return {
    id: row.id,
    productId: row.product_id,
    imageUrl: row.image_url,
    label: row.label ?? 'Product jar',
    sortOrder: Number(row.sort_order ?? 0),
    isPrimary: Boolean(row.is_primary),
  };
}

function mapProductRow(row: any, imagesByProduct?: Map<string, ProductImageRecord[]>): CustomerProduct {
  const gallery = imagesByProduct?.get(row.id);
  return {
    id: row.id,
    name: row.name,
    subtitle: row.subtitle,
    category: row.category,
    categoryId: row.category_id ?? undefined,
    spiceLevel: row.spice_level,
    tangyLevel: row.tangy_level,
    price: Number(row.price),
    weightLabel: row.weight_label,
    rating: Number(row.rating),
    reviewsCount: Number(row.reviews_count),
    maker: row.maker,
    origin: row.origin,
    fssai: row.fssai,
    image: getPickleProImage(row.name) ?? row.image,
    description: row.description,
    ingredients: row.ingredients,
    storage: row.storage,
    allergens: row.allergens,
    traceability: row.traceability,
    sizes: Array.isArray(row.sizes) ? row.sizes : [],
    isAvailable: row.is_available !== false && !row.manual_out_of_stock,
    manualOutOfStock: Boolean(row.manual_out_of_stock),
    tasteAttributes: parseProductTasteAttributes(row.taste_attributes),
    galleryImages: gallery && gallery.length > 0 ? gallery : undefined,
  };
}

function mapAddressRow(row: any): DeliveryAddress {
  return {
    id: row.id,
    label: row.label,
    line1: row.line1,
    line2: row.line2 ?? '',
    isDefault: Boolean(row.is_default),
  };
}

function mapCartRow(row: any): CartItem {
  return {
    productId: row.product_id,
    name: row.name,
    maker: row.maker,
    sizeLabel: row.size_label,
    unitPrice: Number(row.unit_price),
    quantity: Number(row.quantity),
    image: row.image,
  };
}

function mapOrderRow(row: any, orderItemsMap?: Map<string, CartItem[]>): CustomerOrder {
  const normalizedItems = orderItemsMap?.get(row.id);
  return {
    id: row.id,
    date: row.date_label,
    status: row.status,
    expectedDate: row.expected_date,
    items:
      normalizedItems && normalizedItems.length > 0
        ? normalizedItems
        : Array.isArray(row.items)
        ? row.items
        : [],
    subtotal: Number(row.subtotal),
    discount: Number(row.discount ?? 0),
    tax: Number(row.tax ?? 0),
    total: Number(row.total),
    address: row.address,
    paymentMethod: row.payment_method,
    timeline: Array.isArray(row.timeline) ? row.timeline : [],
  };
}

function mapReturnRow(row: any): ReturnRequest {
  return {
    id: row.id,
    orderId: row.order_id,
    productName: row.product_name,
    reason: row.reason,
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at_label,
    image: row.image ?? undefined,
  };
}

function mapComplaintRow(row: any): ComplaintRecord {
  return {
    id: row.id,
    orderId: row.order_id,
    productName: row.product_name,
    category: row.category,
    batchRef: row.batch_ref ?? undefined,
    description: row.description,
    status: row.status,
    createdAt: row.created_at_label,
  };
}

async function getAuthenticatedUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

function mapSupplierProfileRow(row: any): SupplierProfile {
  return {
    id: row.id,
    orgName: row.org_name ?? '',
    supplierType: row.supplier_type ?? 'Farmer Producer Organization',
    contactPerson: row.contact_person ?? '',
    email: row.email ?? '',
    mobile: row.mobile ?? '',
    aadhaarLast4: row.aadhaar_last4 ?? '',
    aadhaarVerified: Boolean(row.aadhaar_verified),
    accountHolderName: row.account_holder_name ?? '',
    bankName: row.bank_name ?? '',
    accountNumber: row.account_number ?? '',
    ifscCode: row.ifsc_code ?? '',
    branchName: row.branch_name ?? '',
    verificationStatus: row.verification_status ?? 'Pending',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeAuthorizedRoles(input: {
  platformRoleIds: string[];
  isAdminFromAdminUsers: boolean;
  isSuperAdminFromRpc?: boolean;
  isVerificationAdminFromRpc?: boolean;
  profileRole?: string | null;
  hasManufacturerProfile: boolean;
  hasSupplierProfile: boolean;
}): {
  authorizedRoles: Role[];
  isAdmin: boolean;
  isSuperAdmin: boolean;
  primaryRole: CustomerAuthUser['role'];
} {
  const roleSet = new Set<Role>();
  let isSuperAdmin =
    Boolean(input.isSuperAdminFromRpc) ||
    input.isAdminFromAdminUsers ||
    input.profileRole === 'admin';
  let isAdmin = isSuperAdmin || Boolean(input.isVerificationAdminFromRpc);

  for (const r of input.platformRoleIds) {
    if (r === 'super_admin' || r === 'verification_admin') {
      roleSet.add('verification_admin');
      isAdmin = true;
      if (r === 'super_admin') isSuperAdmin = true;
    } else if (r === 'manufacturer') {
      roleSet.add('manufacturer');
    } else if (r === 'supplier') {
      roleSet.add('supplier');
    } else if (r === 'customer') {
      roleSet.add('customer');
    } else if (r === 'admin') {
      roleSet.add('verification_admin');
      isAdmin = true;
      isSuperAdmin = true;
    }
  }

  if (isAdmin || isSuperAdmin) {
    roleSet.add('verification_admin');
  }
  if (input.profileRole === 'manufacturer' || input.hasManufacturerProfile) {
    roleSet.add('manufacturer');
  }
  if (input.profileRole === 'supplier' || input.hasSupplierProfile) {
    roleSet.add('supplier');
  }

  // Super Admin / Verification Admin accounts must see ONLY the Admin workspace
  // and must never have customer workspace or multiple workspace selectors.
  if (isAdmin || isSuperAdmin) {
    roleSet.clear();
    roleSet.add('verification_admin');
  }

  // Supplier and Manufacturer accounts must never retain the default customer role
  // or be routed into a multi-workspace selector with Customer Pantry.
  if (roleSet.has('manufacturer') || roleSet.has('supplier')) {
    roleSet.delete('customer');
  }

  // Only pure customer accounts (no admin, supplier, or manufacturer role) get customer access.
  if (!isAdmin && !isSuperAdmin && !roleSet.has('manufacturer') && !roleSet.has('supplier')) {
    roleSet.add('customer');
  }

  const ordered: Role[] = [];
  for (const candidate of ['verification_admin', 'manufacturer', 'supplier', 'customer'] as Role[]) {
    if (roleSet.has(candidate)) ordered.push(candidate);
  }

  let primaryRole: CustomerAuthUser['role'] = 'customer';
  if (isAdmin) primaryRole = 'admin';
  else if (ordered.includes('manufacturer')) primaryRole = 'manufacturer';
  else if (ordered.includes('supplier')) primaryRole = 'supplier';

  return {
    authorizedRoles: ordered,
    isAdmin,
    isSuperAdmin,
    primaryRole,
  };
}

async function resolveAuthContextFromSupabase(userId: string) {
  if (!supabase) {
    return {
      profile: null as any,
      authorizedRoles: ['customer'] as Role[],
      platformRoles: [] as string[],
      isAdmin: false,
      isSuperAdmin: false,
      primaryRole: 'customer' as CustomerAuthUser['role'],
      manufacturerStatus: null as ManufacturerApplicationStatus | null,
      supplierProfile: null as SupplierProfile | null,
    };
  }

  const [rpcRes, profileRes, supRes] = await Promise.all([
    supabase.rpc('get_my_auth_context'),
    supabase.from('customer_profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('supplier_profiles').select('*').eq('id', userId).maybeSingle(),
  ]);

  const profile = profileRes.data ?? null;
  const supplierProfile =
    !supRes.error && supRes.data ? mapSupplierProfileRow(supRes.data) : null;

  let platformRoleIds: string[] = [];
  let isAdminFromAdminUsers = false;
  let isSuperAdminFromRpc = false;
  let isVerificationAdminFromRpc = false;
  let manufacturerStatus: ManufacturerApplicationStatus | null = null;

  if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
    const ctx = rpcRes.data as {
      roles?: unknown;
      is_super_admin?: unknown;
      is_verification_admin?: unknown;
      manufacturer_status?: unknown;
    };
    platformRoleIds = Array.isArray(ctx.roles) ? ctx.roles.map((r) => String(r)) : [];
    isSuperAdminFromRpc = Boolean(ctx.is_super_admin);
    isVerificationAdminFromRpc = Boolean(ctx.is_verification_admin);
    manufacturerStatus =
      typeof ctx.manufacturer_status === 'string' && ctx.manufacturer_status
        ? (ctx.manufacturer_status as ManufacturerApplicationStatus)
        : null;
  } else {
    const [adminRes, rolesRes, mfgRes] = await Promise.all([
      supabase.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle(),
      supabase.from('platform_user_roles').select('role_id').eq('user_id', userId),
      supabase.from('manufacturer_profiles').select('status').eq('id', userId).maybeSingle(),
    ]);
    isAdminFromAdminUsers = Boolean(!adminRes.error && adminRes.data?.user_id);
    platformRoleIds =
      !rolesRes.error && Array.isArray(rolesRes.data)
        ? rolesRes.data.map((r: any) => String(r.role_id))
        : [];
    manufacturerStatus =
      !mfgRes.error && mfgRes.data?.status
        ? (mfgRes.data.status as ManufacturerApplicationStatus)
        : null;
  }

  const resolved = normalizeAuthorizedRoles({
    platformRoleIds,
    isAdminFromAdminUsers,
    isSuperAdminFromRpc,
    isVerificationAdminFromRpc,
    profileRole: profile?.role ?? null,
    hasManufacturerProfile: Boolean(manufacturerStatus),
    hasSupplierProfile: Boolean(supplierProfile),
  });

  return {
    profile,
    authorizedRoles: resolved.authorizedRoles,
    platformRoles: platformRoleIds,
    isAdmin: resolved.isAdmin,
    isSuperAdmin: resolved.isSuperAdmin,
    primaryRole: resolved.primaryRole,
    manufacturerStatus,
    supplierProfile,
  };
}

export const customerSupabaseRepository = {
  isConfigured(): boolean {
    return isSupabaseConfigured();
  },

  async signInCustomer(
    email: string,
    password: string
  ): Promise<{
    user: CustomerAuthUser | null;
    authorizedRoles: Role[];
    manufacturerStatus: ManufacturerApplicationStatus | null;
    supplierProfile: SupplierProfile | null;
    error?: string;
  }> {
    if (!supabase) {
      return {
        user: null,
        authorizedRoles: [],
        manufacturerStatus: null,
        supplierProfile: null,
        error: 'Supabase is not configured',
      };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.user) {
      return {
        user: null,
        authorizedRoles: [],
        manufacturerStatus: null,
        supplierProfile: null,
        error: error?.message ?? 'Invalid email or password',
      };
    }

    const meta = data.user.user_metadata ?? {};
    const ctx = await resolveAuthContextFromSupabase(data.user.id);

    return {
      user: {
        id: data.user.id,
        email: ctx.profile?.email ?? data.user.email ?? email.trim(),
        fullName:
          ctx.profile?.full_name ??
          meta.full_name ??
          (data.user.email?.split('@')[0] || 'User'),
        mobile: ctx.profile?.mobile ?? meta.mobile,
        gender: normalizeCustomerGender(ctx.profile?.gender ?? meta.gender),
        avatarUrl: normalizeProfileAvatarUrl(ctx.profile?.avatar_url ?? meta.avatar_url),
        role: ctx.primaryRole,
        isAdmin: ctx.isAdmin,
        isSuperAdmin: ctx.isSuperAdmin,
        platformRoles: ctx.platformRoles,
        authorizedRoles: ctx.authorizedRoles,
      },
      authorizedRoles: ctx.authorizedRoles,
      manufacturerStatus: ctx.manufacturerStatus,
      supplierProfile: ctx.supplierProfile,
    };
  },

  async updatePassword(newPassword: string): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured' };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  },

  async resetPasswordForEmail(email: string): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured' };
    }
    const trimmed = email.trim();
    if (!trimmed) {
      return { ok: false, error: 'Enter your email address first' };
    }
    const redirectTo =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/reset-password`
        : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(
      trimmed,
      redirectTo ? { redirectTo } : undefined
    );
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  },

  async signUpCustomer(params: {
    email: string;
    password: string;
    fullName: string;
    mobile: string;
    gender?: CustomerGenderValue;
  }): Promise<{ user: CustomerAuthUser | null; error?: string; needsEmailConfirm?: boolean }> {
    if (!supabase) {
      return { user: null, error: 'Supabase is not configured' };
    }

    const normalizedGender = normalizeCustomerGender(params.gender);

    // Security: NEVER pass a privileged or chosen role inside frontend signup metadata.
    // All newly registered users start strictly with the lowest-privilege 'customer' role
    // assigned server-side by the database trigger.
    const { data, error } = await supabase.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: {
          full_name: params.fullName.trim(),
          mobile: params.mobile.trim(),
          ...(normalizedGender ? { gender: normalizedGender } : {}),
        },
      },
    });
    if (error) {
      return { user: null, error: error.message };
    }
    if (!data.user) {
      return { user: null, error: 'Unable to create account' };
    }
    if (data.session) {
      const profileRow: Record<string, unknown> = {
        id: data.user.id,
        full_name: params.fullName.trim(),
        email: params.email.trim(),
        mobile: params.mobile.trim(),
        role: 'customer',
      };
      if (normalizedGender) {
        profileRow.gender = normalizedGender;
      }
      const upsertRes = await supabase
        .from('customer_profiles')
        .upsert(profileRow, { onConflict: 'id' });
      if (upsertRes.error && normalizedGender && /gender/i.test(upsertRes.error.message || '')) {
        delete profileRow.gender;
        await supabase.from('customer_profiles').upsert(profileRow, { onConflict: 'id' });
      }
    }
    return {
      user: {
        id: data.user.id,
        email: data.user.email ?? params.email.trim(),
        fullName: params.fullName.trim(),
        mobile: params.mobile.trim(),
        gender: normalizedGender,
        avatarUrl: null,
        role: 'customer',
        isAdmin: false,
        authorizedRoles: ['customer'],
      },
      needsEmailConfirm: !data.session,
    };
  },

  async registerSupplierProfile(params: {
    orgName: string;
    supplierType: string;
    contactPerson: string;
    email: string;
    mobile: string;
    aadhaarNumber: string;
    aadhaarVerified: boolean;
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    branchName: string;
  }): Promise<{ supplierProfile: SupplierProfile | null; error?: string }> {
    if (!supabase) {
      return { supplierProfile: null, error: 'Supabase is not configured' };
    }
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) {
      return { supplierProfile: null, error: 'Authenticated session required' };
    }

    const aadhaarDigits = params.aadhaarNumber.replace(/\D/g, '');
    const aadhaarLast4 = aadhaarDigits.slice(-4);

    const rpcRes = await supabase.rpc('register_supplier_onboarding', {
      p_org_name: params.orgName.trim(),
      p_supplier_type: params.supplierType.trim(),
      p_contact_person: params.contactPerson.trim(),
      p_email: params.email.trim(),
      p_mobile: params.mobile.trim(),
      p_aadhaar_last4: aadhaarLast4,
      p_aadhaar_verified: params.aadhaarVerified,
      p_account_holder_name: params.accountHolderName.trim(),
      p_bank_name: params.bankName.trim(),
      p_account_number: params.accountNumber.trim(),
      p_ifsc_code: params.ifscCode.trim().toUpperCase(),
      p_branch_name: params.branchName.trim(),
    });

    if (!rpcRes.error && rpcRes.data) {
      return { supplierProfile: mapSupplierProfileRow(rpcRes.data) };
    }

    // Fallback when unified_auth_migration.sql has not yet been applied
    const { data, error } = await supabase
      .from('supplier_profiles')
      .upsert(
        {
          id: userId,
          org_name: params.orgName.trim(),
          supplier_type: params.supplierType.trim(),
          contact_person: params.contactPerson.trim(),
          email: params.email.trim(),
          mobile: params.mobile.trim(),
          aadhaar_last4: aadhaarLast4,
          aadhaar_verified: params.aadhaarVerified,
          account_holder_name: params.accountHolderName.trim(),
          bank_name: params.bankName.trim(),
          account_number: params.accountNumber.trim(),
          ifsc_code: params.ifscCode.trim().toUpperCase(),
          branch_name: params.branchName.trim(),
          verification_status: 'Pending',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error || !data) {
      return {
        supplierProfile: null,
        error:
          error?.message ??
          rpcRes.error?.message ??
          'Unable to save supplier profile. Run supabase/unified_auth_migration.sql in Supabase SQL Editor.',
      };
    }

    return { supplierProfile: mapSupplierProfileRow(data) };
  },

  async signOutCustomer(): Promise<void> {
    if (!supabase) return;
    await supabase.auth.signOut();
  },

  async fetchCategories(): Promise<CategoryRecord[] | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('display_order', { ascending: true });
      if (error || !data) return null;
      return data.map(mapCategoryRow);
    } catch {
      return null;
    }
  },

  async fetchPublicProducts(): Promise<CustomerProduct[] | null> {
    if (!supabase) return null;
    try {
      const [prodRes, imgRes] = await Promise.all([
        supabase
          .from('customer_products')
          .select('*')
          .order('reviews_count', { ascending: false }),
        supabase
          .from('product_images')
          .select('*')
          .order('sort_order', { ascending: true }),
      ]);
      if (prodRes.error || !prodRes.data || prodRes.data.length === 0) return null;

      const imagesByProduct = new Map<string, ProductImageRecord[]>();
      if (!imgRes.error && imgRes.data) {
        for (const row of imgRes.data) {
          const rec = mapProductImageRow(row);
          const list = imagesByProduct.get(rec.productId) ?? [];
          list.push(rec);
          imagesByProduct.set(rec.productId, list);
        }
      }

      return prodRes.data.map((row) => mapProductRow(row, imagesByProduct));
    } catch {
      return null;
    }
  },

  async fetchTasteMatcherProducts(): Promise<{
    products: CustomerProduct[] | null;
    error?: string;
  }> {
    if (!supabase) return { products: null, error: 'Supabase is not configured' };
    try {
      const { data, error } = await supabase
        .from('customer_products')
        .select(
          'id, name, subtitle, category, category_id, spice_level, tangy_level, price, weight_label, rating, reviews_count, maker, origin, fssai, image, description, ingredients, storage, allergens, traceability, sizes, is_available, taste_attributes'
        )
        .eq('is_available', true)
        .order('name', { ascending: true });

      if (error) {
        const missingTasteAttributes =
          error.code === '42703' && error.message.includes('taste_attributes');
        return {
          products: null,
          error: missingTasteAttributes
            ? 'The Taste Matcher database migration has not been applied. Ask an administrator to run supabase/taste_matcher_migration.sql.'
            : error.message,
        };
      }
      if (!data || data.length === 0) {
        return { products: null, error: 'No available pickle products were returned.' };
      }
      return { products: data.map((row) => mapProductRow(row)) };
    } catch (error) {
      return {
        products: null,
        error: error instanceof Error ? error.message : 'Unable to load pickle recommendations.',
      };
    }
  },

  async hydrateCustomerState(): Promise<CustomerSyncPayload> {
    if (!supabase) return { user: null, sessionState: 'unauthenticated' };
    try {
      const [products, categories, sessionRes] = await Promise.all([
        this.fetchPublicProducts(),
        this.fetchCategories(),
        supabase.auth.getSession(),
      ]);

      const activeSession = sessionRes.data?.session ?? null;
      if (!activeSession) {
        return {
          user: null,
          sessionState: 'unauthenticated',
          products: products ?? undefined,
          categories: categories ?? undefined,
        };
      }

      const { data: userRes, error: userErr } = await supabase.auth.getUser();
      if (userErr) {
        if (isHardAuthSessionError(userErr)) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          return {
            user: null,
            sessionState: 'unauthenticated',
            products: products ?? undefined,
            categories: categories ?? undefined,
          };
        }
        return {
          user: null,
          sessionState: 'transient_error',
          products: products ?? undefined,
          categories: categories ?? undefined,
        };
      }

      const authUser = userRes.user;
      if (!authUser) {
        return {
          user: null,
          sessionState: 'unauthenticated',
          products: products ?? undefined,
          categories: categories ?? undefined,
        };
      }

      const [
        authCtx,
        addressesRes,
        wishlistRes,
        cartRes,
        ordersRes,
        returnsRes,
        complaintsRes,
      ] = await Promise.all([
        resolveAuthContextFromSupabase(authUser.id),
        supabase
          .from('customer_addresses')
          .select('*')
          .eq('user_id', authUser.id)
          .order('created_at', { ascending: true }),
        supabase.from('customer_wishlist').select('product_id').eq('user_id', authUser.id),
        supabase
          .from('customer_cart_items')
          .select('*')
          .eq('user_id', authUser.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('customer_orders')
          .select('*')
          .eq('user_id', authUser.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('customer_returns')
          .select('*')
          .eq('user_id', authUser.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('customer_complaints')
          .select('*')
          .eq('user_id', authUser.id)
          .order('created_at', { ascending: false }),
      ]);

      // Fetch normalized order_items for customer orders when available
      const orderItemsMap = new Map<string, CartItem[]>();
      const orderIds = (!ordersRes.error && ordersRes.data ? ordersRes.data : []).map((o: any) => o.id);
      if (orderIds.length > 0) {
        const itemsRes = await supabase
          .from('order_items')
          .select('*')
          .in('order_id', orderIds);
        if (!itemsRes.error && itemsRes.data) {
          for (const row of itemsRes.data) {
            const list = orderItemsMap.get(row.order_id) ?? [];
            list.push({
              productId: row.product_id,
              name: row.product_name,
              maker: row.maker ?? '',
              sizeLabel: row.size_label,
              unitPrice: Number(row.unit_price),
              quantity: Number(row.quantity),
              image: row.image ?? '',
            });
            orderItemsMap.set(row.order_id, list);
          }
        }
      }

      const meta = authUser.user_metadata ?? {};
      const profile = authCtx.profile;

      return {
        sessionState: 'authenticated',
        user: {
          id: authUser.id,
          email: profile?.email ?? authUser.email ?? '',
          fullName: profile?.full_name ?? meta.full_name ?? 'User',
          mobile: profile?.mobile ?? meta.mobile,
          gender: normalizeCustomerGender(profile?.gender ?? meta.gender),
          avatarUrl: normalizeProfileAvatarUrl(profile?.avatar_url ?? meta.avatar_url),
          role: authCtx.primaryRole,
          isAdmin: authCtx.isAdmin,
          isSuperAdmin: authCtx.isSuperAdmin,
          platformRoles: authCtx.platformRoles,
          authorizedRoles: authCtx.authorizedRoles,
        },
        authorizedRoles: authCtx.authorizedRoles,
        supplierProfile: authCtx.supplierProfile,
        categories: categories ?? undefined,
        products: products ?? undefined,
        tasteProfile: parseTasteProfile(profile?.taste_profile),
        addresses:
          !addressesRes.error && addressesRes.data
            ? addressesRes.data.map(mapAddressRow)
            : undefined,
        wishlistIds:
          !wishlistRes.error && wishlistRes.data
            ? wishlistRes.data.map((w: any) => w.product_id)
            : undefined,
        cart:
          !cartRes.error && cartRes.data && cartRes.data.length > 0
            ? cartRes.data.map(mapCartRow)
            : undefined,
        orders:
          !ordersRes.error && ordersRes.data
            ? ordersRes.data.map((row: any) => mapOrderRow(row, orderItemsMap))
            : undefined,
        returns:
          !returnsRes.error && returnsRes.data
            ? returnsRes.data.map(mapReturnRow)
            : undefined,
        complaints:
          !complaintsRes.error && complaintsRes.data
            ? complaintsRes.data.map(mapComplaintRow)
            : undefined,
      };
    } catch {
      return { user: null, sessionState: 'transient_error' };
    }
  },

  async saveTasteProfile(
    profile: TasteProfile
  ): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase is not configured' };
    try {
      const userId = await getAuthenticatedUserId();
      if (!userId) return { ok: false, error: 'Sign in to save your taste preferences.' };
      const { data, error } = await supabase
        .from('customer_profiles')
        .update({ taste_profile: profile, updated_at: new Date().toISOString() })
        .eq('id', userId)
        .select('id')
        .maybeSingle();
      if (error) return { ok: false, error: error.message };
      if (!data) {
        return { ok: false, error: 'Your taste preferences could not be saved to your profile.' };
      }
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to save taste preferences.',
      };
    }
  },

  async updateCustomerProfile(patch: {
    fullName?: string;
    mobile?: string;
    gender?: CustomerGenderValue;
    avatarUrl?: string | null;
  }): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    const authMetaPatch: Record<string, unknown> = {};
    if (patch.fullName !== undefined) {
      const trimmed = patch.fullName.trim();
      updatePayload.full_name = trimmed;
      authMetaPatch.full_name = trimmed;
    }
    if (patch.mobile !== undefined) {
      const trimmed = patch.mobile.trim();
      updatePayload.mobile = trimmed;
      authMetaPatch.mobile = trimmed;
    }
    if (patch.gender !== undefined) {
      const normalizedGender = normalizeCustomerGender(patch.gender);
      if (normalizedGender) {
        updatePayload.gender = normalizedGender;
        authMetaPatch.gender = normalizedGender;
      }
    }
    if (patch.avatarUrl !== undefined) {
      const normalizedAvatar =
        patch.avatarUrl === null ? null : normalizeProfileAvatarUrl(patch.avatarUrl);
      updatePayload.avatar_url = normalizedAvatar;
      authMetaPatch.avatar_url = normalizedAvatar;
    }
    if (Object.keys(authMetaPatch).length > 0) {
      await supabase.auth.updateUser({ data: authMetaPatch }).catch(() => {});
    }
    const updateRes = await supabase.from('customer_profiles').update(updatePayload).eq('id', userId);
    if (updateRes.error) {
      const msg = updateRes.error.message || '';
      let retried = false;
      if (updatePayload.gender !== undefined && /gender/i.test(msg)) {
        delete updatePayload.gender;
        retried = true;
      }
      if (updatePayload.avatar_url !== undefined && /avatar_url/i.test(msg)) {
        delete updatePayload.avatar_url;
        retried = true;
      }
      if (retried && Object.keys(updatePayload).length > 1) {
        await supabase.from('customer_profiles').update(updatePayload).eq('id', userId);
      }
    }
  },

  async upsertCartItem(item: CartItem): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    await supabase.from('customer_cart_items').upsert(
      {
        user_id: userId,
        product_id: item.productId,
        name: item.name,
        maker: item.maker,
        size_label: item.sizeLabel,
        unit_price: item.unitPrice,
        quantity: item.quantity,
        image: item.image,
      },
      { onConflict: 'user_id,product_id,size_label' }
    );
  },

  async removeCartItem(productId: string, sizeLabel: string): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    await supabase
      .from('customer_cart_items')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId)
      .eq('size_label', sizeLabel);
  },

  async clearCart(): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    await supabase.from('customer_cart_items').delete().eq('user_id', userId);
  },

  async setWishlistItem(productId: string, saved: boolean): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    if (saved) {
      await supabase
        .from('customer_wishlist')
        .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id' });
    } else {
      await supabase
        .from('customer_wishlist')
        .delete()
        .eq('user_id', userId)
        .eq('product_id', productId);
    }
  },

  async syncAddresses(addresses: DeliveryAddress[]): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    await supabase.from('customer_addresses').delete().eq('user_id', userId);
    if (addresses.length > 0) {
      await supabase.from('customer_addresses').insert(
        addresses.map((a) => ({
          id: a.id,
          user_id: userId,
          label: a.label,
          line1: a.line1,
          line2: a.line2,
          is_default: a.isDefault,
        }))
      );
    }
  },

  async createOrder(order: CustomerOrder): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    const { error } = await supabase.from('customer_orders').insert({
      id: order.id,
      user_id: userId,
      date_label: order.date,
      status: order.status,
      expected_date: order.expectedDate,
      items: order.items,
      subtotal: order.subtotal,
      discount: order.discount,
      tax: order.tax,
      total: order.total,
      address: order.address,
      payment_method: order.paymentMethod,
      timeline: order.timeline,
    });
    if (!error && order.items.length > 0) {
      await supabase.from('order_items').upsert(
        order.items.map((item) => ({
          order_id: order.id,
          product_id: item.productId,
          product_name: item.name,
          maker: item.maker,
          size_label: item.sizeLabel,
          unit_price: item.unitPrice,
          quantity: item.quantity,
          image: item.image,
        })),
        { onConflict: 'order_id,product_id,size_label' }
      );
    }
  },

  async updateOrder(order: CustomerOrder): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    await supabase
      .from('customer_orders')
      .update({
        status: order.status,
        expected_date: order.expectedDate,
        timeline: order.timeline,
      })
      .eq('id', order.id)
      .eq('user_id', userId);
  },

  async createReturnRequest(entry: ReturnRequest): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    await supabase.from('customer_returns').insert({
      id: entry.id,
      user_id: userId,
      order_id: entry.orderId,
      product_name: entry.productName,
      reason: entry.reason,
      notes: entry.notes,
      status: entry.status,
      image: entry.image ?? null,
      created_at_label: entry.createdAt,
    });
  },

  async createComplaint(entry: ComplaintRecord & { attachmentUrl?: string }): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    await supabase.from('customer_complaints').insert({
      id: entry.id,
      user_id: userId,
      order_id: entry.orderId,
      product_name: entry.productName,
      category: entry.category,
      batch_ref: entry.batchRef ?? null,
      description: entry.description,
      status: entry.status,
      attachment_url: entry.attachmentUrl ?? null,
      created_at_label: entry.createdAt,
    });
  },

  // Admin-guarded operations (enforced server-side by RLS is_admin())
  async adminUpsertProduct(product: CustomerProduct): Promise<{ error?: string }> {
    if (!supabase) return { error: 'Supabase is not configured' };
    const { error } = await supabase.from('customer_products').upsert({
      id: product.id,
      name: product.name,
      subtitle: product.subtitle,
      category: product.category,
      category_id: product.categoryId ?? null,
      spice_level: product.spiceLevel,
      tangy_level: product.tangyLevel,
      price: product.price,
      weight_label: product.weightLabel,
      rating: product.rating,
      reviews_count: product.reviewsCount,
      maker: product.maker,
      origin: product.origin,
      fssai: product.fssai,
      image: product.image,
      description: product.description,
      ingredients: product.ingredients,
      storage: product.storage,
      allergens: product.allergens,
      traceability: product.traceability,
      sizes: product.sizes,
      is_available: product.isAvailable,
    });
    return error ? { error: error.message } : {};
  },

  async adminDeleteProduct(productId: string): Promise<{ error?: string }> {
    if (!supabase) return { error: 'Supabase is not configured' };
    const { error } = await supabase.from('customer_products').delete().eq('id', productId);
    return error ? { error: error.message } : {};
  },

  async adminUpdateOrderStatus(
    orderId: string,
    status: CustomerOrder['status'],
    expectedDate?: string
  ): Promise<{ error?: string }> {
    if (!supabase) return { error: 'Supabase is not configured' };
    const patch: Record<string, unknown> = { status };
    if (expectedDate) patch.expected_date = expectedDate;
    const { error } = await supabase.from('customer_orders').update(patch).eq('id', orderId);
    return error ? { error: error.message } : {};
  },

  async adminUpdateReturnStatus(
    returnId: string,
    status: ReturnRequest['status']
  ): Promise<{ error?: string }> {
    if (!supabase) return { error: 'Supabase is not configured' };
    const { error } = await supabase
      .from('customer_returns')
      .update({ status })
      .eq('id', returnId);
    return error ? { error: error.message } : {};
  },

  async adminUpdateComplaintStatus(
    complaintId: string,
    status: ComplaintRecord['status']
  ): Promise<{ error?: string }> {
    if (!supabase) return { error: 'Supabase is not configured' };
    const { error } = await supabase
      .from('customer_complaints')
      .update({ status })
      .eq('id', complaintId);
    return error ? { error: error.message } : {};
  },
};
