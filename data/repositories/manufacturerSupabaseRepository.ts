import { createSignedManufacturerDocUrl } from '@/lib/supabaseStorage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import {
  BusinessType,
  CustomerProduct,
  ManufacturerApplicationDetail,
  ManufacturerApplicationStatus,
  ManufacturerAuditLog,
  ManufacturerBankDetails,
  ManufacturerDocType,
  ManufacturerDocument,
  ManufacturerProduct,
  ManufacturerProfile,
  ProductTasteAttributeValues,
  TasteAttributeSubmission,
  VerificationAdminMember,
} from '@/types';
import { parseProductTasteAttributeValues } from '@/services/tasteMatcher';

type ManufacturerAdminAction =
  | 'start_review'
  | 'approve'
  | 'reject'
  | 'request_docs'
  | 'suspend'
  | 'reactivate';

function mapProfileRow(r: any): ManufacturerProfile {
  return {
    id: r.id,
    fullName: r.full_name ?? '',
    businessEmail: r.business_email ?? '',
    mobileNumber: r.mobile_number ?? '',
    emailVerified: Boolean(r.email_verified),
    mobileVerified: Boolean(r.mobile_verified),
    termsAccepted: Boolean(r.terms_accepted),
    termsAcceptedAt: r.terms_accepted_at ?? undefined,

    companyName: r.company_name ?? '',
    businessType: (r.business_type as BusinessType) ?? 'Sole Proprietorship',
    businessRegNumber: r.business_reg_number ?? '',
    gstin: r.gstin ?? '',
    panNumber: r.pan_number ?? '',
    yearOfEstablishment:
      r.year_of_establishment != null ? Number(r.year_of_establishment) : undefined,
    businessAddress: r.business_address ?? '',
    state: r.state ?? '',
    district: r.district ?? '',
    city: r.city ?? '',
    pinCode: r.pin_code ?? '',
    manufacturingUnitAddress: r.manufacturing_unit_address ?? '',
    contactPersonName: r.contact_person_name ?? '',
    designation: r.designation ?? '',
    alternateMobile: r.alternate_mobile ?? '',

    pickleTypes: Array.isArray(r.pickle_types) ? r.pickle_types : [],
    productionCapacity: r.production_capacity ?? '',
    fssaiNumber: r.fssai_number ?? '',
    fssaiExpiryDate: r.fssai_expiry_date ?? '',
    packagingTypes: Array.isArray(r.packaging_types) ? r.packaging_types : [],
    shelfLifeStandards: r.shelf_life_standards ?? '',
    rawMaterialSources: r.raw_material_sources ?? '',
    hygieneCertifications: r.hygiene_certifications ?? '',

    currentStep: Number(r.current_step ?? 1),
    status: (r.status as ManufacturerApplicationStatus) ?? 'Draft',
    rejectionReason: r.rejection_reason ?? '',
    requestedDocsNote: r.requested_docs_note ?? '',
    adminNotes: r.admin_notes ?? '',
    submittedAt: r.submitted_at ?? undefined,
    reviewedAt: r.reviewed_at ?? undefined,
    reviewedBy: r.reviewed_by ?? undefined,
    approvedAt: r.approved_at ?? undefined,
    suspendedAt: r.suspended_at ?? undefined,
    createdAt: r.created_at ?? undefined,
    updatedAt: r.updated_at ?? undefined,
  };
}

function mapBankRow(r: any): ManufacturerBankDetails {
  return {
    manufacturerId: r.manufacturer_id,
    accountHolderName: r.account_holder_name ?? '',
    bankName: r.bank_name ?? '',
    accountNumber: r.account_number ?? '',
    ifscCode: r.ifsc_code ?? '',
    branchName: r.branch_name ?? '',
    updatedAt: r.updated_at ?? undefined,
  };
}

function mapDocumentRow(r: any): ManufacturerDocument {
  return {
    id: r.id,
    manufacturerId: r.manufacturer_id,
    docType: r.doc_type as ManufacturerDocType,
    fileName: r.file_name,
    mimeType: r.mime_type,
    fileSizeBytes: Number(r.file_size_bytes ?? 0),
    storageBucket: r.storage_bucket ?? 'manufacturer-documents',
    storagePath: r.storage_path,
    verificationStatus: r.verification_status ?? 'Uploaded',
    adminNote: r.admin_note ?? '',
    uploadedAt: r.uploaded_at ?? '',
  };
}

