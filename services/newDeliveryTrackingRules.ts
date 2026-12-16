export type DeliveryStage =
  | 'ORDER_CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_DISPATCH'
  | 'IN_TRANSIT'
  | 'DELIVERED';

export interface DeliveryStageDefinition {
  code: DeliveryStage;
  stepNumber: number;
  label: string;
  shortLabel: string;
  description: string;
  nextActionLabel: string | null;
  icon: string;
  progressPct: number;
  timestampField:
    | 'confirmedAt'
    | 'preparingAt'
    | 'readyForDispatchAt'
    | 'inTransitAt'
    | 'deliveredAt';
  dbTimestampColumn:
    | 'confirmed_at'
    | 'preparing_at'
    | 'ready_for_dispatch_at'
    | 'in_transit_at'
    | 'delivered_at';
  notificationTitle: string;
  notificationMessage: string;
  poStatusSync: 'CONFIRMED' | 'PREPARING' | 'IN_TRANSIT' | 'DELIVERED';
}

export const DELIVERY_STAGES: readonly DeliveryStageDefinition[] = [
  {
    code: 'ORDER_CONFIRMED',
    stepNumber: 1,
    label: 'Order Confirmed',
    shortLabel: 'Confirmed',
    description: 'Supplier confirmed the manufacturer purchase order.',
    nextActionLabel: 'Next Step: Start Preparing',
    icon: 'checkmark-circle-outline',
    progressPct: 20,
    timestampField: 'confirmedAt',
    dbTimestampColumn: 'confirmed_at',
    notificationTitle: 'Order Confirmed',
    notificationMessage: 'Supplier confirmed your purchase order.',
    poStatusSync: 'CONFIRMED',
  },
  {
    code: 'PREPARING',
    stepNumber: 2,
    label: 'Preparing',
    shortLabel: 'Preparing',
    description: 'Supplier is sorting, weighing, and packing the ordered raw materials.',
    nextActionLabel: 'Next Step: Ready for Dispatch',
    icon: 'cube-outline',
    progressPct: 40,
    timestampField: 'preparingAt',
    dbTimestampColumn: 'preparing_at',
    notificationTitle: 'Preparing',
    notificationMessage: 'Your raw materials are being prepared.',
    poStatusSync: 'PREPARING',
  },
  {
    code: 'READY_FOR_DISPATCH',
    stepNumber: 3,
    label: 'Ready for Dispatch',
    shortLabel: 'Ready',
    description: 'Materials are packed, quality-checked, and staged for vehicle loading.',
    nextActionLabel: 'Next Step: Dispatch (In Transit)',
    icon: 'clipboard-outline',
    progressPct: 60,
    timestampField: 'readyForDispatchAt',
    dbTimestampColumn: 'ready_for_dispatch_at',
    notificationTitle: 'Ready for Dispatch',
    notificationMessage: 'Your materials are ready for dispatch.',
    poStatusSync: 'PREPARING',
  },
  {
    code: 'IN_TRANSIT',
    stepNumber: 4,
    label: 'In Transit',
    shortLabel: 'In Transit',
    description: 'Shipment has departed the supplier warehouse and is en route to manufacturer.',
    nextActionLabel: 'Mark as Delivered',
    icon: 'car-outline',
    progressPct: 80,
    timestampField: 'inTransitAt',
    dbTimestampColumn: 'in_transit_at',
    notificationTitle: 'In Transit',
    notificationMessage: 'Your shipment is on its way.',
    poStatusSync: 'IN_TRANSIT',
  },
  {
    code: 'DELIVERED',
    stepNumber: 5,
    label: 'Delivered',
    shortLabel: 'Delivered',
    description: 'Raw materials arrived at the manufacturer facility and are ready for receiving.',
    nextActionLabel: null,
    icon: 'ribbon-outline',
    progressPct: 100,
    timestampField: 'deliveredAt',
    dbTimestampColumn: 'delivered_at',
    notificationTitle: 'Delivered',
    notificationMessage: 'Your materials have been delivered.',
    poStatusSync: 'DELIVERED',
  },
] as const;

export const DELIVERY_STAGE_ORDER: readonly DeliveryStage[] = DELIVERY_STAGES.map((s) => s.code);

export interface DeliveryStatusHistoryRecord {
  id: string;
  shipmentId: string;
  previousStatus: DeliveryStage | null;
  newStatus: DeliveryStage;
  updatedBy: string;
  updatedByName?: string | null;
  notes?: string | null;
  vehicleDetails?: string | null;
  updatedAt: string;
}

