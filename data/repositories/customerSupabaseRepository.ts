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
  ProductImageRecord,
  ReturnRequest,
  Role,
  TasteProfile,
} from '@/types';

export interface CustomerAuthUser {
  id: string;
  email: string;
  fullName: string;
  mobile?: string;
  role?: 'customer' | 'supplier' | 'manufacturer' | 'admin';
  isAdmin?: boolean;
}

export interface CustomerSyncPayload {
  user: CustomerAuthUser | null;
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
    isAvailable: Boolean(row.is_available),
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

export const customerSupabaseRepository = {
  isConfigured(): boolean {
    return isSupabaseConfigured();
  },

  async signInCustomer(
    email: string,
    password: string
  ): Promise<{ user: CustomerAuthUser | null; error?: string }> {
    if (!supabase) {
      return { user: null, error: 'Supabase is not configured' };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error || !data.user) {
      return { user: null, error: error?.message ?? 'Invalid credentials' };
    }
    const meta = data.user.user_metadata ?? {};
    const [profileRes, adminRes] = await Promise.all([
      supabase
        .from('customer_profiles')
        .select('full_name, email, mobile, role')
        .eq('id', data.user.id)
        .maybeSingle(),
      supabase
        .from('admin_users')
        .select('user_id')
        .eq('user_id', data.user.id)
        .maybeSingle(),
    ]);
    const profile = profileRes.data;
    const isAdmin = Boolean(adminRes.data?.user_id) || profile?.role === 'admin';
    return {
      user: {
        id: data.user.id,
        email: profile?.email ?? data.user.email ?? email.trim(),
        fullName: profile?.full_name ?? meta.full_name ?? (data.user.email?.split('@')[0] || 'Customer'),
        mobile: profile?.mobile ?? meta.mobile,
        role: (profile?.role as CustomerAuthUser['role']) ?? (meta.role as CustomerAuthUser['role']) ?? 'customer',
        isAdmin,
      },
    };
  },

  async signUpCustomer(params: {
    email: string;
    password: string;
    fullName: string;
    mobile: string;
    role?: Role;
    fssaiNumber?: string;
    orgName?: string;
    productionScale?: string;
  }): Promise<{ user: CustomerAuthUser | null; error?: string; needsEmailConfirm?: boolean }> {
    if (!supabase) {
      return { user: null, error: 'Supabase is not configured' };
    }
    const requestedRole: Role =
      params.role === 'supplier' || params.role === 'manufacturer' ? params.role : 'customer';

    const { data, error } = await supabase.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: {
          full_name: params.fullName.trim(),
          mobile: params.mobile.trim(),
          role: requestedRole,
          ...(params.fssaiNumber ? { fssai_number: params.fssaiNumber.trim() } : {}),
          ...(params.orgName ? { org_name: params.orgName.trim() } : {}),
          ...(params.productionScale ? { production_scale: params.productionScale } : {}),
        },
      },
    });
    if (error) {
      return { user: null, error: error.message };
    }
    if (!data.user) {
      return { user: null, error: 'Unable to create customer account' };
    }
    if (data.session) {
      await supabase.from('customer_profiles').upsert(
        {
          id: data.user.id,
          full_name: params.fullName.trim(),
          email: params.email.trim(),
          mobile: params.mobile.trim(),
          role: requestedRole,
        },
        { onConflict: 'id' }
      );
    }
    return {
      user: {
        id: data.user.id,
        email: data.user.email ?? params.email.trim(),
        fullName: params.fullName.trim(),
        mobile: params.mobile.trim(),
        role: requestedRole,
        isAdmin: false,
      },
      needsEmailConfirm: !data.session,
    };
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
    if (!supabase) return { user: null };
    try {
      const [products, categories] = await Promise.all([
        this.fetchPublicProducts(),
        this.fetchCategories(),
      ]);
      const { data: userRes } = await supabase.auth.getUser();
      const authUser = userRes.user;
      if (!authUser) {
        return {
          user: null,
          products: products ?? undefined,
          categories: categories ?? undefined,
        };
      }

      const [
        profileRes,
        adminRes,
        addressesRes,
        wishlistRes,
        cartRes,
        ordersRes,
        returnsRes,
        complaintsRes,
      ] = await Promise.all([
        supabase.from('customer_profiles').select('*').eq('id', authUser.id).maybeSingle(),
        supabase.from('admin_users').select('user_id').eq('user_id', authUser.id).maybeSingle(),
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
      const profile = profileRes.data;
      const isAdmin = Boolean(adminRes.data?.user_id) || profile?.role === 'admin';

      return {
        user: {
          id: authUser.id,
          email: profile?.email ?? authUser.email ?? '',
          fullName: profile?.full_name ?? meta.full_name ?? 'Customer',
          mobile: profile?.mobile ?? meta.mobile,
          role: (profile?.role as CustomerAuthUser['role']) ?? 'customer',
          isAdmin,
        },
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
          !cartRes.error && cartRes.data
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
      return { user: null };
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
    avatarUrl?: string;
  }): Promise<void> {
    const userId = await getAuthenticatedUserId();
    if (!supabase || !userId) return;
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.fullName !== undefined) updatePayload.full_name = patch.fullName.trim();
    if (patch.mobile !== undefined) updatePayload.mobile = patch.mobile.trim();
    if (patch.avatarUrl !== undefined) updatePayload.avatar_url = patch.avatarUrl;
    await supabase.from('customer_profiles').update(updatePayload).eq('id', userId);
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
