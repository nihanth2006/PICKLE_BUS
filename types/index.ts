export type Role = 'customer' | 'supplier' | 'manufacturer' | 'verification_admin';

export type LanguageCode = 'en' | 'hi' | 'mr' | 'gu' | 'ta' | 'te';

export interface DeliveryAddress {
  id: string;
  label: 'Home' | 'Work' | 'Friend' | 'Other';
  line1: string;
  line2: string;
  isDefault: boolean;
}

export interface ProductSizeOption {
  label: string;
  grams: number;
  price: number;
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
}

export interface ProductImageRecord {
  id: string;
  productId: string;
  imageUrl: string;
  label: string;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductTasteAttributeValues {
  spiceLevel: 'Mild' | 'Medium' | 'Spicy' | 'Extra spicy';
  tanginess: 'Mild' | 'Balanced' | 'Sharp';
  oilBase: 'Sesame' | 'Groundnut' | 'Mustard';
  heroIngredients: string[];
  containsGarlic: boolean;
}

export interface ProductTasteAttributes extends ProductTasteAttributeValues {
  verificationStatus: 'suggested' | 'verified';
  verifiedAt?: string;
}

export interface TasteAttributeSubmission {
  id: string;
  productId: string;
  manufacturerId: string;
  productName: string;
  manufacturerName: string;
  attributes: ProductTasteAttributeValues;
  submittedAt: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedAt?: string;
  reviewNote?: string;
}

export interface CustomerProduct {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  categoryId?: string;
  spiceLevel: 'Mild' | 'Medium' | 'Spicy' | 'Extra spicy';
  tangyLevel: 'Low' | 'Balanced' | 'Tangy';
  price: number;
  weightLabel: string;
  rating: number;
  reviewsCount: number;
  maker: string;
  origin: string;
  fssai: string;
  image: string;
  description: string;
  ingredients: string;
  storage: string;
  allergens: string;
  traceability: string;
  sizes: ProductSizeOption[];
  isAvailable: boolean;
  tasteAttributes?: ProductTasteAttributes;
  galleryImages?: ProductImageRecord[];
}

export interface CartItem {
  productId: string;
  name: string;
  maker: string;
  sizeLabel: string;
  unitPrice: number;
  quantity: number;
  image: string;
}

export interface OrderTimelineStep {
  label: string;
  timestamp: string;
  completed: boolean;
  current?: boolean;
  note?: string;
}

export interface CustomerOrder {
  id: string;
  date: string;
  status: 'IN TRANSIT' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED' | 'CONFIRMED';
  expectedDate: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  address: string;
  paymentMethod: string;
  timeline: OrderTimelineStep[];
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  productName: string;
  reason: string;
  notes: string;
  status: 'UNDER REVIEW' | 'APPROVED' | 'COMPLETED';
  createdAt: string;
  image?: string;
}

export interface ComplaintRecord {
  id: string;
  orderId: string;
  productName: string;
  category: string;
  batchRef?: string;
  description: string;
  status: 'UNDER REVIEW' | 'INFO REQUESTED' | 'RESOLVED';
  createdAt: string;
}

export type TasteIngredient = 'Mango' | 'Gongura' | 'Lemon' | 'Amla' | 'Chilli' | 'Tomato';

export interface TasteProfile {
  heatLevel: 'Mild' | 'Medium' | 'Spicy' | 'Extra spicy';
  tanginess: 'Mildly tangy' | 'Balanced' | 'Sharp & sour';
  oilBase: 'Sesame oil' | 'Groundnut oil' | 'Mustard oil';
  favouriteBase: TasteIngredient[];
  garlicPreference: 'With garlic' | 'No garlic / Jain';
  jarSize: '250 g' | '500 g' | '1 kg';
}

export interface SupplierIngredient {
  id: string;
  name: string;
  category: string;
  grade: string;
  lotId: string;
  availableKg: number;
  reservedKg: number;
  minOrderKg: number;
  pricePerKg: number;
  unit: 'kg' | 'quintal' | 'L';
  status: 'Available' | 'Low stock' | 'Unavailable';
  origin: string;
  leadTime: string;
  validUntil: string;
  image: string;
  description: string;
  lastUpdated: string;
}

export interface QuotationRequest {
  id: string;
  manufacturerName: string;
  location: string;
  ingredientName: string;
  grade: string;
  quantityKg: number;
  deliveryBy: string;
  deadline: string;
  timeRemaining: string;
  packaging: string;
  status: 'NEW' | 'DRAFT' | 'SUBMITTED' | 'ACCEPTED' | 'DECLINED';
  qualityRequirements: string[];
  manufacturerNote: string;
  offeredPricePerKg?: number;
  deliveryCharge?: number;
  paymentTerms?: string;
}

export interface SupplierOrder {
  id: string;
  manufacturerName: string;
  address: string;
  createdDate: string;
  deliveryBy: string;
  ingredientName: string;
  grade: string;
  lotId: string;
  quantityKg: number;
  pricePerKg: number;
  deliveryCharge: number;
  totalValue: number;
  paymentTerms: string;
  status: 'NEW' | 'CONFIRMED' | 'PREPARING' | 'DISPATCHED' | 'COMPLETED';
  image: string;
}

export interface ShipmentTracking {
  id: string;
  orderId: string;
  buyerName: string;
  ingredientSummary: string;
  origin: string;
  destination: string;
  dispatchedDate: string;
  expectedDate: string;
  vehicleRef: string;
  packages: string;
  status: 'IN TRANSIT' | 'DELIVERED' | 'PREPARING';
  currentStepIndex: number;
  steps: OrderTimelineStep[];
}

export interface QualityRecord {
  id: string;
  ingredientName: string;
  lotId: string;
  origin: string;
  inspectionDate: string;
  moisturePct: string;
  gradeResult: string;
  certificateNo: string;
  status: 'ACCEPTED' | 'REVIEW DUE' | 'ISSUE';
  image: string;
  inspector: string;
  notes: string;
}

export interface InvoiceRecord {
  id: string;
  buyerName: string;
  poId: string;
  amount: number;
  dueLabel: string;
  status: 'Pending' | 'Overdue' | 'Paid';
  issuedDate: string;
  gstin: string;
}

export interface ValidationCheck {
  id: string;
  title: string;
  detail: string;
  status: 'PASS' | 'FAIL' | 'NOT CHECKED';
}

export interface BatchLotUsage {
  ingredient: string;
  lotId: string;
  quantityLabel: string;
}

export interface ProductionBatch {
  id: string;
  productName: string;
  recipeVersion: string;
  targetKg: number;
  actualKg: number;
  operator: string;
  startedAt: string;
  status: 'QUALITY REVIEW' | 'IN PROGRESS' | 'PLANNED' | 'AWAITING APPROVAL' | 'COMPLETED' | 'BLOCKED';
  validations: ValidationCheck[];
  lotsUsed: BatchLotUsage[];
}

export interface FinishedGoodSku {
  id: string;
  name: string;
  sku: string;
  jarSize: string;
  inStockJars: number;
  reservedJars: number;
  sellingPrice: number;
  batchRef: string;
  status: 'Available' | 'Low stock';
}

export interface SupplierComparisonItem {
  id: string;
  name: string;
  location: string;
  availableKg: number;
  pricePerKg: number;
  score: number;
  qualityScore: number;
  deliveryScore: number;
  priceScore: number;
  availabilityScore: number;
  docsStatus: 'Reviewed' | 'Incomplete';
  fssaiOrReg: string;
}

export interface ManufacturerComplaint {
  id: string;
  productName: string;
  quote: string;
  suggestedCategory: string;
  linkedBatch: string;
  severity: 'HIGH' | 'REVIEW' | 'RESOLVED';
  customerCity: string;
  date: string;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  targetId: string;
  timestamp: string;
}

export interface Conversation {
  id: string;
  initials: string;
  partyName: string;
  lastMessage: string;
  timestamp: string;
  unreadCount: number;
  linkedRecordId: string;
  linkedRecordType: 'PO' | 'QT' | 'INV';
  roleContext: 'supplier' | 'manufacturer';
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  from: 'me' | 'them';
  text: string;
  time: string;
  state?: 'Sent' | 'Delivered' | 'Read';
  attachmentType?: 'photo' | 'document';
  attachmentTitle?: string;
  attachmentSubtitle?: string;
  attachmentImage?: string;
}

export interface AppNotification {
  id: string;
  role: Role;
  icon: string;
  title: string;
  body: string;
  time: string;
  targetRoute: string;
  unread: boolean;
}

export type ManufacturerApplicationStatus =
  | 'Draft'
  | 'Pending'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Suspended';

export type BusinessType =
  | 'Individual'
  | 'Sole Proprietorship'
  | 'Partnership'
  | 'LLP'
  | 'Private Limited Company'
  | 'Other';

export type ManufacturerDocType =
  | 'fssai_certificate'
  | 'business_registration'
  | 'gst_certificate'
  | 'pan_card'
  | 'owner_id_proof'
  | 'factory_photo'
  | 'product_image';

export interface ManufacturerProfile {
  id: string;
  fullName: string;
  businessEmail: string;
  mobileNumber: string;
  emailVerified: boolean;
  mobileVerified: boolean;
  termsAccepted: boolean;
  termsAcceptedAt?: string;