export interface DeliveryShipmentRecord {
  id: string;
  purchaseOrderId: string;
  purchaseOrderItemId?: string | null;
  supplierUserId: string;
  manufacturerUserId: string;
  supplierBusinessName: string;
  manufacturerBusinessName: string;
  productId?: string | null;
  productName: string;
  qualityGrade?: string | null;
  orderedQuantity: number;
  unit: string;
  currentStatus: DeliveryStage;
  vehicleDetails?: string | null;
  transporterName?: string | null;
  driverContact?: string | null;
  packagesInfo?: string | null;
  originAddress?: string | null;
  deliveryAddress?: string | null;
  orderDate?: string | null;
  expectedDeliveryDate?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string | null;
  preparingAt?: string | null;
  readyForDispatchAt?: string | null;
  inTransitAt?: string | null;
  deliveredAt?: string | null;
  history?: DeliveryStatusHistoryRecord[];
  /** True when backed by purchase_orders fallback before SQL migration is applied */
  isFallbackMode?: boolean;
}

export function isValidDeliveryStage(value: unknown): value is DeliveryStage {
  return typeof value === 'string' && DELIVERY_STAGE_ORDER.includes(value as DeliveryStage);
}

export function normalizeDeliveryStage(value: unknown): DeliveryStage {
  const raw = String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (isValidDeliveryStage(raw)) return raw;

  switch (raw) {
    case 'NEW':
    case 'ACCEPTED':
    case 'CONFIRMED':
    case 'ORDER_CONFIRMED':
      return 'ORDER_CONFIRMED';
    case 'PREPARING':
    case 'PACKING':
    case 'PROCESSING':
      return 'PREPARING';
    case 'READY':
    case 'READY_FOR_DISPATCH':
    case 'STAGED':
      return 'READY_FOR_DISPATCH';
    case 'DISPATCHED':
    case 'IN_TRANSIT':
    case 'SHIPPED':
    case 'ON_THE_WAY':
      return 'IN_TRANSIT';
    case 'DELIVERED':
    case 'PARTIALLY_RECEIVED':
    case 'RECEIVED':
    case 'COMPLETED':
      return 'DELIVERED';
    default:
      return 'ORDER_CONFIRMED';
  }
}

export function getStageDefinition(stage: DeliveryStage): DeliveryStageDefinition {
  return (
    DELIVERY_STAGES.find((s) => s.code === stage) ?? DELIVERY_STAGES[0]
  );
}

export function getStageIndex(stage: DeliveryStage): number {
  return DELIVERY_STAGE_ORDER.indexOf(stage);
}

export function getNextDeliveryStage(stage: DeliveryStage): DeliveryStage | null {
  const idx = getStageIndex(stage);
  if (idx < 0 || idx >= DELIVERY_STAGE_ORDER.length - 1) return null;
  return DELIVERY_STAGE_ORDER[idx + 1];
}

export function getStageProgressPct(stage: DeliveryStage): number {
  return getStageDefinition(stage).progressPct;
}

export function isStageCompleted(currentStage: DeliveryStage, targetStage: DeliveryStage): boolean {
  const currentIdx = getStageIndex(currentStage);
  const targetIdx = getStageIndex(targetStage);
  if (currentIdx < 0 || targetIdx < 0) return false;
  if (currentStage === 'DELIVERED') return targetIdx <= currentIdx;
  return targetIdx < currentIdx;
}

export function isStageCurrent(currentStage: DeliveryStage, targetStage: DeliveryStage): boolean {
  return currentStage === targetStage;
}

export function mapDeliveryStageToPurchaseOrderStatus(
  stage: DeliveryStage
): 'CONFIRMED' | 'PREPARING' | 'IN_TRANSIT' | 'DELIVERED' {
  return getStageDefinition(stage).poStatusSync;
}

export function mapPurchaseOrderStatusToInitialDeliveryStage(poStatus: unknown): DeliveryStage {
  return normalizeDeliveryStage(poStatus);
}

export interface TransitionValidationInput {
  currentStatus: DeliveryStage;
  targetStatus?: DeliveryStage | null;
  actorRole: 'supplier' | 'manufacturer' | 'admin' | 'customer' | string;
  actorUserId: string;
  supplierUserId: string;
  manufacturerUserId: string;
}

export interface TransitionValidationResult {
  ok: boolean;
  httpStatus: number;
  error?: string;
  nextStatus?: DeliveryStage;
}

/**
 * Enforces strict Supplier-only ownership, sequential 5-stage progression,
 * no stage skipping, no regression/overwriting completed stages, and terminal lock on DELIVERED.
 */