function mapProductRow(r: any): ManufacturerProduct {
  return {
    id: r.id,
    manufacturerId: r.manufacturer_id,
    name: r.name,
    category: r.category,
    packagingSizes: Array.isArray(r.packaging_sizes) ? r.packaging_sizes : [],
    shelfLife: r.shelf_life ?? '',
    sellingPrice: Number(r.selling_price ?? 0),
    isActive: Boolean(r.is_active),
    imageUrl: r.image_url ?? '',
    createdAt: r.created_at ?? undefined,
    updatedAt: r.updated_at ?? undefined,
  };
}

function mapAuditRow(r: any): ManufacturerAuditLog {
  return {
    id: r.id,
    manufacturerId: r.manufacturer_id,
    actorUserId: r.actor_user_id ?? undefined,
    actorRole: r.actor_role === 'admin' ? 'admin' : 'manufacturer',
    action: r.action,
    fromStatus: r.from_status ?? undefined,
    toStatus: r.to_status ?? undefined,
    note: r.note ?? '',
    createdAt: r.created_at ?? '',
  };
}

async function getCurrentUser() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

async function mapTasteSubmissionRows(
  rows: any[]
): Promise<{ submissions: TasteAttributeSubmission[]; error?: string }> {
  if (!supabase || rows.length === 0) return { submissions: [] };
  const productIds = [...new Set(rows.map((row) => row.product_id))];
  const manufacturerIds = [...new Set(rows.map((row) => row.manufacturer_id))];
  const [productsRes, manufacturersRes] = await Promise.all([
    supabase.from('customer_products').select('id, name').in('id', productIds),
    supabase.from('manufacturer_profiles').select('id, company_name').in('id', manufacturerIds),
  ]);
  if (productsRes.error) return { submissions: [], error: productsRes.error.message };
  if (manufacturersRes.error) return { submissions: [], error: manufacturersRes.error.message };

  const productsById = new Map(
    (productsRes.data ?? []).map((product) => [product.id, product.name])
  );
  const manufacturersById = new Map(
    (manufacturersRes.data ?? []).map((manufacturer) => [
      manufacturer.id,
      manufacturer.company_name,
    ])
  );
  const submissions: TasteAttributeSubmission[] = [];
  for (const row of rows) {
    const attributes = parseProductTasteAttributeValues(row.taste_attributes);
    const productName = productsById.get(row.product_id);
    if (!attributes || !productName) {
      return { submissions: [], error: 'A taste submission has invalid attributes or product data.' };
    }
    submissions.push({
      id: row.id,
      productId: row.product_id,
      manufacturerId: row.manufacturer_id,
      productName,
      manufacturerName: manufacturersById.get(row.manufacturer_id) ?? 'Manufacturer',
      attributes,
      submittedAt: row.submitted_at,
      status: row.status,
      reviewedAt: row.reviewed_at ?? undefined,
      reviewNote: row.review_note ?? '',
    });
  }
  return { submissions };
}

