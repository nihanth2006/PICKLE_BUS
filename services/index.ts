import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const inviteVerificationAdminSchema = z.object({
  fullName: z.string().trim().min(2, 'Administrator full name is required').max(120),
  email: z.string().trim().email('Enter a valid email address').max(254),
});

export type InviteVerificationAdminValues = z.infer<typeof inviteVerificationAdminSchema>;

export const CUSTOMER_GENDER_OPTIONS = ['Male', 'Female'] as const;
export type CustomerGender = (typeof CUSTOMER_GENDER_OPTIONS)[number];

export const customerRegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  gender: z
    .string()
    .refine(
      (v): v is CustomerGender => (CUSTOMER_GENDER_OPTIONS as readonly string[]).includes(v),
      'Please select your gender'
    ),
  mobile: z
    .string()
    .trim()
    .regex(/^(?:\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const supplierRegisterSchema = z
  .object({
    orgName: z.string().trim().min(2, 'Organization name is required'),
    supplierType: z.string().trim().min(2, 'Select a supplier type'),
    contactPerson: z.string().trim().min(2, 'Contact person name is required'),
    email: z.string().trim().email('Enter a valid email address'),
    mobile: z
      .string()
      .trim()
      .regex(/^(?:\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    aadhaarNumber: z
      .string()
      .trim()
      .regex(/^\d{12}$/, 'Enter a valid 12-digit Aadhaar number'),
    aadhaarConsent: z.boolean().refine((v) => v === true, {
      message: 'Please verify and confirm your Aadhaar details',
    }),
    accountHolderName: z.string().trim().min(2, 'Account holder name is required'),
    bankName: z.string().trim().min(2, 'Bank name is required'),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{9,18}$/, 'Account number must be 9 to 18 digits'),
    confirmAccountNumber: z.string().trim(),
    ifscCode: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), 'Enter a valid 11-character IFSC code'),
    branchName: z.string().trim().min(2, 'Branch name is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
  })
  .refine((v) => v.accountNumber === v.confirmAccountNumber, {
    path: ['confirmAccountNumber'],
    message: 'Bank account numbers do not match',
  });

export type SupplierRegisterFormValues = z.infer<typeof supplierRegisterSchema>;

export const businessRegisterSchema = z.object({
  orgName: z.string().min(2, 'Organization or business name is required'),
  contactPerson: z.string().min(2, 'Contact person name is required'),
  mobile: z.string().min(10, 'Enter a 10-digit mobile number'),
  email: z.string().email('Enter a valid email address'),
  fssaiNumber: z.string().trim().optional().default(''),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const quotationOfferSchema = z.object({
  offeredQty: z.coerce.number().min(1, 'Quantity is required'),
  unitPrice: z.coerce.number().min(1, 'Unit price is required'),
  deliveryCharge: z.coerce.number().min(0, 'Delivery charge must be 0 or more'),
  paymentTerms: z.string().min(3, 'Payment terms required'),
  notes: z.string().optional(),
});

export type QuotationOfferValues = z.infer<typeof quotationOfferSchema>;

export const createBatchSchema = z.object({
  productName: z.string().min(2, 'Product name is required'),
  recipeVersion: z.string().min(2, 'Recipe version is required'),
  targetKg: z.coerce.number().min(5, 'Target batch must be at least 5 kg'),
  operator: z.string().min(2, 'Operator name is required'),
});

export type CreateBatchValues = z.infer<typeof createBatchSchema>;

export const batchStep1Schema = z.object({
  productId: z.string().min(1, 'Select a pickle product'),
  recipeId: z.string().min(1, 'Select a recipe'),
  recipeVersion: z.string().min(2, 'Recipe version is required'),
  targetKg: z.coerce.number().min(5, 'Target batch yield must be at least 5 kg').max(10000, 'Target yield cannot exceed 10,000 kg'),
  batchType: z.enum(['Regular', 'Trial', 'Rework']),
  productionLocation: z.string().trim().min(2, 'Production location is required'),
  plannedStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter planned start date as YYYY-MM-DD'),
  expectedCompletionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter expected completion date as YYYY-MM-DD'),
});

export const batchStep4TeamSchema = z.object({
  supervisor: z.string().min(2, 'Assign a production supervisor'),
  leadOperator: z.string().min(2, 'Assign a lead operator'),
  qualityInspector: z.string().min(2, 'Assign a quality inspector'),
  productionShift: z.string().min(2, 'Select a production shift'),
  productionUnit: z.string().min(2, 'Select a production unit'),
  mixingVesselId: z.string().min(2, 'Select a mixing vessel or equipment ID'),
});

export const batchStep5PackagingSchema = z.object({
  packagingType: z.string().min(2, 'Select a packaging type'),
  jarMaterial: z.string().min(2, 'Enter jar material'),
  jarSize: z.string().min(2, 'Select jar size'),
  plannedJars: z.coerce.number().int().min(1, 'Planned jar count must be at least 1'),
  packagingMaterialLot: z.string().min(2, 'Enter packaging material lot'),
  labelVersion: z.string().min(2, 'Enter label version'),
  batchCode: z.string().min(2, 'Batch code is required'),
  storageInstructions: z.string().min(4, 'Enter storage instructions'),
  plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter packaging planned date as YYYY-MM-DD'),
});

export const curingExtensionSchema = z.object({
  extraDays: z.coerce.number().int().min(1, 'Extension must be at least 1 day').max(90, 'Extension cannot exceed 90 days'),
  reason: z.string().trim().min(5, 'Enter an explicit reason for extending curing'),
});

export const materialReturnSchema = z.object({
  returnedQty: z.coerce.number().positive('Returned quantity must be greater than 0'),
  reason: z.string().trim().min(4, 'Enter a reason for returning unused material'),
});

export const qcCheckEvaluationSchema = z.object({
  status: z.enum(['Pending', 'Pass', 'Fail', 'Warning']),
  actualResult: z.string().trim().min(1, 'Enter observed measurement or result'),
  notes: z.string().trim().optional().default(''),
  correctiveAction: z.string().trim().optional().default(''),
  reinspectionResult: z.string().trim().optional().default(''),
});

export const packagingLineSchema = z.object({
  jarSize: z.string().trim().min(2, 'Select jar size'),
  jarsFilled: z.coerce.number().int().min(1, 'Filled jars must be at least 1'),
  acceptedJars: z.coerce.number().int().min(0, 'Accepted jars cannot be negative'),
  rejectedJars: z.coerce.number().int().min(0, 'Rejected jars cannot be negative'),
  packagingWastageKg: z.coerce.number().min(0, 'Packaging wastage cannot be negative'),
  materialLot: z.string().trim().min(2, 'Enter packaging material lot'),
  labelVersion: z.string().trim().min(2, 'Enter label version'),
  batchCode: z.string().trim().min(2, 'Enter batch code'),
});

export const reconciliationSchema = z.object({
  preparedKg: z.coerce.number().min(0),
  finishedKg: z.coerce.number().min(0),
  samplesKg: z.coerce.number().min(0),
  processWastageKg: z.coerce.number().min(0),
  packagingLossKg: z.coerce.number().min(0),
  rejectedKg: z.coerce.number().min(0),
  varianceExplanation: z.string().trim().optional().default(''),
});

export const batchReleaseSchema = z.object({
  decision: z.enum(['Approve & Release', 'Reject Batch', 'Place on Hold']),
  reason: z.string().trim().min(5, 'Enter a formal release/hold/rejection reason'),
});

export const supportTicketSchema = z.object({
  orderId: z.string().min(3, 'Select an order'),
  productName: z.string().min(2, 'Select a product'),
  category: z.string().min(2, 'Select a category'),
  batchRef: z.string().optional(),
  description: z.string().min(8, 'Please describe the issue in at least 8 characters'),
});

export type SupportTicketValues = z.infer<typeof supportTicketSchema>;

export const PICKLE_TYPE_OPTIONS = [
  'Fruit Pickles',
  'Vegetable Pickles',
  'Mango Pickles',
  'Lemon Pickles',
  'Chilli Pickles',
  'Gongura Pickles',
  'Non-Veg Pickles',
  'Special Pickles',
] as const;

export const PACKAGING_TYPE_OPTIONS = [
  'Glass Jars',
  'PET Jars',
  'Pouches',
  'Bulk Packs',
] as const;

export const PRODUCTION_CAPACITY_OPTIONS = [
  'Up to 500 kg/month',
  '500–2,000 kg/month',
  '2,000–5,000 kg/month',
  '5,000+ kg/month',
] as const;

export const BUSINESS_TYPE_OPTIONS = [
  'Individual',
  'Sole Proprietorship',
  'Partnership',
  'LLP',
  'Private Limited Company',
  'Other',
] as const;

export const manufacturerAccountSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required'),
    businessEmail: z.string().trim().email('Enter a valid business email'),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^(?:\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Please confirm your password'),
    termsAccepted: z.boolean().refine((v) => v === true, {
      message: 'Please accept the Terms and Conditions to continue',
    }),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const manufacturerBusinessSchema = z.object({
  companyName: z.string().trim().min(2, 'Company / Manufacturer name is required'),
  businessType: z.enum(BUSINESS_TYPE_OPTIONS),
  businessRegNumber: z.string().trim().optional().default(''),
  gstin: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => v === '' || /^[0-9A-Z]{15}$/.test(v),
      'Enter a valid 15-character GSTIN or leave blank'
    ),
  panNumber: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), 'Enter a valid 10-character PAN (e.g. AABCS1429B)'),
  yearOfEstablishment: z.coerce
    .number()
    .int()
    .min(1900, 'Enter a valid year')
    .max(new Date().getFullYear(), 'Year cannot be in the future'),
  businessAddress: z.string().trim().min(5, 'Registered business address is required'),
  state: z.string().trim().min(2, 'State is required'),
  district: z.string().trim().min(2, 'District is required'),
  city: z.string().trim().min(2, 'City is required'),
  pinCode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  manufacturingUnitAddress: z.string().trim().min(5, 'Manufacturing unit address is required'),
  contactPersonName: z.string().trim().min(2, 'Contact person name is required'),
  designation: z.string().trim().min(2, 'Designation is required'),
  alternateMobile: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^(?:\+91[\s-]?)?[6-9]\d{9}$/.test(v),
      'Enter a valid 10-digit alternate mobile or leave blank'
    ),
});

export const manufacturerBankSchema = z
  .object({
    accountHolderName: z.string().trim().min(2, 'Account holder name is required'),
    bankName: z.string().trim().min(2, 'Bank name is required'),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{9,18}$/, 'Account number must be 9 to 18 digits'),
    confirmAccountNumber: z.string().trim(),
    ifscCode: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), 'Enter a valid 11-character IFSC code'),
    branchName: z.string().trim().min(2, 'Branch name is required'),
  })
  .refine((v) => v.accountNumber === v.confirmAccountNumber, {
    path: ['confirmAccountNumber'],
    message: 'Account numbers do not match',
  });

