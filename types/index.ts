export type Role = 'customer' | 'supplier' | 'manufacturer' | 'verification_admin' | 'shop_owner';

export type PlatformRoleId =
  | 'super_admin'
  | 'verification_admin'
  | 'manufacturer'
  | 'supplier'
  | 'customer'
  | 'shop_owner';

export interface VerificationAdminMember {
  userId: string;
  fullName: string;
  email: string;
  roleId: PlatformRoleId | string;
  isSuperAdmin: boolean;
  status: 'Active' | 'Invitation Pending';
  assignedAt: string;
  lastSignInAt?: string | null;
}

export interface SupplierProfile {
  id: string;
  orgName: string;
  supplierType: string;
  contactPerson: string;
  email: string;
  mobile: string;
  aadhaarLast4: string;
  aadhaarVerified: boolean;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branchName: string;
  verificationStatus: 'Pending' | 'Under Review' | 'Verified' | 'Rejected';
  city?: string;
  district?: string;
  state?: string;
  pinCode?: string;
  serviceableLocations?: string[];
  estimatedLeadDays?: number;
  fssaiOrRegNo?: string;
  docsVerified?: boolean;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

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
  manualOutOfStock?: boolean;
  tasteAttributes?: ProductTasteAttributes;
  galleryImages?: ProductImageRecord[];
  activeBatchStockJars?: number;
  sizeStockMap?: Record<string, number>;
  shelfLifeInfo?: string;
  nextBestBefore?: string;
  activeBatchRef?: string;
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
  ownerId?: string;
  fpoId?: string;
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
  estimatedDeliveryDays?: number;
  serviceableLocations?: string[];
  validUntil: string;
  image: string;
  description: string;
  lastUpdated: string;
}