export const manufacturerSupabaseRepository = {
  isConfigured(): boolean {
    return isSupabaseConfigured();
  },

  async checkEmailVerification(): Promise<{ verified: boolean; email?: string }> {
    const user = await getCurrentUser();
    if (!user) return { verified: false };
    const verified = Boolean(user.email_confirmed_at);
    if (verified && supabase) {
      await supabase
        .from('manufacturer_profiles')
        .update({ email_verified: true })
        .eq('id', user.id);
    }
    return { verified, email: user.email ?? undefined };
  },

  async resendVerificationEmail(email: string): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase is not configured' };
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  },

  async requestMobileVerificationOtp(
    mobileNumber: string
  ): Promise<{ sent: boolean; smsProviderAvailable: boolean; error?: string }> {
    if (!supabase) {
      return { sent: false, smsProviderAvailable: false, error: 'Supabase is not configured' };
    }
    const normalized = mobileNumber.replace(/\s+/g, '');
    const e164 = normalized.startsWith('+') ? normalized : `+91${normalized}`;
    const { error } = await supabase.auth.updateUser({ phone: e164 });
    if (error) {
      const msg = error.message || '';
      const unavailable =
        /sms|provider|phone|twilio|messagebird|vonage|disabled|unsupported/i.test(msg);
      return { sent: false, smsProviderAvailable: !unavailable, error: msg };
    }
    return { sent: true, smsProviderAvailable: true };
  },

  async verifyMobileOtp(
    mobileNumber: string,
    token: string
  ): Promise<{ verified: boolean; error?: string }> {
    if (!supabase) return { verified: false, error: 'Supabase is not configured' };
    const normalized = mobileNumber.replace(/\s+/g, '');
    const e164 = normalized.startsWith('+') ? normalized : `+91${normalized}`;
    const { error } = await supabase.auth.verifyOtp({
      phone: e164,
      token: token.trim(),
      type: 'phone_change',
    });
    if (error) return { verified: false, error: error.message };
    const user = await getCurrentUser();
    if (user) {
      await supabase
        .from('manufacturer_profiles')
        .update({ mobile_verified: true })
        .eq('id', user.id);
    }
    return { verified: true };
  },

  async markMobileConfirmed(): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase is not configured' };
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: 'Sign in required' };
    const { error } = await supabase
      .from('manufacturer_profiles')
      .update({ mobile_verified: true })
      .eq('id', user.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  },

  async fetchOwnOnboardingState(): Promise<ManufacturerApplicationDetail | null> {
    if (!supabase) return null;
    const user = await getCurrentUser();
    if (!user) return null;

    const [profileRes, bankRes, docsRes, auditRes, productsRes] = await Promise.all([
      supabase.from('manufacturer_profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase
        .from('manufacturer_bank_details')
        .select('*')
        .eq('manufacturer_id', user.id)
        .maybeSingle(),
      supabase
        .from('manufacturer_documents')
        .select('*')
        .eq('manufacturer_id', user.id)
        .order('uploaded_at', { ascending: false }),
      supabase
        .from('manufacturer_audit_logs')
        .select('*')
        .eq('manufacturer_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('manufacturer_products')
        .select('*')
        .eq('manufacturer_id', user.id)
        .order('created_at', { ascending: false }),
    ]);

    if (profileRes.error || !profileRes.data) return null;

    return {
      profile: mapProfileRow(profileRes.data),
      bankDetails: !bankRes.error && bankRes.data ? mapBankRow(bankRes.data) : null,
      documents: !docsRes.error && docsRes.data ? docsRes.data.map(mapDocumentRow) : [],
      auditLogs: !auditRes.error && auditRes.data ? auditRes.data.map(mapAuditRow) : [],
      products: !productsRes.error && productsRes.data ? productsRes.data.map(mapProductRow) : [],
    };
  },

  async saveProfileDraft(
    patch: Partial<ManufacturerProfile>
  ): Promise<{ profile: ManufacturerProfile | null; error?: string }> {
    if (!supabase) return { profile: null, error: 'Supabase is not configured' };
    const user = await getCurrentUser();
    if (!user) return { profile: null, error: 'Authenticated session required' };

    const dbPayload: Record<string, any> = { id: user.id };
    if (patch.fullName !== undefined) dbPayload.full_name = patch.fullName.trim();
    if (patch.businessEmail !== undefined) dbPayload.business_email = patch.businessEmail.trim();
    if (patch.mobileNumber !== undefined) dbPayload.mobile_number = patch.mobileNumber.trim();
    if (patch.emailVerified !== undefined) dbPayload.email_verified = patch.emailVerified;
    if (patch.mobileVerified !== undefined) dbPayload.mobile_verified = patch.mobileVerified;
    if (patch.termsAccepted !== undefined) {
      dbPayload.terms_accepted = patch.termsAccepted;
      if (patch.termsAccepted) dbPayload.terms_accepted_at = new Date().toISOString();
    }
    if (patch.companyName !== undefined) dbPayload.company_name = patch.companyName.trim();
    if (patch.businessType !== undefined) dbPayload.business_type = patch.businessType;
    if (patch.businessRegNumber !== undefined)
      dbPayload.business_reg_number = patch.businessRegNumber.trim();
    if (patch.gstin !== undefined) dbPayload.gstin = patch.gstin.trim().toUpperCase();
    if (patch.panNumber !== undefined) dbPayload.pan_number = patch.panNumber.trim().toUpperCase();
    if (patch.yearOfEstablishment !== undefined)
      dbPayload.year_of_establishment = patch.yearOfEstablishment || null;
    if (patch.businessAddress !== undefined)
      dbPayload.business_address = patch.businessAddress.trim();
    if (patch.state !== undefined) dbPayload.state = patch.state.trim();
    if (patch.district !== undefined) dbPayload.district = patch.district.trim();
    if (patch.city !== undefined) dbPayload.city = patch.city.trim();
    if (patch.pinCode !== undefined) dbPayload.pin_code = patch.pinCode.trim();
    if (patch.manufacturingUnitAddress !== undefined)
      dbPayload.manufacturing_unit_address = patch.manufacturingUnitAddress.trim();
    if (patch.contactPersonName !== undefined)
      dbPayload.contact_person_name = patch.contactPersonName.trim();
    if (patch.designation !== undefined) dbPayload.designation = patch.designation.trim();
    if (patch.alternateMobile !== undefined)
      dbPayload.alternate_mobile = patch.alternateMobile.trim();

    if (patch.pickleTypes !== undefined) dbPayload.pickle_types = patch.pickleTypes;
    if (patch.productionCapacity !== undefined)
      dbPayload.production_capacity = patch.productionCapacity.trim();
    if (patch.fssaiNumber !== undefined) dbPayload.fssai_number = patch.fssaiNumber.trim();
    if (patch.fssaiExpiryDate !== undefined)
      dbPayload.fssai_expiry_date = patch.fssaiExpiryDate.trim();
    if (patch.packagingTypes !== undefined) dbPayload.packaging_types = patch.packagingTypes;
    if (patch.shelfLifeStandards !== undefined)
      dbPayload.shelf_life_standards = patch.shelfLifeStandards.trim();
    if (patch.rawMaterialSources !== undefined)
      dbPayload.raw_material_sources = patch.rawMaterialSources.trim();
    if (patch.hygieneCertifications !== undefined)
      dbPayload.hygiene_certifications = patch.hygieneCertifications.trim();
    if (patch.currentStep !== undefined) dbPayload.current_step = patch.currentStep;
    if (patch.status === 'Draft' || patch.status === 'Pending') {
      dbPayload.status = patch.status;
    }

    const { data, error } = await supabase
      .from('manufacturer_profiles')
      .upsert(dbPayload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error || !data) {
      return { profile: null, error: error?.message ?? 'Unable to save manufacturer draft' };
    }
    try {
      await supabase.rpc('register_manufacturer_role');
    } catch {
      // Optional RPC if unified_auth_migration.sql has not been applied yet
    }
    return { profile: mapProfileRow(data) };
  },

  async saveBankDetails(bank: {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    branchName: string;
  }): Promise<{ bankDetails: ManufacturerBankDetails | null; error?: string }> {
    if (!supabase) return { bankDetails: null, error: 'Supabase is not configured' };
    const user = await getCurrentUser();
    if (!user) return { bankDetails: null, error: 'Authenticated session required' };

    const { data, error } = await supabase
      .from('manufacturer_bank_details')
      .upsert(
        {
          manufacturer_id: user.id,
          account_holder_name: bank.accountHolderName.trim(),
          bank_name: bank.bankName.trim(),
          account_number: bank.accountNumber.trim(),
          ifsc_code: bank.ifscCode.trim().toUpperCase(),
          branch_name: bank.branchName.trim(),
        },
        { onConflict: 'manufacturer_id' }
      )
      .select('*')
      .single();

    if (error || !data) {
      return { bankDetails: null, error: error?.message ?? 'Unable to save bank details' };
    }
    return { bankDetails: mapBankRow(data) };
  },

  async saveDocumentRecord(doc: {
    docType: ManufacturerDocType;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    storageBucket: string;
    storagePath: string;
  }): Promise<{ document: ManufacturerDocument | null; error?: string }> {
    if (!supabase) return { document: null, error: 'Supabase is not configured' };
    const user = await getCurrentUser();
    if (!user) return { document: null, error: 'Authenticated session required' };

    if (doc.docType !== 'product_image') {
      await supabase
        .from('manufacturer_documents')
        .delete()
        .eq('manufacturer_id', user.id)
        .eq('doc_type', doc.docType);
    }

    const { data, error } = await supabase
      .from('manufacturer_documents')
      .insert({
        manufacturer_id: user.id,
        doc_type: doc.docType,
        file_name: doc.fileName,
        mime_type: doc.mimeType,
        file_size_bytes: doc.fileSizeBytes,
        storage_bucket: doc.storageBucket,
        storage_path: doc.storagePath,
        verification_status: 'Uploaded',
      })
      .select('*')
      .single();

    if (error || !data) {
      return { document: null, error: error?.message ?? 'Unable to save document record' };
    }
    return { document: mapDocumentRow(data) };
  },

  async submitApplication(note?: string): Promise<{
    profile: ManufacturerProfile | null;
    error?: string;
  }> {
    if (!supabase) return { profile: null, error: 'Supabase is not configured' };
    const user = await getCurrentUser();
    if (!user) return { profile: null, error: 'Authenticated session required' };

    const { data: existing } = await supabase
      .from('manufacturer_profiles')
      .select('status')
      .eq('id', user.id)
      .maybeSingle();

    const prevStatus = existing?.status ?? 'Draft';

    const { data, error } = await supabase
      .from('manufacturer_profiles')
      .update({
        status: 'Pending',
        current_step: 4,
        submitted_at: new Date().toISOString(),
      })
      .eq('id', user.id)
      .select('*')
      .single();

    if (error || !data) {
      return { profile: null, error: error?.message ?? 'Unable to submit application' };
    }

    await supabase.from('manufacturer_audit_logs').insert({
      manufacturer_id: user.id,
      actor_user_id: user.id,
      actor_role: 'manufacturer',
      action:
        prevStatus === 'Rejected'
          ? 'Resubmitted application after corrections'
          : 'Submitted manufacturer application for verification',
      from_status: prevStatus,
      to_status: 'Pending',
      note: note ?? '',
    });

    return { profile: mapProfileRow(data) };
  },

  async fetchOwnProducts(): Promise<ManufacturerProduct[]> {
    if (!supabase) return [];
    const user = await getCurrentUser();
    if (!user) return [];
    const { data, error } = await supabase
      .from('manufacturer_products')
      .select('*')
      .eq('manufacturer_id', user.id)
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map(mapProductRow);
  },

  async upsertOwnProduct(input: {
    id?: string;
    name: string;
    category: string;
    packagingSizes: string[];
    shelfLife: string;
    sellingPrice: number;
    isActive: boolean;
    imageUrl: string;
  }): Promise<{ product: ManufacturerProduct | null; error?: string }> {
    if (!supabase) return { product: null, error: 'Supabase is not configured' };
    const user = await getCurrentUser();
    if (!user) return { product: null, error: 'Authenticated session required' };

    const row: Record<string, any> = {
      manufacturer_id: user.id,
      name: input.name.trim(),
      category: input.category.trim(),
      packaging_sizes: input.packagingSizes,
      shelf_life: input.shelfLife.trim(),
      selling_price: Math.round(input.sellingPrice),
      is_active: input.isActive,
      image_url: input.imageUrl.trim(),
    };
    if (input.id) row.id = input.id;

    const { data, error } = await supabase
      .from('manufacturer_products')
      .upsert(row, { onConflict: 'id' })
      .select('*')
      .single();

    if (error || !data) {
      return { product: null, error: error?.message ?? 'Unable to save product' };
    }
    return { product: mapProductRow(data) };
  },

  async deleteOwnProduct(productId: string): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase is not configured' };
    const { error } = await supabase.from('manufacturer_products').delete().eq('id', productId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  },

  async fetchTasteSubmissionProducts(): Promise<{
    products: CustomerProduct[] | null;
    error?: string;
  }> {
    if (!supabase) return { products: null, error: 'Supabase is not configured' };
    const products = await customerSupabaseRepository.fetchPublicProducts();
    if (!products) return { products: null, error: 'Unable to load the customer pickle catalog.' };
    return { products };
  },

  async submitTasteAttributes(input: {
    productId: string;
    attributes: ProductTasteAttributeValues;
  }): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase is not configured' };
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: 'Sign in with an approved manufacturer account.' };
    const { error } = await supabase.from('manufacturer_taste_attribute_submissions').insert({
      product_id: input.productId,
      manufacturer_id: user.id,
      taste_attributes: input.attributes,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  },

  async fetchOwnTasteSubmissions(): Promise<{
    submissions: TasteAttributeSubmission[];
    error?: string;
  }> {
    if (!supabase) return { submissions: [], error: 'Supabase is not configured' };
    const user = await getCurrentUser();
    if (!user) return { submissions: [], error: 'Sign in with an approved manufacturer account.' };
    const { data, error } = await supabase
      .from('manufacturer_taste_attribute_submissions')
      .select('*')
      .eq('manufacturer_id', user.id)
      .order('submitted_at', { ascending: false });
    if (error) return { submissions: [], error: error.message };
    return mapTasteSubmissionRows(data ?? []);
  },

  async adminListTasteSubmissions(): Promise<{
    submissions: TasteAttributeSubmission[];
    error?: string;
  }> {
    if (!supabase) return { submissions: [], error: 'Supabase is not configured' };
    const { data, error } = await supabase
      .from('manufacturer_taste_attribute_submissions')
      .select('*')
      .eq('status', 'Pending')
      .order('submitted_at', { ascending: true });
    if (error) return { submissions: [], error: error.message };
    return mapTasteSubmissionRows(data ?? []);
  },

  async adminReviewTasteSubmission(input: {
    submissionId: string;
    approve: boolean;
    note?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase is not configured' };
    const { error } = await supabase.rpc('review_taste_attribute_submission', {
      p_submission_id: input.submissionId,
      p_approve: input.approve,
      p_note: input.note ?? '',
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  },

  // ==========================
  // ADMIN APPROVAL OPERATIONS
  // ==========================
  async adminListApplications(
    statusFilter?: ManufacturerApplicationStatus | 'All'
  ): Promise<{ applications: ManufacturerProfile[]; error?: string }> {
    if (!supabase) return { applications: [], error: 'Supabase is not configured' };
    let query = supabase
      .from('manufacturer_profiles')
      .select('*')
      .order('submitted_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (statusFilter && statusFilter !== 'All') {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error) return { applications: [], error: error.message };
    return { applications: (data ?? []).map(mapProfileRow) };
  },

  async adminGetApplicationDetail(
    manufacturerId: string
  ): Promise<{ detail: ManufacturerApplicationDetail | null; error?: string }> {
    if (!supabase) return { detail: null, error: 'Supabase is not configured' };

    const [profileRes, bankRes, docsRes, auditRes, productsRes] = await Promise.all([
      supabase.from('manufacturer_profiles').select('*').eq('id', manufacturerId).maybeSingle(),
      supabase
        .from('manufacturer_bank_details')
        .select('*')
        .eq('manufacturer_id', manufacturerId)
        .maybeSingle(),
      supabase
        .from('manufacturer_documents')
        .select('*')
        .eq('manufacturer_id', manufacturerId)
        .order('uploaded_at', { ascending: false }),
      supabase
        .from('manufacturer_audit_logs')
        .select('*')
        .eq('manufacturer_id', manufacturerId)
        .order('created_at', { ascending: false }),
      supabase
        .from('manufacturer_products')
        .select('*')
        .eq('manufacturer_id', manufacturerId)
        .order('created_at', { ascending: false }),
    ]);

    if (profileRes.error || !profileRes.data) {
      return {
        detail: null,
        error: profileRes.error?.message ?? 'Manufacturer application not found',
      };
    }

    return {
      detail: {
        profile: mapProfileRow(profileRes.data),
        bankDetails: !bankRes.error && bankRes.data ? mapBankRow(bankRes.data) : null,
        documents: !docsRes.error && docsRes.data ? docsRes.data.map(mapDocumentRow) : [],
        auditLogs: !auditRes.error && auditRes.data ? auditRes.data.map(mapAuditRow) : [],
        products: !productsRes.error && productsRes.data ? productsRes.data.map(mapProductRow) : [],
      },
    };
  },

  async adminUpdateApplicationStatus(params: {
    manufacturerId: string;
    action: ManufacturerAdminAction;
    note?: string;
    adminNotes?: string;
  }): Promise<{ profile: ManufacturerProfile | null; error?: string; warning?: string }> {
    if (!supabase) return { profile: null, error: 'Supabase is not configured' };
    const adminUser = await getCurrentUser();
    if (!adminUser) return { profile: null, error: 'Admin sign in required' };

    const { data: currentRow, error: readErr } = await supabase
      .from('manufacturer_profiles')
      .select('status')
      .eq('id', params.manufacturerId)
      .maybeSingle();

    if (readErr || !currentRow) {
      return { profile: null, error: readErr?.message ?? 'Manufacturer profile not found' };
    }
    const currentStatus = currentRow.status as ManufacturerApplicationStatus;
    const allowedActions: Record<ManufacturerApplicationStatus, ManufacturerAdminAction[]> = {
      Draft: [],
      Pending: ['start_review', 'approve', 'reject', 'request_docs'],
      'Under Review': ['approve', 'reject', 'request_docs'],
      Approved: ['suspend'],
      Rejected: [],
      Suspended: ['reactivate'],
    };
    if (!allowedActions[currentStatus]?.includes(params.action)) {
      return {
        profile: null,
        error: `Cannot ${params.action.replace('_', ' ')} a manufacturer with status ${currentStatus}.`,
      };
    }
    if (
      ['reject', 'request_docs', 'suspend'].includes(params.action) &&
      !params.note?.trim()
    ) {
      return { profile: null, error: 'A clear reason is required for this action.' };
    }

    const nowIso = new Date().toISOString();
    const patch: Record<string, any> = {
      reviewed_at: nowIso,
      reviewed_by: adminUser.id,
    };
    if (params.adminNotes !== undefined) {
      patch.admin_notes = params.adminNotes.trim();
    }

    let nextStatus: ManufacturerApplicationStatus = 'Under Review';
    let auditAction = 'Updated review status';

    switch (params.action) {
      case 'start_review':
        nextStatus = 'Under Review';
        auditAction = 'Marked application Under Review';
        break;
      case 'approve':
        nextStatus = 'Approved';
        patch.approved_at = nowIso;
        patch.rejection_reason = '';
        patch.requested_docs_note = '';
        auditAction = 'Approved manufacturer application';
        break;
      case 'reject':
        nextStatus = 'Rejected';
        patch.rejection_reason = params.note?.trim() || 'Application rejected after review';
        auditAction = 'Rejected manufacturer application';
        break;
      case 'request_docs':
        nextStatus = 'Under Review';
        patch.requested_docs_note = params.note?.trim() || 'Please upload clear verification documents';
        auditAction = 'Requested additional verification documents';
        break;
      case 'suspend':
        nextStatus = 'Suspended';
        patch.suspended_at = nowIso;
        patch.rejection_reason = params.note?.trim() || 'Suspended by administrator';
        auditAction = 'Suspended manufacturer account';
        break;
      case 'reactivate':
        nextStatus = 'Approved';
        patch.approved_at = nowIso;
        patch.suspended_at = null;
        patch.rejection_reason = '';
        auditAction = 'Reactivated manufacturer account';
        break;
    }

    patch.status = nextStatus;

    const { data, error } = await supabase
      .from('manufacturer_profiles')
      .update(patch)
      .eq('id', params.manufacturerId)
      .eq('status', currentStatus)
      .select('*')
      .maybeSingle();

    if (error || !data) {
      return {
        profile: null,
        error: error?.message ?? 'Manufacturer status changed; refresh and review the current status.',
      };
    }

    const warnings: string[] = [];
    const { error: auditError } = await supabase.from('manufacturer_audit_logs').insert({
      manufacturer_id: params.manufacturerId,
      actor_user_id: adminUser.id,
      actor_role: 'admin',
      action: auditAction,
      from_status: currentRow.status,
      to_status: nextStatus,
      note: params.note?.trim() ?? '',
    });
    if (auditError) warnings.push(`Audit trail could not be saved: ${auditError.message}`);

    let notifTitle = 'Manufacturer Application Update';
    let notifBody = `Your manufacturer registration status has been updated to ${nextStatus}.`;
    let notifIcon = 'shield-checkmark-outline';

    if (params.action === 'approve') {
      notifTitle = 'Manufacturer Application Approved!';
      notifBody = 'Congratulations! Your plant workspace is fully verified. Operational modules and product catalog are now enabled.';
      notifIcon = 'checkmark-circle-outline';
    } else if (params.action === 'reactivate') {
      notifTitle = 'Manufacturer Account Reactivated';
      notifBody = 'Your approved manufacturer account access has been restored.';
      notifIcon = 'checkmark-circle-outline';
    } else if (nextStatus === 'Rejected') {
      notifTitle = 'Application Needs Correction';
      notifBody = `Your manufacturer application requires changes: ${patch.rejection_reason}`;
      notifIcon = 'alert-circle-outline';
    } else if (params.action === 'request_docs') {
      notifTitle = 'Additional Documents Requested';
      notifBody = `Please upload requested verification documents: ${patch.requested_docs_note}`;
      notifIcon = 'document-attach-outline';
    } else if (nextStatus === 'Suspended') {
      notifTitle = 'Manufacturer Account Suspended';
      notifBody = `Your account access has been suspended: ${patch.rejection_reason}`;
      notifIcon = 'ban-outline';
    }

    const { error: notificationError } = await supabase.from('notifications').insert({
      user_id: params.manufacturerId,
      role: 'manufacturer',
      icon: notifIcon,
      title: notifTitle,
      body: notifBody,
      time_label: 'Just now',
      target_route: '/manufacturer/onboarding-status',
      unread: true,
    });
    if (notificationError) {
      warnings.push(`Applicant notification failed: ${notificationError.message}`);
    }

    return { profile: mapProfileRow(data), warning: warnings.length > 0 ? warnings.join(' ') : undefined };
  },

  async adminUpdateDocumentStatus(
    documentId: string,
    verificationStatus: 'Uploaded' | 'Verified' | 'Needs Resubmission',
    adminNote = ''
  ): Promise<{ document: ManufacturerDocument | null; error?: string }> {
    if (!supabase) return { document: null, error: 'Supabase is not configured' };
    const { data, error } = await supabase
      .from('manufacturer_documents')
      .update({
        verification_status: verificationStatus,
        admin_note: adminNote.trim(),
      })
      .eq('id', documentId)
      .select('*')
      .single();
    if (error || !data) {
      return { document: null, error: error?.message ?? 'Unable to update document status' };
    }

    if (data.manufacturer_id) {
      await supabase.from('notifications').insert({
        user_id: data.manufacturer_id,
        role: 'manufacturer',
        icon: verificationStatus === 'Verified' ? 'checkmark-circle-outline' : 'alert-circle-outline',
        title: `Document ${verificationStatus}`,
        body: `Your document (${data.doc_type.replace(/_/g, ' ')}) has been marked as ${verificationStatus}${
          adminNote ? `. Note: ${adminNote}` : ''
        }`,
        time_label: 'Just now',
        target_route: '/manufacturer/onboarding-status',
        unread: true,
      });
    }

    return { document: mapDocumentRow(data) };
  },

  async adminGetSignedDocUrl(storagePath: string) {
    return createSignedManufacturerDocUrl(storagePath, 60 * 15);
  },

  // ==========================================
  // SUPER ADMIN: VERIFICATION ADMIN MANAGEMENT
  // ==========================================
  async superAdminListVerificationAdmins(): Promise<{
    admins: VerificationAdminMember[];
    inviteServiceConfigured: boolean;
    error?: string;
  }> {
    if (!supabase) {
      return {
        admins: [],
        inviteServiceConfigured: false,
        error: 'Supabase is not configured',
      };
    }

    const { data: sessionRes } = await supabase.auth.getSession();
    const token = sessionRes.session?.access_token;
    if (!token) {
      return {
        admins: [],
        inviteServiceConfigured: false,
        error: 'Authenticated Super Admin session required',
      };
    }

    try {
      const response = await fetch('/api/admin/verification-admins', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 503) {
        return {
          admins: [],
          inviteServiceConfigured: false,
          error: payload?.error ?? 'Server invitation service is not configured yet.',
        };
      }
      if (!response.ok) {
        return {
          admins: [],
          inviteServiceConfigured: true,
          error: payload?.error ?? `Unable to load administrators (${response.status})`,
        };
      }
      return {
        admins: Array.isArray(payload?.admins) ? payload.admins : [],
        inviteServiceConfigured: true,
      };
    } catch (err: any) {
      return {
        admins: [],
        inviteServiceConfigured: false,
        error: err?.message ?? 'Unable to reach administrator management API.',
      };
    }
  },

  async superAdminInviteVerificationAdmin(input: {
    fullName: string;
    email: string;
  }): Promise<{
    admin: VerificationAdminMember | null;
    mode?: string;
    message?: string;
    error?: string;
  }> {
    if (!supabase) {
      return { admin: null, error: 'Supabase is not configured' };
    }

    const { data: sessionRes } = await supabase.auth.getSession();
    const token = sessionRes.session?.access_token;
    if (!token) {
      return { admin: null, error: 'Authenticated Super Admin session required' };
    }

    try {
      const response = await fetch('/api/admin/verification-admins/invite', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fullName: input.fullName.trim(),
          email: input.email.trim().toLowerCase(),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          admin: null,
          error: payload?.error ?? `Invitation failed (${response.status})`,
        };
      }
      return {
        admin: payload?.admin ?? null,
        mode: payload?.mode,
        message: payload?.message,
      };
    } catch (err: any) {
      return {
        admin: null,
        error: err?.message ?? 'Unable to reach administrator invitation API.',
      };
    }
  },

  async superAdminRevokeVerificationAdmin(userId: string): Promise<{
    ok: boolean;
    error?: string;
  }> {
    if (!supabase) {
      return { ok: false, error: 'Supabase is not configured' };
    }

    const { data: sessionRes } = await supabase.auth.getSession();
    const token = sessionRes.session?.access_token;
    if (!token) {
      return { ok: false, error: 'Authenticated Super Admin session required' };
    }

    try {
      const response = await fetch('/api/admin/verification-admins/revoke', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ userId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        return {
          ok: false,
          error: payload?.error ?? `Unable to revoke role (${response.status})`,
        };
      }
      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message ?? 'Unable to reach administrator revocation API.',
      };
    }
  },
};
