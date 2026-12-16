/**
 * PicklePro (MA INTI PACHALLU) — PII-Safe Operational Monitoring & Incident Logger
 *
 * Pure TypeScript observability helper for capturing structured operational events
 * across all 5 roles without exposing PII, secrets, or adding telemetry chrome to UI.
 */

export type MonitoredRole =
  | 'customer'
  | 'supplier'
  | 'manufacturer'
  | 'super_admin'
  | 'verification_admin'
  | 'shop_owner'
  | 'anonymous';

export type IncidentSeverity = 'Critical' | 'High' | 'Medium' | 'Low';

export type MonitoringCategory =
  | 'app_crash'
  | 'auth_failure'
  | 'edge_function_error'
  | 'database_error'
  | 'slow_screen'
  | 'storage_error'
  | 'realtime_disconnect'
  | 'payment_anomaly'
  | 'navigation_error'
  | 'security_anomaly';

export interface OperationalEventInput {
  role: MonitoredRole;
  feature: string;
  category: MonitoringCategory;
  message: string;
  severity?: IncidentSeverity;
  httpStatus?: number;
  durationMs?: number;
  edgeFunction?: string;
  metadata?: Record<string, unknown>;
}

export interface OperationalEventRecord {
  id: string;
  timestamp: string;
  role: MonitoredRole;
  feature: string;
  category: MonitoringCategory;
  severity: IncidentSeverity;
  message: string;
  httpStatus?: number;
  durationMs?: number;
  edgeFunction?: string;
  safeMetadata?: Record<string, string | number | boolean>;
  autoRetryAllowed: boolean;
}

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|authorization|apikey|api_key|jwt|cookie|aadhaar|pan|ifsc|account_number|bank|phone|mobile|email|address|signature|razorpay_key_secret|service_role)/i;

const REDACT_PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
  { regex: /Bearer\s+[A-Za-z0-9._-]+/gi, replacement: 'Bearer [REDACTED]' },
  { regex: /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, replacement: '[REDACTED_JWT]' },
  { regex: /rzp_(live|test)_[A-Za-z0-9]+/gi, replacement: '[REDACTED_RAZORPAY_KEY]' },
  { regex: /AIza[0-9A-Za-z_-]{20,}/g, replacement: '[REDACTED_API_KEY]' },
  { regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, replacement: '[REDACTED_EMAIL]' },
  { regex: /(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, replacement: '[REDACTED_PHONE]' },
  { regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, replacement: '[REDACTED_ID]' },
];

export function redactSensitiveText(input: string): string {
  let clean = String(input ?? '');
  for (const { regex, replacement } of REDACT_PATTERNS) {
    clean = clean.replace(regex, replacement);
  }
  return clean.slice(0, 500);
}

export function sanitizeOperationalMetadata(
  metadata?: Record<string, unknown>
): Record<string, string | number | boolean> | undefined {
  if (!metadata) return undefined;
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, rawVal] of Object.entries(metadata)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      safe[key] = '[REDACTED]';
      continue;
    }
    if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      safe[key] = rawVal;
    } else if (typeof rawVal === 'boolean') {
      safe[key] = rawVal;
    } else if (typeof rawVal === 'string') {
      safe[key] = redactSensitiveText(rawVal);
    }
  }
  return Object.keys(safe).length > 0 ? safe : undefined;
}

export function classifyIncidentSeverity(input: OperationalEventInput): IncidentSeverity {
  if (input.severity) return input.severity;

  if (
    input.category === 'security_anomaly' ||
    input.category === 'payment_anomaly' ||
    input.category === 'app_crash'
  ) {
    return 'Critical';
  }

  if (
    input.category === 'auth_failure' ||
    input.category === 'database_error' ||
    (input.category === 'edge_function_error' && (input.httpStatus ?? 500) >= 500)
  ) {
    return 'High';
  }

  if (
    input.category === 'storage_error' ||
    input.category === 'realtime_disconnect' ||
    input.category === 'edge_function_error'
  ) {
    return 'Medium';
  }

  return 'Low';
}

/**
 * Payment operations must NEVER be automatically retried in a way that could cause duplicate charges.
 */
export function isSafeToAutoRetry(category: MonitoringCategory, edgeFunction?: string): boolean {
  if (category === 'payment_anomaly') return false;
  if (
    edgeFunction &&
    /payment|razorpay|verify-payment|create-payment-order|create-b2b-payment-request/i.test(
      edgeFunction
    )
  ) {
    return false;
  }
  return category === 'realtime_disconnect' || category === 'slow_screen';
}

const MAX_BUFFER_SIZE = 200;
const eventRingBuffer: OperationalEventRecord[] = [];
let eventSequence = 0;

export function recordOperationalEvent(input: OperationalEventInput): OperationalEventRecord {
  eventSequence += 1;
  const severity = classifyIncidentSeverity(input);
  const record: OperationalEventRecord = {
    id: `ops_${Date.now()}_${eventSequence}`,
    timestamp: new Date().toISOString(),
    role: input.role,
    feature: redactSensitiveText(input.feature),
    category: input.category,
    severity,
    message: redactSensitiveText(input.message),
    httpStatus: input.httpStatus,
    durationMs: typeof input.durationMs === 'number' ? Math.max(0, Math.round(input.durationMs)) : undefined,
    edgeFunction: input.edgeFunction ? redactSensitiveText(input.edgeFunction) : undefined,
    safeMetadata: sanitizeOperationalMetadata(input.metadata),
    autoRetryAllowed: isSafeToAutoRetry(input.category, input.edgeFunction),
  };

  eventRingBuffer.push(record);
  if (eventRingBuffer.length > MAX_BUFFER_SIZE) {
    eventRingBuffer.shift();
  }
  return record;
}

export function getOperationalEventSnapshot(): readonly OperationalEventRecord[] {
  return [...eventRingBuffer];
}

export function clearOperationalEventBuffer(): void {
  eventRingBuffer.length = 0;
}

export function summarizeEventsByRoleAndSeverity(
  events: readonly OperationalEventRecord[] = eventRingBuffer
): {
  total: number;
  byRole: Record<string, number>;
  bySeverity: Record<IncidentSeverity, number>;
} {
  const byRole: Record<string, number> = {};
  const bySeverity: Record<IncidentSeverity, number> = {
    Critical: 0,
    High: 0,
    Medium: 0,
    Low: 0,
  };
  for (const evt of events) {
    byRole[evt.role] = (byRole[evt.role] ?? 0) + 1;
    bySeverity[evt.severity] += 1;
  }
  return { total: events.length, byRole, bySeverity };
}