export const manufacturerManufacturingSchema = z.object({
  pickleTypes: z.array(z.string()).min(1, 'Select at least one pickle category manufactured'),
  productionCapacity: z.string().trim().min(2, 'Select or enter monthly/daily production capacity'),
  fssaiNumber: z.string().trim().regex(/^\d{14}$/, 'Enter a valid 14-digit FSSAI license number'),
  fssaiExpiryDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter FSSAI expiry date as YYYY-MM-DD'),
  packagingTypes: z.array(z.string()).min(1, 'Select at least one packaging type'),
  shelfLifeStandards: z.string().trim().optional().default(''),
  rawMaterialSources: z.string().trim().optional().default(''),
  hygieneCertifications: z.string().trim().optional().default(''),
});

export const manufacturerProductSchema = z.object({
  name: z.string().trim().min(2, 'Pickle product name is required'),
  category: z.string().trim().min(2, 'Select a category'),
  packagingSizesText: z.string().trim().min(2, 'Enter packaging sizes (e.g. 250 g, 500 g)'),
  shelfLife: z.string().trim().min(2, 'Enter shelf life (e.g. 12 months)'),
  sellingPrice: z.coerce.number().int().min(1, 'Selling price must be greater than 0'),
  imageUrl: z.string().trim().optional().default(''),
});

export const shopOwnerRegisterSchema = z
  .object({
    shopName: z.string().trim().min(2, 'Shop name is required'),
    ownerName: z.string().trim().min(2, 'Shop owner name is required'),
    mobile: z.string().trim().regex(/^(?:\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    email: z.string().trim().email('Enter a valid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Confirm password is required'),
    shopType: z.string().trim().min(2, 'Shop type is required'),
    address: z.string().trim().min(5, 'Shop address is required'),
    city: z.string().trim().min(2, 'City is required'),
    state: z.string().trim().min(2, 'State is required'),
    pinCode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export type ShopOwnerRegisterFormValues = z.infer<typeof shopOwnerRegisterSchema>;