export interface QuotationRequest {
  id: string;
  ownerId?: string;
  fpoId?: string;
  requestId?: string;
  ingredientId?: string;
  manufacturerName: string;
  location: string;
  ingredientName: string;
  grade: string;
  quantityKg: number;
  unit?: 'kg' | 'quintal' | 'L';
  maxBudgetPerUnit?: number;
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
  ownerId?: string;
  fpoId?: string;
  fpoName?: string;
  requestId?: string;
  ingredientId?: string;
  manufacturerName: string;
  address: string;
  createdDate: string;
  deliveryBy: string;
  ingredientName: string;
  grade: string;
  lotId: string;
  quantityKg: number;
  unit?: 'kg' | 'quintal' | 'L';
  pricePerKg: number;
  deliveryCharge: number;
  totalValue: number;
  paymentTerms: string;
  status: 'NEW' | 'CONFIRMED' | 'PREPARING' | 'DISPATCHED' | 'COMPLETED';
  image: string;
  splitGroupId?: string;
  idempotencyKey?: string;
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

export type CanonicalIngredientUnit = 'kg' | 'g' | 'L' | 'ml';

export type BatchType = 'Regular' | 'Trial' | 'Rework';

export type RecipeApprovalStatus = 'Approved' | 'Draft' | 'Archived';

export type LotQualityStatus =
  | 'Accepted'
  | 'Pending Inspection'
  | 'Quarantined'
  | 'Rejected'
  | 'Expired';

export type CuringStatus =
  | 'Not Applicable'
  | 'Not Started'
  | 'In Progress'
  | 'Inspection Due'
  | 'Expected Completion Reached'
  | 'Extended'
  | 'Completed'
  | 'Quality Review Required';

export type StageExecutionStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'Verified'
  | 'Blocked';

export interface RecipeIngredientRequirement {
  id: string;
  ingredientName: string;
  quantity: number;
  unit: CanonicalIngredientUnit;
  isOptional: boolean;
  sortOrder: number;
}

export interface RecipeStageTemplate {
  id: string;
  stageNumber: number;
  title: string;
  description: string;
  defaultDurationHours: number;
  requiresSupervisorVerification: boolean;
}

export interface PickleRecipe {
  id: string;
  productId: string;
  productName: string;
  recipeName: string;
  version: string;
  approvalStatus: RecipeApprovalStatus;
  baseYieldKg: number;
  curingRequired: boolean;
  curingMethod: string;
  defaultCuringDays: number;
  shelfLifeMonths: number;
  shelfLifeLabel: string;
  qualityChecks: string[];
  defaultPackaging: {
    packagingType: string;
    jarMaterial: string;
    jarSize: string;
    labelVersion: string;
    storageInstructions: string;
  };
  ingredients: RecipeIngredientRequirement[];
  stages: RecipeStageTemplate[];
  notes: string;
}

export interface ManufacturerInventoryLot {
  id: string;
  materialName: string;
  supplierName: string;
  lotId: string;
  availableQty: number;
  reservedQty: number;
  unit: CanonicalIngredientUnit;
  purchaseDate: string;
  dispatchDate?: string;
  receivedDate: string;
  inspectionDate: string;
  acceptanceDate?: string;
  expiryDate?: string;
  qualityStatus: LotQualityStatus;
  storageLocation: string;
}

export interface PlantEmployee {
  id: string;
  employeeCode: string;
  fullName: string;
  role: 'Supervisor' | 'Lead Operator' | 'Operator' | 'QA Inspector';
  shift: string;
  unitName: string;
  isActive: boolean;
}

export interface SelectedLotAllocation {
  lotRecordId: string;
  lotId: string;
  supplierName: string;
  allocatedQty: number;
  unit: CanonicalIngredientUnit;
  availableSnapshot: number;
  purchaseDate: string;
  dispatchDate?: string;
  receivedDate: string;
  inspectionDate: string;
  acceptanceDate?: string;
  expiryDate?: string;
  qualityStatus: LotQualityStatus;
  allocatedAt?: string;
  consumedAt?: string;
}

export interface BatchIngredientAllocation {
  id: string;
  ingredientName: string;
  requiredQty: number;
  plannedQty: number;
  allocatedQty: number;
  actualConsumedQty?: number;
  returnedQty?: number;
  returnReason?: string;
  returnedAt?: string;
  returnedBy?: string;
  unit: CanonicalIngredientUnit;
  selectedLots: SelectedLotAllocation[];
  varianceQty: number;
  allocationStatus: 'Exact' | 'Pending' | 'Insufficient' | 'Deviated' | 'Consumed';
  deviationReason: string;
  deviationApproved: boolean;
  deviationApprovedBy: string;
}

export interface BatchMaterialReturn {
  id: string;
  batchId: string;
  allocationId: string;
  lotRecordId: string;
  lotCode: string;
  ingredientName: string;
  returnedQty: number;
  unit: CanonicalIngredientUnit;
  reason: string;
  returnedBy: string;
  returnedAt: string;
}

export interface BatchTeamAssignment {
  supervisor: string;
  leadOperator: string;
  supportingOperators: string[];
  qualityInspector: string;
  productionShift: string;
  productionUnit: string;
  mixingVesselId: string;
}

export interface BatchProcessStage {
  id: string;
  stageNumber: number;
  title: string;
  assignedOperator: string;
  plannedStartAt: string;
  actualStartAt?: string;
  expectedCompletionAt: string;
  actualCompletionAt?: string;
  actualQuantityKg?: number;
  rejectedQuantityKg?: number;
  wastageQuantityKg?: number;
  equipmentUsed?: string;
  status: StageExecutionStatus;
  observations: string;
  photoUri?: string;
  supervisorVerified: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
  requiresSupervisorVerification?: boolean;
}

export type QualityCheckResultStatus = 'Pending' | 'Pass' | 'Fail' | 'Warning';

export type QualityCheckApprovalStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Reinspection Requested';

export interface BatchQualityCheckItem {
  id: string;
  name: string;
  applicable: boolean;
  acceptanceCriteria: string;
  expectedCriteria?: string;
  actualResult?: string;
  status: QualityCheckResultStatus;
  checkedBy?: string;
  checkedAt?: string;
  notes?: string;
  evidenceUri?: string;
  correctiveAction?: string;
  reinspectionResult?: string;
  reinspectedAt?: string;
  approvalStatus?: QualityCheckApprovalStatus;
}

export interface CuringObservationEntry {
  id: string;
  recordedAt: string;
  observerName: string;
  eventKind: 'Observation' | 'Inspection' | 'Extension' | 'Completion' | 'QA Approval';
  observation: string;
  photoUri?: string;
}

export interface BatchCuringPlan {
  curingRequired: boolean;
  method: string;
  vesselId: string;
  startDateTime: string;
  expectedDurationDays: number;
  expectedCompletionDate: string;
  plannedInspectionDates: string[];
  actualInspectionDates: string[];
  revisedCompletionDate?: string;
  extensionReason?: string;
  extendedBy?: string;
  extendedAt?: string;
  actualCompletionDate?: string;
  finalApprovalDate?: string;
  approvedBy?: string;
  status: CuringStatus;
  observationLogs?: CuringObservationEntry[];
}

export interface BatchPackagingPlan {
  packagingType: string;
  jarMaterial: string;
  jarSize: string;
  plannedJars: number;
  packagingMaterialLot: string;
  labelVersion: string;
  batchCode: string;
  storageInstructions: string;
  plannedDate: string;
  startDate?: string;
  completionDate?: string;
  fillingDate?: string;
  finalInspectionDate?: string;
}

export interface BatchDateHistoryEntry {
  id: string;
  domain: 'batch' | 'raw_material' | 'stage' | 'curing' | 'packaging';
  eventLabel: string;
  dateKind: 'planned' | 'actual' | 'extended';
  recordedAt: string;
  actorName: string;
  note?: string;
}

export interface BatchStatusHistoryEntry {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  changedBy: string;
  reason: string;
  createdAt: string;
}

export interface BatchPackagingLine {
  id: string;
  jarSize: string;
  jarGrams: number;
  jarsFilled: number;
  acceptedJars: number;
  rejectedJars: number;
  packagingWastageKg: number;
  materialLot: string;
  labelVersion: string;
  batchCode: string;
  packagingStartDate?: string;
  fillingDate?: string;
  packagingCompletionDate?: string;
  finalInspectionPassed: boolean;
  finalInspectionDate?: string;
  approvedDate?: string;
  inspectorName?: string;
}

export interface BatchReconciliationRecord {
  targetKg: number;
  preparedKg: number;
  finishedKg: number;
  samplesKg: number;
  processWastageKg: number;
  packagingLossKg: number;
  rejectedKg: number;
  acceptedKg: number;
  packagedKg: number;
  remainingUnpackagedKg: number;
  varianceKg: number;
  variancePct: number;
  requiresExplanation: boolean;
  varianceExplanation: string;
  updatedAt?: string;
}

export type BatchReleaseDecision = 'Approve & Release' | 'Reject Batch' | 'Place on Hold';

export interface BatchReleaseDecisionRecord {
  decision: BatchReleaseDecision;
  approverName: string;
  approverRole: 'Supervisor' | 'QA Inspector';
  approvedAt: string;
  reason: string;
  releasedKg: number;
  releasedJars: number;
  manufacturingDate?: string;
  expiryDate?: string;
}

export type FinishedInventoryLotStatus =
  | 'Released'
  | 'Published'
  | 'On Hold'
  | 'Blocked'
  | 'Recalled'
  | 'Withdrawn'
  | 'Expired';

export interface FinishedBatchInventoryLot {
  id: string;
  batchId: string;
  productId: string;
  productName: string;
  jarSize: string;
  jarGrams: number;
  acceptedJars: number;
  reservedJars: number;
  soldJars: number;
  sellingPrice: number;
  manufacturingDate: string;
  expiryDate: string;
  batchCode: string;
  labelVersion: string;
  storageInstructions: string;
  shelfLifeLabel: string;
  releasedAt: string;
  releasedBy: string;
  publishedToShop: boolean;
  publishedAt?: string;
  status: FinishedInventoryLotStatus;
  statusReason?: string;
}

export interface BatchTimelineEvent {
  id: string;
  batchId: string;
  eventType: string;
  actorName: string;
  actorRole: string;
  recordedAt: string;
  previousValue: string;
  newValue: string;
  reason: string;
}

export interface ReleaseReadinessBlocker {
  code: string;
  title: string;
  detail: string;
}

export interface ReleaseReadinessResult {
  canRelease: boolean;
  blockers: ReleaseReadinessBlocker[];
  checksPassed: number;
  checksTotal: number;
}

export interface BatchCompleteDates {
  createdAt: string;
  plannedStartDate: string;
  actualStartDate?: string;
  expectedCompletionDate: string;
  actualCompletionDate?: string;
  productionCompletionDate?: string;
  curingCompletionDate?: string;
  finalQualityApprovalDate?: string;
  packagingDate?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  batchReleaseDate?: string;
}

export interface BatchCreationDraft {
  currentStep: number;
  batchId: string;
  createdAt: string;
  productId: string;
  productName: string;
  recipeId: string;
  recipeVersion: string;
  targetKg: number;
  batchType: BatchType;
  productionLocation: string;
  productionNotes: string;
  plannedStartDate: string;
  expectedCompletionDate: string;
  timezone: string;
  lotPicksByIngredient: Record<string, SelectedLotAllocation[]>;
  allocations: BatchIngredientAllocation[];
  team: BatchTeamAssignment;
  stages: BatchProcessStage[];
  qualityChecks: BatchQualityCheckItem[];
  curing: BatchCuringPlan;
  packaging: BatchPackagingPlan;
  lastSavedAt?: string;
}

export interface ProductionBatch {
  id: string;
  productName: string;
  recipeVersion: string;
  targetKg: number;
  actualKg: number;
  preparedKg?: number;
  samplesKg?: number;
  wastageKg?: number;
  rejectedKg?: number;
  packagedKg?: number;
  operator: string;
  startedAt: string;
  status: 'QUALITY REVIEW' | 'IN PROGRESS' | 'PLANNED' | 'AWAITING APPROVAL' | 'COMPLETED' | 'BLOCKED' | 'REJECTED';
  validations: ValidationCheck[];
  lotsUsed: BatchLotUsage[];
  isDraft?: boolean;
  batchType?: BatchType;
  productId?: string;
  recipeId?: string;
  productionLocation?: string;
  productionNotes?: string;
  timezone?: string;
  team?: BatchTeamAssignment;
  allocations?: BatchIngredientAllocation[];
  stages?: BatchProcessStage[];
  curing?: BatchCuringPlan;
  qualityPlan?: BatchQualityCheckItem[];
  packagingPlan?: BatchPackagingPlan;
  packagingLines?: BatchPackagingLine[];
  reconciliation?: BatchReconciliationRecord;
  releaseRecord?: BatchReleaseDecisionRecord;
  manufacturingDate?: string;
  expiryDate?: string;
  releasedAt?: string;
  releasedBy?: string;
  publishedToShop?: boolean;
  materialReturns?: BatchMaterialReturn[];
  timelineEvents?: BatchTimelineEvent[];
  dates?: BatchCompleteDates;
  dateHistory?: BatchDateHistoryEntry[];
  statusHistory?: BatchStatusHistoryEntry[];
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

export type ProcurementUnit = 'kg' | 'L';

export type EligibilityStatus = 'eligible' | 'partially_eligible' | 'ineligible';

export interface ProcurementRequirement {
  id: string;
  manufacturerId?: string;
  rawMaterial: string;
  unit: ProcurementUnit;
  requiredQuantity: number;
  qualityGrade: string;
  maxPricePerUnit: number;
  requiredDeliveryDate: string;
  deliveryAddress: string;
  deliveryCityState?: string;
  notes?: string;
  status: 'DRAFT' | 'EVALUATED' | 'QUOTED' | 'ORDERED' | 'PARTIALLY_ORDERED';
  createdAt?: string;
  updatedAt?: string;
}

export interface RegisteredFpoRecord {
  id: string;
  orgName: string;
  supplierType: string;
  contactPerson: string;
  email: string;
  mobile: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  locationLabel: string;
  serviceableLocations: string[];
  estimatedLeadDays: number;
  fssaiOrRegNo: string;
  verificationStatus: 'Pending' | 'Under Review' | 'Verified' | 'Rejected';
  aadhaarVerified: boolean;
  docsVerified: boolean;
  description: string;
  inventory: SupplierIngredient[];
  qualityRecords: QualityRecord[];
  shipments: ShipmentTracking[];
  quotations: QuotationRequest[];
}

export interface EligibilityCheckItem {
  key: 'product' | 'stock' | 'location' | 'budget' | 'documents';
  label: string;
  status: 'PASS' | 'PARTIAL' | 'FAIL';
  detail: string;
}

export interface FpoScoreBreakdown {
  qualityScore: number;
  deliveryScore: number;
  priceScore: number;
  availabilityScore: number;
  totalScore: number;
  weights: {
    quality: 30;
    delivery: 25;
    price: 25;
    availability: 20;
  };
}

export interface FpoRankingResult {
  id: string;
  requestId: string;
  fpoId: string;
  fpoName: string;
  fpoLocation: string;
  fssaiOrRegNo: string;
  supplierType: string;
  contactPerson: string;
  mobile: string;
  matchedIngredientId?: string;
  matchedIngredientName?: string;
  matchedGrade?: string;
  matchedLotId?: string;
  unit: ProcurementUnit;
  pricePerUnit: number;
  availableQuantity: number;
  minOrderQuantity: number;
  estimatedDeliveryDays: number;
  estimatedDeliveryLabel: string;
  verificationStatus: 'Pending' | 'Under Review' | 'Verified' | 'Rejected';
  docsVerified: boolean;
  eligibilityStatus: EligibilityStatus;
  eligibilityChecks: EligibilityCheckItem[];
  eligibilitySummary: string;
  rankPosition: number;
  breakdown: FpoScoreBreakdown;
  explanationPoints: string[];
  activeQuote?: QuotationRequest;
  fpoRecord: RegisteredFpoRecord;
}

export interface SplitAllocationItem {
  fpoId: string;
  fpoName: string;
  fpoLocation: string;
  ingredientId: string;
  lotId: string;
  grade: string;
  unit: ProcurementUnit;
  allocatedQuantity: number;
  availableQuantity: number;
  pricePerUnit: number;
  lineTotal: number;
  estimatedDeliveryLabel: string;
  score: number;
  eligibilityStatus: EligibilityStatus;
}

export interface SplitAllocationPlan {
  requestId: string;
  rawMaterial: string;
  unit: ProcurementUnit;
  targetQuantity: number;
  allocatedQuantity: number;
  shortfallQuantity: number;
  isFullyCovered: boolean;
  weightedAvgPrice: number;
  totalEstimatedCost: number;
  allocations: SplitAllocationItem[];
}

export interface MarketplaceMediaAttachment {
  name: string;
  path: string;
  url: string;
  mimeType: string;
}

export type FpoListingStatus = 'ACTIVE' | 'LOW_STOCK' | 'SOLD_OUT' | 'EXPIRED' | 'ARCHIVED';

export interface FpoProductListing {
  id: string;
  fpoId: string;
  fpoName: string;
  rawMaterial: string;
  category: string;
  qualityGrade: string;
  unit: 'kg' | 'quintal' | 'L';
  availableQuantity: number;
  reservedQuantity: number;
  minOrderQuantity: number;
  pricePerUnit: number;
  harvestAvailableDate: string;
  expectedDeliveryDays: number;
  expectedDeliveryLabel: string;
  pickupDeliveryLocations: string[];
  origin: string;
  lotId: string;
  description: string;
  productImages: MarketplaceMediaAttachment[];
  qualityCertificates: MarketplaceMediaAttachment[];
  expiresAt: string;
  status: FpoListingStatus;
  linkedIngredientId?: string;
  verificationStatus?: 'Pending' | 'Under Review' | 'Verified' | 'Rejected';
  docsVerified?: boolean;
  fpoCity?: string;
  fpoDistrict?: string;
  fpoState?: string;
  fssaiOrRegNo?: string;
  contactPerson?: string;
  mobile?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type FpoRecipientStatus = 'NEW' | 'VIEWED' | 'QUOTED' | 'ACCEPTED' | 'DECLINED' | 'ORDERED';

export interface FpoRequestRecipient {
  id: string;
  requestId: string;
  manufacturerId: string;
  manufacturerName: string;
  fpoId: string;
  fpoName: string;
  matchedListingId?: string;
  matchedIngredientId?: string;
  rawMaterial: string;
  qualityGrade: string;
  requiredQuantity: number;
  unit: ProcurementUnit;
  maxPricePerUnit: number;
  requiredDeliveryDate: string;
  deliveryAddress: string;
  deliveryCityState: string;
  notes: string;
  matchScore: number;
  eligibilityStatus: EligibilityStatus;
  eligibilitySummary: string;
  status: FpoRecipientStatus;
  supplierNote: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManufacturerListingMatch {
  id: string;
  listingId: string;
  fpoId: string;
  fpoName: string;
  requestId: string;
  manufacturerId: string;
  rawMaterial: string;
  matchScore: number;
  eligibilityStatus: EligibilityStatus;
  matchSummary: string;
  notified: boolean;
  createdAt?: string;
}

export type FpoQuoteStatus =
  | 'REQUESTED'
  | 'DRAFT'
  | 'QUOTED'
  | 'NEGOTIATING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'CONVERTED_TO_PO';

export interface FpoMarketplaceQuote {
  id: string;
  requestId?: string;
  recipientId?: string;
  listingId?: string;
  manufacturerId: string;
  manufacturerName: string;
  fpoId: string;
  fpoName: string;
  initiatedBy: 'manufacturer' | 'supplier';
  rawMaterial: string;
  qualityGrade: string;
  quantity: number;
  unit: 'kg' | 'quintal' | 'L';
  targetPricePerUnit?: number;
  quotedPricePerUnit?: number;
  deliveryCharge: number;
  deliveryBy: string;
  packaging: string;
  paymentTerms: string;
  notes: string;
  status: FpoQuoteStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type ProcurementNotificationEventType =
  | 'REQUEST_SENT_TO_FPO'
  | 'LISTING_MATCHED_MANUFACTURER'
  | 'QUOTE_SUBMITTED'
  | 'SUPPLY_REQUESTED'
  | 'PO_CREATED'
  | 'PO_STATUS_CHANGED';

export interface ProcurementNotification {
  id: string;
  recipientUserId: string;
  recipientRole: 'supplier' | 'manufacturer';
  eventType: ProcurementNotificationEventType;
  title: string;
  body: string;
  targetRoute: string;
  referenceId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface MarketplaceListingMatchEvaluation {
  listing: FpoProductListing;
  matchedRequest: ProcurementRequirement | null;
  isMatch: boolean;
  eligibilityStatus: EligibilityStatus;
  score: number;
  breakdown: FpoScoreBreakdown;
  checks: EligibilityCheckItem[];
  summary: string;
}

export type SpiceFeedbackOption = 'Too mild' | 'Slightly mild' | 'Just right' | 'Too spicy' | 'Extremely spicy';
export type SournessFeedbackOption = 'Not sour enough' | 'Slightly sour' | 'Just right' | 'Too sour' | 'Extremely sour';
export type SaltinessFeedbackOption = 'Not salty enough' | 'Slightly low' | 'Just right' | 'Too salty' | 'Extremely salty';
export type OilLevelFeedbackOption = 'Too little oil' | 'Slightly less oil' | 'Just right' | 'Too much oil';
export type SweetnessFeedbackOption = 'Not sweet enough' | 'Slightly sweet' | 'Balanced' | 'Too sweet';
export type AdditionalTasteIssue =
  | 'Bitter taste'
  | 'Unusual taste'
  | 'Unusual smell'
  | 'Unpleasant mango texture'
  | 'Hard mango pieces'
  | 'Too much chilli flavour'
  | 'Too much salt flavour'
  | 'Other';

export type TasteComplaintCategory =
  | 'Spice Level'
  | 'Sourness'
  | 'Saltiness'
  | 'Oil Level'
  | 'Sweetness'
  | 'Bitterness'
  | 'Aroma and Smell'
  | 'Texture'
  | 'Other Taste Issues';

export type InvestigationStatus =
  | 'New'
  | 'Under Review'
  | 'Investigation in Progress'
  | 'Action Required'
  | 'Investigation Completed'
  | 'Closed';

export interface TasteInternalNote {
  id: string;
  author: string;
  note: string;
  createdAt: string;
}

export interface TasteFeedbackSubmission {
  id: string;
  customerId: string;
  customerName: string;
  orderId: string;
  productId: string;
  productName: string;
  batchRef?: string;
  spiceFeedback: SpiceFeedbackOption;
  sournessFeedback: SournessFeedbackOption;
  saltinessFeedback: SaltinessFeedbackOption;
  oilFeedback: OilLevelFeedbackOption;
  sweetnessFeedback: SweetnessFeedbackOption;
  additionalIssues: AdditionalTasteIssue[];
  overallRating: number;
  wouldBuyAgain: 'Yes' | 'Maybe' | 'No';
  writtenComment?: string;
  photoUrl?: string;
  categories: {
    category: TasteComplaintCategory;
    subcategory: string;
    confidence: number;
  }[];
  investigationStatus: InvestigationStatus;
  assignedOwner?: string;
  internalNotes?: TasteInternalNote[];
  findings?: string;
  possibleCauses?: string[];
  correctiveActions?: string[];
  completedAt?: string;
  createdAt: string;
}

export interface NotebookExtraField {
  label: string;
  value: string;
}

export interface NotebookExtractedEntry {
  id: string;
  serialNo: string;
  date: string;
  month: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  customerName: string;
  remarks: string;
  confidence: 'High' | 'Medium' | 'Low';
  extraFields?: NotebookExtraField[];
  sourcePageNumber?: number;
  sourceFileName?: string;
  extractionStatus?: 'Verified' | 'Needs Review' | 'Duplicate Flagged';
  duplicateOfPage?: number;
}

export type NotebookApprovalStatus = 'Pending Approval' | 'Approved' | 'Rejected';

export interface NotebookApprovalEvent {
  id: string;
  status: NotebookApprovalStatus;
  actorName: string;
  note: string;
  recordedAt: string;
}

export interface NotebookDigitizationRecord {
  id: string;
  title: string;
  sourceFileName: string;
  mimeType: string;
  detectedColumns: string[];
  entries: NotebookExtractedEntry[];
  reportedTotalQty?: string;
  reportedTotalSales?: string;
  calculatedTotalQty: number;
  calculatedTotalSales: number;
  confirmedBy: string;
  createdAt: string;
  approvalStatus: NotebookApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  approvalNote?: string;
  approvalHistory?: NotebookApprovalEvent[];
  sourceFingerprint?: string;
  pdfSessionId?: string;
  sourcePageCount?: number;
  sourcePdfStoragePath?: string;
}

export type SlowStockClassification =
  | 'Normal Moving'
  | 'Slow Moving'
  | 'Very Slow Moving'
  | 'No Recent Sales'
  | 'Nearing Expiry'
  | 'On Hold'
  | 'Expired';

export interface SlowStockAssessmentRecord {
  batchId: string;
  productId: string;
  productName: string;
  category: string;
  originalProducedKg: number;
  releasedQuantityKg: number;
  soldQuantityKg: number;
  reservedQuantityKg: number;
  availableUnsoldKg: number;
  salesPercentage: number;
  remainingPercentage: number;
  manufacturingDate: string;
  expiryDate: string;
  batchReleaseDate: string;
  lastSaleDate: string | null;
  stockAgeDays: number;
  daysSinceLastSale: number;
  avgDailySalesKg: number;
  stockTurnover: number;
  classification: SlowStockClassification;
  classificationReason: string;
  estimatedStockValueInr: number;
  isEligibleForRedistribution: boolean;
}

export interface WholesaleShopContactLog {
  id: string;
  date: string;
  actor: string;
  action: string;
  note: string;
}

export type WholesaleShopRelationshipStatus =
  | 'New Prospect'
  | 'Contacted'
  | 'Interested'
  | 'Sample Requested'
  | 'Quotation Sent'
  | 'Negotiation'
  | 'Order Confirmed'
  | 'Not Interested';

export interface WholesaleShopProspect {
  id: string;
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  lat: number;
  lng: number;
  category:
    | 'Kirana Store'
    | 'Grocery Store'
    | 'Provision Store'
    | 'Small Supermarket'
    | 'Local Food Store'
    | 'General Store';
  preferredPacketSizes: string[];
  preferredProducts: string[];
  expectedOrderQty: number;
  paymentTerms: string;
  notes: string;
  lastContactDate: string;
  relationshipStatus: WholesaleShopRelationshipStatus;
  contactHistory: WholesaleShopContactLog[];
}

export interface RepackagingJob {
  id: string;
  batchId: string;
  productId: string;
  productName: string;
  bulkQtyUsedKg: number;
  packetSizeGrams: number;
  plannedPackets: number;
  actualPackets: number;
  rejectedPackets: number;
  packagingWastageKg: number;
  remainingBulkKg: number;
  packagingMaterialLot: string;
  labelVersion: string;
  batchCode: string;
  startDate: string;
  completionDate: string;
  operator: string;
  supervisor: string;
  status: 'Planned' | 'In Progress' | 'Completed' | 'Cancelled';
  createdAt: string;
}

export interface WholesaleOffer {
  id: string;
  shopId: string;
  shopName: string;
  productId: string;
  productName: string;
  batchId: string;
  packetSize: string;
  packetCount: number;
  totalQuantityKg: number;
  wholesalePricePerPacket: number;
  totalOfferValueInr: number;
  minOrderQuantity: number;
  validityDate: string;
  deliveryEstimate: string;
  notes: string;
  status: 'Draft' | 'Offer Sent' | 'Interested' | 'Accepted' | 'Declined' | 'Converted to Order';
  createdAt: string;
}

export type WholesaleOrderStatus =
  | 'Draft'
  | 'Offer Sent'
  | 'Interested'
  | 'Quotation Accepted'
  | 'Order Confirmed'
  | 'Packing'
  | 'Ready for Dispatch'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled';

export interface ShopOwnerProfile {
  id: string;
  userId: string;
  shopName: string;
  ownerName: string;
  mobile: string;
  email: string;
  shopType: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  linkedManufacturerId?: string;
  createdAt: string;
}

export interface ManufacturerOutletShop {
  id: string;
  manufacturerId: string;
  shopName: string;
  ownerName: string;
  mobile: string;
  email: string;
  shopType: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  linkedUserId?: string;
  createdAt: string;
}

export interface OutletStockOffer {
  id: string;
  manufacturerId: string;
  productId: string;
  productName: string;
  batchId: string;
  packetSize: string; // e.g. '20 g', '100 g', '1 kg'
  packetCount: number;
  pricePerPacket: number;
  totalQuantityKg: number;
  totalValueInr: number;
  reportingPeriod: string;
  manufacturingDate: string;
  expiryDate: string;
  notes?: string;
  status: 'Active' | 'Sold Out' | 'Expired';
  createdAt: string;
}

export interface OutletShopRequest {
  id: string;
  shopId: string;
  shopName: string;
  ownerName: string;
  manufacturerId: string;
  productId: string;
  productName: string;
  packetSize: string;
  packetCount: number;
  preferredDeliveryDate: string;
  estimatedAmountInr: number;
  message?: string;
  status: 'NEW' | 'REVISED_OFFER_SENT' | 'ACCEPTED' | 'REJECTED' | 'CONVERTED_TO_ORDER';
  revisedPacketCount?: number;
  revisedPricePerPacket?: number;
  revisedDeliveryDate?: string;
  revisedDeliveryCharge?: number;
  createdAt: string;
}

export type OutletOrderStatus =
  | 'Confirmed'
  | 'Order Confirmed'
  | 'Processing'
  | 'Packing'
  | 'Ready for Dispatch'
  | 'Dispatched'
  | 'In Transit'
  | 'Delivered'
  | 'Delivery Confirmed'
  | 'Cancelled'
  | 'Returned';

export interface OutletOrder {
  id: string;
  requestId?: string;
  offerId?: string;
  shopId: string;
  shopName: string;
  manufacturerId: string;
  productId: string;
  productName: string;
  batchId: string;
  packetSize: string;
  packetCount: number;
  totalQuantityKg: number;
  unitPricePerPacket: number;
  subtotalInr: number;
  taxInr: number;
  deliveryChargeInr: number;
  grandTotalInr: number;
  expectedDeliveryDate: string;
  status: OutletOrderStatus;
  paymentStatus: 'Unpaid' | 'Partially Paid' | 'Paid' | 'Refunded' | 'Payment Failed';
  vehicleRef?: string;
  deliveryPartner?: string;
  trackingNumber?: string;
  createdAt: string;
  updatedAt: string;
  timeline: OrderTimelineStep[];
}

export interface WholesaleOrder {
  id: string;
  requestId?: string;
  offerId?: string;
  shopId: string;
  shopName: string;
  manufacturerId?: string;
  productId: string;
  productName: string;
  batchId: string;
  packetSize: string;
  packetCount: number;
  totalQuantityKg: number;
  agreedPricePerPacket: number;
  totalValueInr: number;
  expectedDeliveryDate: string;
  status: OutletOrderStatus;
  paymentTerms: string;
  paymentStatus?: 'Unpaid' | 'Partially Paid' | 'Paid' | 'Refunded' | 'Payment Failed';
  vehicleRef?: string;
  deliveryPartner?: string;
  trackingNumber?: string;
  createdAt: string;
  updatedAt: string;
  timeline: OrderTimelineStep[];
}