  companyName: string;
  businessType: BusinessType;
  businessRegNumber: string;
  gstin: string;
  panNumber: string;
  yearOfEstablishment?: number;
  businessAddress: string;
  state: string;
  district: string;
  city: string;
  pinCode: string;
  manufacturingUnitAddress: string;
  contactPersonName: string;
  designation: string;
  alternateMobile: string;

  pickleTypes: string[];
  productionCapacity: string;
  fssaiNumber: string;
  fssaiExpiryDate: string;
  packagingTypes: string[];
  shelfLifeStandards: string;
  rawMaterialSources: string;
  hygieneCertifications: string;

  currentStep: number;
  status: ManufacturerApplicationStatus;
  rejectionReason: string;
  requestedDocsNote: string;
  adminNotes: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  approvedAt?: string;
  suspendedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManufacturerBankDetails {
  manufacturerId: string;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branchName: string;
  updatedAt?: string;
}

export interface ManufacturerDocument {
  id: string;
  manufacturerId: string;
  docType: ManufacturerDocType;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageBucket: string;
  storagePath: string;
  verificationStatus: 'Uploaded' | 'Verified' | 'Needs Resubmission';
  adminNote: string;
  uploadedAt: string;
}

export interface ManufacturerProduct {
  id: string;
  manufacturerId: string;
  name: string;
  category: string;
  packagingSizes: string[];
  shelfLife: string;
  sellingPrice: number;
  isActive: boolean;
  imageUrl: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManufacturerAuditLog {
  id: string;
  manufacturerId: string;
  actorUserId?: string;
  actorRole: 'manufacturer' | 'admin';
  action: string;
  fromStatus?: string;
  toStatus?: string;
  note: string;
  createdAt: string;
}

export interface ManufacturerApplicationDetail {
  profile: ManufacturerProfile;
  bankDetails: ManufacturerBankDetails | null;
  documents: ManufacturerDocument[];
  auditLogs: ManufacturerAuditLog[];
  products: ManufacturerProduct[];
}