export function validateDeliveryTransition(
  input: TransitionValidationInput
): TransitionValidationResult {
  const actorId = String(input.actorUserId ?? '').trim();
  const supplierId = String(input.supplierUserId ?? '').trim();

  if (!actorId) {
    return { ok: false, httpStatus: 401, error: 'Authentication required to update delivery status.' };
  }

  if (input.actorRole === 'manufacturer' || actorId !== supplierId) {
    return {
      ok: false,
      httpStatus: 403,
      error: 'Only the assigned Supplier can advance delivery stages. Manufacturers have read-only tracking access.',
    };
  }

  if (input.currentStatus === 'DELIVERED') {
    return {
      ok: false,
      httpStatus: 409,
      error: 'This shipment is already marked as Delivered and cannot be modified further.',
    };
  }

  const expectedNext = getNextDeliveryStage(input.currentStatus);
  if (!expectedNext) {
    return {
      ok: false,
      httpStatus: 409,
      error: 'No next delivery stage is available.',
    };
  }

  if (input.targetStatus != null) {
    if (!isValidDeliveryStage(input.targetStatus)) {
      return {
        ok: false,
        httpStatus: 400,
        error: `Invalid delivery stage "${String(input.targetStatus)}".`,
      };
    }

    const currentIdx = getStageIndex(input.currentStatus);
    const targetIdx = getStageIndex(input.targetStatus);

    if (targetIdx <= currentIdx) {
      return {
        ok: false,
        httpStatus: 409,
        error: 'Completed delivery stages are locked and cannot be reverted or overwritten.',
      };
    }

    if (input.targetStatus !== expectedNext) {
      return {
        ok: false,
        httpStatus: 409,
        error: `Stages cannot be skipped. Next valid stage after ${getStageDefinition(input.currentStatus).label} is ${getStageDefinition(expectedNext).label}.`,
      };
    }
  }

  return {
    ok: true,
    httpStatus: 200,
    nextStatus: expectedNext,
  };
}

export function canActorViewDelivery(params: {
  actorUserId: string;
  supplierUserId: string;
  manufacturerUserId: string;
}): boolean {
  const actor = String(params.actorUserId ?? '').trim();
  if (!actor) return false;
  return actor === String(params.supplierUserId ?? '').trim() ||
    actor === String(params.manufacturerUserId ?? '').trim();
}

export function filterDeliveriesForActor<
  T extends Pick<DeliveryShipmentRecord, 'supplierUserId' | 'manufacturerUserId'>
>(shipments: readonly T[], role: 'supplier' | 'manufacturer', actorUserId: string): T[] {
  const actor = String(actorUserId ?? '').trim();
  if (!actor) return [];
  if (role === 'supplier') {
    return shipments.filter((s) => String(s.supplierUserId) === actor);
  }
  return shipments.filter((s) => String(s.manufacturerUserId) === actor);
}

export interface DeliveryNotificationPayload {
  recipientUserId: string;
  recipientRole: 'manufacturer';
  eventType: string;
  title: string;
  body: string;
  icon: string;
  targetRoute: string;
  referenceId: string;
}

export function buildDeliveryStageNotification(
  shipment: Pick<
    DeliveryShipmentRecord,
    'id' | 'purchaseOrderId' | 'manufacturerUserId' | 'supplierBusinessName' | 'productName' | 'orderedQuantity' | 'unit' | 'vehicleDetails'
  >,
  stage: DeliveryStage
): DeliveryNotificationPayload {
  const def = getStageDefinition(stage);
  const vehicleNote =
    stage === 'IN_TRANSIT' && shipment.vehicleDetails
      ? ` Vehicle: ${shipment.vehicleDetails}.`
      : '';
  return {
    recipientUserId: shipment.manufacturerUserId,
    recipientRole: 'manufacturer',
    eventType: `DELIVERY_${stage}`,
    title: `${def.notificationTitle} – ${shipment.productName}`,
    body: `${def.notificationMessage} (${shipment.id} · ${shipment.orderedQuantity} ${shipment.unit} · PO ${shipment.purchaseOrderId}).${vehicleNote}`,
    icon: def.icon,
    targetRoute: `/manufacturer/newDeliveryDetails?shipmentId=${encodeURIComponent(shipment.id)}`,
    referenceId: shipment.id,
  };
}

export function formatDeliveryTimestamp(iso?: string | null): string {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function buildShipmentIdFromPo(poId: string, itemSuffix?: string | null): string {
  const year = new Date().getUTCFullYear();
  const cleanedPo = String(poId ?? '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
  const tail = cleanedPo.slice(-4) || '0001';
  if (itemSuffix) {
    const cleanedItem = String(itemSuffix)
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(-3)
      .toUpperCase();
    return `SHIP-${year}-${tail}-${cleanedItem}`;
  }
  return `SHIP-${year}-${tail}`;
}
