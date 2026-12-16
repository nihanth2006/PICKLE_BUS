import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type * as OutOfStockRules from './services/newOutOfStockRules';
import type * as ProcurementChainRules from './services/newProcurementChainRules';
import type * as ManufacturerAnalyticsEngine from './services/newManufacturerAnalyticsEngine';
import type * as CustomerOrderRules from './services/newCustomerOrderRules';
import type * as OrderInvoicePdf from './services/newOrderInvoicePdf';
import type * as DeliveryTrackingRules from './services/newDeliveryTrackingRules';
import type * as BusinessChatRules from './services/newBusinessChatRules';
import type * as NotebookPdfRules from './services/newNotebookPdfRules';
import type * as SupplierPaymentRules from './services/newSupplierPaymentRules';
import type * as FifoBatchRules from './services/newFifoBatchAllocationRules';

const require = createRequire(import.meta.url);
const {
  isCustomerOrdersCheckConstraintError,
  isPermissionDeniedError,
} = require('./services/newRazorpayHelpers.ts') as {
  isCustomerOrdersCheckConstraintError: (message: string | undefined | null) => boolean;
  isPermissionDeniedError: (message: string | undefined | null, code?: string | null) => boolean;
};
const {
  normalizeSupplierPaymentStatus,
} = require('./services/newSupplierPaymentRules.ts') as typeof SupplierPaymentRules;
const {
  FifoAllocationMutex,
  calculatePreservationDuration,
  compareBatchesFifo,
  computeExpectedReleaseDate,
  computeFifoQueueRanks,
  computePreservationDashboardSummary,
  formatPreservationBatchCode,
  mapFifoStatusToLegacyMaturationStatus,
  normalizeFifoStatus,
  normalizeIsoDate,
  planFifoBatchAllocation,
  roundKg,
} = require('./services/newFifoBatchAllocationRules.ts') as typeof FifoBatchRules;
const {
  canManufacturerMarkAvailable,
  evaluateProductAvailability,
  planBackInStockNotifications,
  validateCartAvailability,
} = require('./services/newOutOfStockRules.ts') as typeof OutOfStockRules;
const {
  buildReceiptIdempotencyKey,
  calculateMaterialReceiptUpdate,
  resolveReceivingActionMode,
  validatePrivateRequestRouting,
} = require('./services/newProcurementChainRules.ts') as typeof ProcurementChainRules;
const {
  computeManufacturerAnalytics,
  resolveDateRange,
} = require('./services/newManufacturerAnalyticsEngine.ts') as typeof ManufacturerAnalyticsEngine;
const {
  buildAuthoritativeInvoiceSnapshot,
  buildOrderTrackingTimeline,
  calculateAuthoritativeOrderTotals,
  filterManufacturerCustomerOrders,
  formatWeightFromGrams,
  generateInvoiceNumber,
  generateOrderNumber,
  getOrderStatusLabel,
  groupCheckoutItemsByManufacturer,
  normalizeOrderStatus,
  parseSizeWeightGrams,
  validateOrderStatusTransition,
} = require('./services/newCustomerOrderRules.ts') as typeof CustomerOrderRules;
const {
  generateOrderInvoicePdfBytes,
} = require('./services/newOrderInvoicePdf.ts') as typeof OrderInvoicePdf;
const {
  buildDeliveryStageNotification,
  buildShipmentIdFromPo,
  canActorViewDelivery,
  getNextDeliveryStage,
  getStageDefinition,
  mapDeliveryStageToPurchaseOrderStatus,
  mapPurchaseOrderStatusToInitialDeliveryStage,
  normalizeDeliveryStage,
  validateDeliveryTransition,
} = require('./services/newDeliveryTrackingRules.ts') as typeof DeliveryTrackingRules;
const {
  BUSINESS_CHAT_BUCKET,
  DEFAULT_CHAT_PAGE_SIZE,
  MAX_CHAT_PAGE_SIZE,
  buildChatAttachmentStoragePath,
  buildConversationPreview,
  canParticipantAccessConversation,
  normalizeQuotationStatus,
  resolveParticipantRole,
  sanitizeStorageFileName,
  validateChatAttachmentUpload,
  validateQuotationTransition,
} = require('./services/newBusinessChatRules.ts') as typeof BusinessChatRules;
const ROOT_DIR = process.cwd();

function loadLocalEnvFiles(): void {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(ROOT_DIR, filename);
    if (!fs.existsSync(filePath)) continue;
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = line.slice(0, eqIdx).trim();
        let value = line.slice(eqIdx + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (!(key in process.env) || !process.env[key]) {
          process.env[key] = value;
        }
      }
    } catch {
      // Ignore unreadable optional local env files
    }
  }
}

loadLocalEnvFiles();

const PORT = Number(process.env.PORT || 3000);
const EXPO_PORT = Number(process.env.EXPO_DEV_PORT || 3001);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  ''
).trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_ANON_KEY = (
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''
).trim();

function getSupabaseAdminClient(): SupabaseClient | null {
  if (!SUPABASE_URL.startsWith('http') || SUPABASE_SERVICE_ROLE_KEY.length < 20) {
    return null;
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function getSupabaseUserClient(token: string): SupabaseClient | null {
  const apiKey = SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL.startsWith('http') || apiKey.length < 20 || !token) {
    return null;
  }
  return createClient(SUPABASE_URL, apiKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
}

function getSupabaseAnonClient(): SupabaseClient | null {
  if (!SUPABASE_URL.startsWith('http') || SUPABASE_ANON_KEY.length < 20) {
    return null;
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function getGeminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.API_KEY ||
    ''
  ).trim();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function toProxySafeApiStatus(status: number): number {
  if (status === 403) return 401;
  if (status === 502 || status === 503 || status === 504) return 500;
  if (status >= 400 && status < 600) return status;
  return 500;
}

function parseGeminiJsonOutput(rawText: string): Record<string, any> | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(withoutFences);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    const firstBrace = withoutFences.indexOf('{');
    const lastBrace = withoutFences.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(withoutFences.slice(firstBrace, lastBrace + 1));
        return sliced && typeof sliced === 'object' ? sliced : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const ALLOWED_OCR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VERIFICATION_ROLE_IDS = ['manufacturer_verification_admin', 'verification_admin'] as const;

interface AuthenticatedRequest extends Request {
  callerUser?: User;
  callerToken?: string;
  userClient?: SupabaseClient | null;
  supabaseAdmin?: SupabaseClient;
}

function getSafeInviteRedirectUrl(req: Request): string | undefined {
  const configured = (process.env.APP_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (configured.startsWith('https://') || configured.startsWith('http://localhost')) {
    return `${configured}/auth/login?invited=1`;
  }

  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!originHeader) return undefined;
  try {
    const parsed = new URL(originHeader);
    const isLocal =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    const isAllowedHttps =
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.run.app') ||
        parsed.hostname.endsWith('.web.app') ||
        parsed.hostname === req.hostname);
    if (isLocal || isAllowedHttps) {
      return `${parsed.origin}/auth/login?invited=1`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

async function isCallerSuperAdmin(
  supabaseAdmin: SupabaseClient,
  userId: string
): Promise<boolean> {
  const [adminTableRes, roleTableRes, profileRes] = await Promise.all([
    supabaseAdmin.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle(),
    supabaseAdmin
      .from('platform_user_roles')
      .select('role_id')
      .eq('user_id', userId)
      .eq('role_id', 'super_admin')
      .maybeSingle(),
    supabaseAdmin.from('customer_profiles').select('role').eq('id', userId).maybeSingle(),
  ]);

  if (!adminTableRes.error && adminTableRes.data?.user_id) return true;
  if (!roleTableRes.error && roleTableRes.data?.role_id === 'super_admin') return true;
  if (!profileRes.error && profileRes.data?.role === 'admin') return true;
  return false;
}

async function requireSuperAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    res.status(503).json({
      error:
        'Server invitation service is not configured yet. Add SUPABASE_SERVICE_ROLE_KEY to your server environment secrets.',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    res.status(401).json({ error: 'Authenticated Super Admin session token required.' });
    return;
  }

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData.user) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  const superAdmin = await isCallerSuperAdmin(supabaseAdmin, userData.user.id);
  if (!superAdmin) {
    res.status(403).json({
      error: 'Only a Super Admin can manage Verification Administrators.',
    });
    return;
  }

  req.callerUser = userData.user;
  req.supabaseAdmin = supabaseAdmin;
  next();
}

async function findAuthUserByEmail(
  supabaseAdmin: SupabaseClient,
  email: string
): Promise<User | null> {
  const normalized = email.trim().toLowerCase();
  let page = 1;
  const perPage = 200;

  while (page <= 10) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users) return null;
    const found = data.users.find((u) => (u.email || '').toLowerCase() === normalized);
    if (found) return found;
    if (data.users.length < perPage) break;
    page += 1;
  }
  return null;
}

async function listAllAuthUsersMap(
  supabaseAdmin: SupabaseClient
): Promise<Map<string, User>> {
  const map = new Map<string, User>();
  let page = 1;
  const perPage = 200;
  while (page <= 10) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users) break;
    for (const u of data.users) {
      map.set(u.id, u);
    }
    if (data.users.length < perPage) break;
    page += 1;
  }
  return map;
}

const app = express();
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.post(
  '/api/manufacturer/tools/notebook-ocr',
  express.json({ limit: '15mb' }),
  async (req: Request, res: Response) => {
    try {
      const supabaseAdmin = getSupabaseAdminClient();
      const authHeader = req.headers.authorization || '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      const userClient = token ? getSupabaseUserClient(token) : null;
      const authClient = userClient || supabaseAdmin;

      if (authClient && token) {
        const { data: userData, error: userErr } = await authClient.auth.getUser(token);
        if (userErr || !userData.user) {
          res.status(401).json({
            ok: false,
            error: 'Invalid or expired authentication session. Please sign in again.',
          });
          return;
        }

        const uid = userData.user.id;
        const allowedRoles = new Set([
          'manufacturer',
          'admin',
          'super_admin',
          'verification_admin',
          'manufacturer_verification_admin',
        ]);

        const [ctxRes, userProfRes, userRolesRes, userMfgRes, userAdminRes, adminProfRes, adminRolesRes, adminMfgRes] =
          await Promise.all([
            userClient
              ? userClient.rpc('get_my_auth_context')
              : Promise.resolve({ data: null, error: null }),
            userClient
              ? userClient.from('customer_profiles').select('role').eq('id', uid).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
            userClient
              ? userClient.from('platform_user_roles').select('role_id').eq('user_id', uid)
              : Promise.resolve({ data: null, error: null }),
            userClient
              ? userClient.from('manufacturer_profiles').select('id, status').eq('id', uid).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
            userClient
              ? userClient.from('admin_users').select('user_id').eq('user_id', uid).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
            supabaseAdmin
              ? supabaseAdmin.from('customer_profiles').select('role').eq('id', uid).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
            supabaseAdmin
              ? supabaseAdmin.from('platform_user_roles').select('role_id').eq('user_id', uid)
              : Promise.resolve({ data: null, error: null }),
            supabaseAdmin
              ? supabaseAdmin.from('manufacturer_profiles').select('id, status').eq('id', uid).maybeSingle()
              : Promise.resolve({ data: null, error: null }),
          ]);

        const ctx = (ctxRes?.data && typeof ctxRes.data === 'object' ? ctxRes.data : null) as Record<
          string,
          any
        > | null;

        const collectedRoles = new Set<string>();
        if (Array.isArray(ctx?.roles)) {
          for (const r of ctx.roles) collectedRoles.add(String(r));
        }
        for (const r of userRolesRes?.data ?? []) {
          if (r?.role_id) collectedRoles.add(String(r.role_id));
        }
        for (const r of adminRolesRes?.data ?? []) {
          if (r?.role_id) collectedRoles.add(String(r.role_id));
        }
        if (userProfRes?.data?.role) collectedRoles.add(String(userProfRes.data.role));
        if (adminProfRes?.data?.role) collectedRoles.add(String(adminProfRes.data.role));

        const hasAllowedRole =
          Boolean(ctx?.is_super_admin) ||
          Boolean(ctx?.is_verification_admin) ||
          Boolean(ctx?.manufacturer_status) ||
          Boolean(userMfgRes?.data?.id) ||
          Boolean(adminMfgRes?.data?.id) ||
          Boolean(userAdminRes?.data?.user_id) ||
          Array.from(collectedRoles).some((r) => allowedRoles.has(r));

        const resolvedAnyRoleRecord =
          Boolean(ctx) ||
          Boolean(userProfRes?.data) ||
          Boolean(adminProfRes?.data) ||
          (Array.isArray(userRolesRes?.data) && userRolesRes.data.length > 0) ||
          (Array.isArray(adminRolesRes?.data) && adminRolesRes.data.length > 0);

        if (resolvedAnyRoleRecord && !hasAllowedRole) {
          res.status(401).json({
            ok: false,
            error: 'Manufacturer or Admin permissions required to run Notebook OCR.',
          });
          return;
        }
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(500).json({
          ok: false,
          code: 'GEMINI_KEY_MISSING',
          error:
            'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets and restart the server.',
        });
        return;
      }

      const rawBase64 = typeof req.body?.base64Data === 'string' ? req.body.base64Data.trim() : '';
      const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
      const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'notebook-page';

      if (!rawBase64) {
        res.status(400).json({ error: 'Uploaded notebook image or PDF payload is empty.' });
        return;
      }

      const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      if (!ALLOWED_OCR_MIME_TYPES.has(normalizedMime)) {
        res.status(400).json({
          error: `Unsupported file type (${rawMime || 'unknown'}). Upload PNG, JPG, WEBP, HEIC, or PDF.`,
        });
        return;
      }

      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '');
      if (cleanBase64.length > 14 * 1024 * 1024) {
        res.status(413).json({ error: 'File exceeds 10 MB upload limit.' });
        return;
      }

      const ocrPrompt =
        'Carefully examine every page and table in this handwritten pickle sales register or notebook image/PDF. ' +
        'Auto-detect all ledger columns (such as S.No, Date, Month, Pickle Name, Qty, Unit, Price/Rate, Amount, Customer/Account, Remarks, or any additional columns). ' +
        'Extract every line item row across left and right pages in order. Normalize numeric quantities, unit prices, and amounts accurately (remove currency symbols and commas in numeric fields). ' +
        'If there are extra columns not covered by the standard fields, include them in extraFields. ' +
        'Also extract any handwritten summary footer totals (such as Total Qty and Total Sales). Mark unclear rows as Medium or Low confidence.';

      let response: any = null;
      let lastGeminiErr: any = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: normalizedMime,
                    data: cleanBase64,
                  },
                },
                { text: ocrPrompt },
              ],
            },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction:
                'You are an accurate accounting OCR specialist digitizing handwritten Indian pickle manufacturing & wholesale sales notebooks into structured JSON.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  registerTitle: {
                    type: Type.STRING,
                    description: 'Detected sheet heading or register title, e.g. Sales Register.',
                  },
                  detectedColumns: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Ordered list of column headers detected in the notebook.',
                  },
                  reportedTotalQty: {
                    type: Type.STRING,
                    description: 'Handwritten footer total quantity text if visible, else empty string.',
                  },
                  reportedTotalSales: {
                    type: Type.STRING,
                    description: 'Handwritten footer total sales text if visible, else empty string.',
                  },
                  notes: {
                    type: Type.STRING,
                    description: 'Brief observations on legibility, two-page spread, or handwritten bottom notes.',
                  },
                  entries: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        serialNo: { type: Type.STRING, description: 'Row serial number if present.' },
                        date: { type: Type.STRING, description: 'Row date as written or YYYY-MM-DD.' },
                        month: { type: Type.STRING, description: 'Month name or abbreviation if column exists.' },
                        productName: { type: Type.STRING, description: 'Pickle variety / item name.' },
                        quantity: { type: Type.NUMBER, description: 'Numeric quantity.' },
                        unit: { type: Type.STRING, description: 'Unit such as kg, jars, L, or g.' },
                        unitPrice: { type: Type.NUMBER, description: 'Numeric unit rate / price in INR.' },
                        totalAmount: { type: Type.NUMBER, description: 'Numeric line total amount in INR.' },
                        customerName: { type: Type.STRING, description: 'Customer or account name.' },
                        remarks: { type: Type.STRING, description: 'Optional row remark or note.' },
                        confidence: {
                          type: Type.STRING,
                          description: 'Extraction confidence: High, Medium, or Low.',
                        },
                        extraFields: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              label: { type: Type.STRING },
                              value: { type: Type.STRING },
                            },
                            required: ['label', 'value'],
                          },
                          description: 'Any additional detected column values for this row.',
                        },
                      },
                      required: ['productName', 'quantity', 'unit', 'unitPrice', 'totalAmount', 'customerName', 'confidence'],
                    },
                  },
                },
                required: ['detectedColumns', 'entries'],
              },
            },
          });
          lastGeminiErr = null;
          break;
        } catch (geminiErr: any) {
          lastGeminiErr = geminiErr;
          const errStatus = Number(geminiErr?.status) || 0;
          const errText = String(geminiErr?.message || '');
          const isTransient =
            errStatus === 503 ||
            errStatus === 429 ||
            errText.includes('UNAVAILABLE') ||
            errText.includes('RESOURCE_EXHAUSTED');
          if (!isTransient || attempt === 2) {
            throw geminiErr;
          }
          await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
        }
      }
      if (lastGeminiErr) throw lastGeminiErr;

      const rawText = (response?.text ?? '{}').trim();
      const parsed = parseGeminiJsonOutput(rawText);
      if (!parsed) {
        res.status(500).json({
          ok: false,
          error: 'Gemini returned an unreadable OCR payload. Please retry.',
        });
        return;
      }

      const entries = Array.isArray(parsed?.entries)
        ? parsed.entries.map((row: any, idx: number) => {
            const qty = Math.max(0, Number(row?.quantity) || 0);
            const rate = Math.max(0, Number(row?.unitPrice) || 0);
            const rawTotal = Number(row?.totalAmount);
            const total = !Number.isNaN(rawTotal) && rawTotal >= 0 ? rawTotal : Math.round(qty * rate * 100) / 100;
            const conf =
              row?.confidence === 'Low' || row?.confidence === 'Medium' ? row.confidence : 'High';
            return {
              id: `ocr-${Date.now()}-${idx + 1}`,
              serialNo: String(row?.serialNo ?? idx + 1),
              date: String(row?.date ?? ''),
              month: String(row?.month ?? ''),
              productName: String(row?.productName ?? 'Pickle Item').trim() || 'Pickle Item',
              quantity: qty,
              unit: String(row?.unit ?? 'kg').trim() || 'kg',
              unitPrice: rate,
              totalAmount: total,
              customerName: String(row?.customerName ?? 'Walk-in / Account').trim() || 'Walk-in / Account',
              remarks: String(row?.remarks ?? '').trim(),
              confidence: conf,
              extraFields: Array.isArray(row?.extraFields)
                ? row.extraFields
                    .filter((ef: any) => ef && typeof ef.label === 'string')
                    .map((ef: any) => ({
                      label: String(ef.label).trim(),
                      value: String(ef.value ?? '').trim(),
                    }))
                : [],
            };
          })
        : [];

      res.json({
        ok: true,
        fileName,
        registerTitle: String(parsed?.registerTitle ?? 'Handwritten Sales Register').trim(),
        detectedColumns: Array.isArray(parsed?.detectedColumns)
          ? parsed.detectedColumns.map((c: any) => String(c))
          : ['S.No', 'Date', 'Month', 'Pickle Name', 'Qty', 'Unit', 'Price (₹)', 'Amount (₹)', 'Customer/Account'],
        reportedTotalQty: String(parsed?.reportedTotalQty ?? '').trim(),
        reportedTotalSales: String(parsed?.reportedTotalSales ?? '').trim(),
        notes: String(parsed?.notes ?? '').trim(),
        entries,
      });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      let msg = String(err?.message || 'Gemini Vision OCR extraction failed.');
      try {
        const inner = JSON.parse(msg);
        if (typeof inner?.error?.message === 'string' && inner.error.message.trim()) {
          msg = inner.error.message.trim();
        }
      } catch {
        // Keep original message when not JSON-wrapped
      }
      if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
        res.status(400).json({
          ok: false,
          error:
            'Gemini API permission denied or invalid key. Please verify GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          ok: false,
          error: 'Gemini OCR rate limit reached. Please wait a few seconds and try again.',
        });
        return;
      }
      if (status === 503 || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
        res.status(500).json({
          ok: false,
          error: 'Gemini Vision AI is temporarily busy. Please click Run AI OCR again in a moment.',
        });
        return;
      }
      res.status(toProxySafeApiStatus(status)).json({ ok: false, error: msg });
    }
  }
);

const {
  NOTEBOOK_PDF_BUCKET,
  validateNotebookPdfBinary,
} = require('./services/newNotebookPdfRules.ts') as typeof NotebookPdfRules;

let notebookPdfBucketReady = false;
async function ensurePrivateNotebookPdfBucket(supabaseAdmin: SupabaseClient) {
  if (notebookPdfBucketReady) return;
  try {
    const { data: buckets } = await supabaseAdmin.storage.listBuckets();
    const exists = (buckets ?? []).some((b: any) => b.id === NOTEBOOK_PDF_BUCKET || b.name === NOTEBOOK_PDF_BUCKET);
    if (!exists) {
      await supabaseAdmin.storage.createBucket(NOTEBOOK_PDF_BUCKET, {
        public: false,
        fileSizeLimit: 25 * 1024 * 1024,
        allowedMimeTypes: ['application/pdf'],
      });
    }
    notebookPdfBucketReady = true;
  } catch {
    // Non-fatal if bucket already provisioned via SQL migration
  }
}

function renderPdfPageToPngBuffer(pdfBuffer: Buffer, pageNumber: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'picklepro-pdf-page-'));
    const inPdfPath = path.join(tmpDir, 'input.pdf');
    const outPngPath = path.join(tmpDir, 'page.png');
    const safePage = Math.max(1, Math.floor(pageNumber));

    const cleanup = () => {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Ignore temp cleanup failures
      }
    };

    const gsArgs = [
      '-dNOPAUSE',
      '-dBATCH',
      '-dSAFER',
    ];

    try {
      fs.writeFileSync(inPdfPath, pdfBuffer);
      const dejavuDir = '/usr/share/fonts/truetype/dejavu';
      const sans = path.join(dejavuDir, 'DejaVuSans.ttf');
      if (fs.existsSync(sans)) {
        const sansBold = fs.existsSync(path.join(dejavuDir, 'DejaVuSans-Bold.ttf'))
          ? path.join(dejavuDir, 'DejaVuSans-Bold.ttf')
          : sans;
        const serif = fs.existsSync(path.join(dejavuDir, 'DejaVuSerif.ttf'))
          ? path.join(dejavuDir, 'DejaVuSerif.ttf')
          : sans;
        const serifBold = fs.existsSync(path.join(dejavuDir, 'DejaVuSerif-Bold.ttf'))
          ? path.join(dejavuDir, 'DejaVuSerif-Bold.ttf')
          : sansBold;
        const mono = fs.existsSync(path.join(dejavuDir, 'DejaVuSansMono.ttf'))
          ? path.join(dejavuDir, 'DejaVuSansMono.ttf')
          : sans;
        const monoBold = fs.existsSync(path.join(dejavuDir, 'DejaVuSansMono-Bold.ttf'))
          ? path.join(dejavuDir, 'DejaVuSansMono-Bold.ttf')
          : mono;

        const fontMapContent = [
          `/Helvetica (${sans}) ;`,
          `/Helvetica-Bold (${sansBold}) ;`,
          `/Helvetica-Oblique (${sans}) ;`,
          `/Helvetica-BoldOblique (${sansBold}) ;`,
          `/NimbusSans-Regular (${sans}) ;`,
          `/NimbusSans-Bold (${sansBold}) ;`,
          `/Times-Roman (${serif}) ;`,
          `/Times-Bold (${serifBold}) ;`,
          `/Times-Italic (${serif}) ;`,
          `/Times-BoldItalic (${serifBold}) ;`,
          `/NimbusRoman-Regular (${serif}) ;`,
          `/NimbusRoman-Bold (${serifBold}) ;`,
          `/Courier (${mono}) ;`,
          `/Courier-Bold (${monoBold}) ;`,
          `/Courier-Oblique (${mono}) ;`,
          `/Courier-BoldOblique (${monoBold}) ;`,
          `/NimbusMonoPS-Regular (${mono}) ;`,
          `/NimbusMonoPS-Bold (${monoBold}) ;`,
          `/Symbol (${sans}) ;`,
          `/ZapfDingbats (${sans}) ;`,
        ].join('\n');
        fs.writeFileSync(path.join(tmpDir, 'Fontmap.GS'), fontMapContent, 'utf8');
        gsArgs.push(`-I${tmpDir}:${dejavuDir}`, '-sSUBSTFONT=Helvetica');
      }
    } catch (writeErr) {
      cleanup();
      reject(writeErr);
      return;
    }

    gsArgs.push(
      '-sDEVICE=png16m',
      '-r180',
      `-dFirstPage=${safePage}`,
      `-dLastPage=${safePage}`,
      `-sOutputFile=${outPngPath}`,
      inPdfPath
    );

    execFile(
      '/usr/bin/gs',
      gsArgs,
      { timeout: 20000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        try {
          const combinedLog = `${stdout || ''}\n${stderr || ''}`;
          if (
            err ||
            !fs.existsSync(outPngPath) ||
            /Error reading a content stream|Unable to substitute for font/i.test(combinedLog)
          ) {
            reject(err || new Error('PDF page image rasterization failed.'));
            return;
          }
          const pngBuf = fs.readFileSync(outPngPath);
          if (!pngBuf || pngBuf.length < 32) {
            reject(new Error('Rendered PDF page image was empty.'));
            return;
          }
          resolve(pngBuf);
        } finally {
          cleanup();
        }
      }
    );
  });
}

// Renders a single PDF page into a crisp PNG image so it feeds directly into the existing
// /api/manufacturer/tools/notebook-ocr image OCR pipeline without rebuilding the OCR engine.
app.post(
  '/api/manufacturer/tools/new-notebook-pdf/render-page',
  express.raw({ type: '*/*', limit: '26mb' }),
  async (req: Request, res: Response) => {
    try {
      const pageNumber = Math.max(1, Number(req.query?.pageNumber ?? 1) || 1);
      const rawFileName = String(req.query?.fileName ?? 'notebook.pdf').trim();
      const pdfBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? '');

      const validation = validateNotebookPdfBinary({
        bytes: new Uint8Array(pdfBuffer),
        fileName: rawFileName.toLowerCase().endsWith('.pdf') ? rawFileName : `${rawFileName}.pdf`,
        mimeType: 'application/pdf',
      });
      if (!validation.ok) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      try {
        const pngBuf = await renderPdfPageToPngBuffer(pdfBuffer, pageNumber);
        res.json({
          ok: true,
          pageNumber,
          mimeType: 'image/png',
          base64Data: `data:image/png;base64,${pngBuf.toString('base64')}`,
          byteSize: pngBuf.length,
          renderedAsImage: true,
        });
      } catch {
        // Fallback: pass single-page PDF directly into existing OCR route (supports PDF & PNG)
        res.json({
          ok: true,
          pageNumber,
          mimeType: 'application/pdf',
          base64Data: `data:application/pdf;base64,${pdfBuffer.toString('base64')}`,
          byteSize: pdfBuffer.length,
          renderedAsImage: false,
        });
      }
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        error: err?.message || 'Unable to render PDF page for OCR.',
      });
    }
  }
);

// Stores the original binary PDF in private Supabase Storage (never Base64 in PostgreSQL JSONB)
// and creates a processing session metadata record in new_notebook_pdf_sessions.
app.post(
  '/api/manufacturer/tools/new-notebook-pdf/sessions',
  express.raw({ type: '*/*', limit: '26mb' }),
  async (req: Request, res: Response) => {
    try {
      const rawFileName = String(req.query?.fileName ?? 'notebook.pdf').trim();
      const totalPages = Math.max(1, Number(req.query?.totalPages ?? 1) || 1);
      const pdfBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? '');

      const validation = validateNotebookPdfBinary({
        bytes: new Uint8Array(pdfBuffer),
        fileName: rawFileName.toLowerCase().endsWith('.pdf') ? rawFileName : `${rawFileName}.pdf`,
        mimeType: 'application/pdf',
      });
      if (!validation.ok) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      const sessionId = `nbpdf-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const supabaseAdmin = getSupabaseAdminClient();
      const authHeader = req.headers.authorization || '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();

      let callerId: string | null = null;
      if (supabaseAdmin && token) {
        const { data: userData } = await supabaseAdmin.auth.getUser(token);
        callerId = userData?.user?.id ?? null;
      }

      if (!supabaseAdmin || !callerId) {
        res.status(201).json({
          ok: true,
          sessionId,
          storagePath: null,
          storedInSupabase: false,
        });
        return;
      }

      await ensurePrivateNotebookPdfBucket(supabaseAdmin);
      const safeName = rawFileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'notebook.pdf';
      const storagePath = `${callerId}/${sessionId}/${safeName}`;

      let uploadedPath: string | null = null;
      const upRes = await supabaseAdmin.storage
        .from(NOTEBOOK_PDF_BUCKET)
        .upload(storagePath, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: false,
        });
      if (!upRes.error) {
        uploadedPath = storagePath;
      }

      const nowIso = new Date().toISOString();
      const insRes = await supabaseAdmin.from('new_notebook_pdf_sessions').insert({
        id: sessionId,
        manufacturer_user_id: callerId,
        source_file_name: safeName,
        storage_path: uploadedPath,
        file_size_bytes: pdfBuffer.length,
        total_pages: totalPages,
        completed_pages: 0,
        failed_pages: 0,
        extracted_record_count: 0,
        review_required_count: 0,
        processing_status: 'processing',
        page_results: [],
        created_at: nowIso,
        updated_at: nowIso,
      });

      res.status(201).json({
        ok: true,
        sessionId,
        storagePath: uploadedPath,
        storedInSupabase: !insRes.error,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to create PDF extraction session.' });
    }
  }
);

app.patch(
  '/api/manufacturer/tools/new-notebook-pdf/sessions/:id',
  express.json({ limit: '512kb' }),
  async (req: Request, res: Response) => {
    try {
      const sessionId = String(req.params.id ?? '').trim();
      const supabaseAdmin = getSupabaseAdminClient();
      const authHeader = req.headers.authorization || '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();

      if (!supabaseAdmin || !token || !sessionId) {
        res.json({ ok: true, persisted: false });
        return;
      }

      const { data: userData } = await supabaseAdmin.auth.getUser(token);
      const callerId = userData?.user?.id;
      if (!callerId) {
        res.status(401).json({ ok: false, error: 'Invalid authentication session.' });
        return;
      }

      const body = req.body ?? {};
      const allowedStatus = new Set([
        'queued',
        'processing',
        'completed',
        'completed_with_errors',
        'failed',
      ]);
      const status = allowedStatus.has(String(body.processingStatus))
        ? String(body.processingStatus)
        : 'processing';

      const updRes = await supabaseAdmin
        .from('new_notebook_pdf_sessions')
        .update({
          completed_pages: Math.max(0, Number(body.completedPages) || 0),
          failed_pages: Math.max(0, Number(body.failedPages) || 0),
          extracted_record_count: Math.max(0, Number(body.extractedRecordCount) || 0),
          review_required_count: Math.max(0, Number(body.reviewRequiredCount) || 0),
          processing_status: status,
          page_results: Array.isArray(body.pageResults) ? body.pageResults : [],
          linked_digitization_id: body.linkedDigitizationId ? String(body.linkedDigitizationId) : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId)
        .eq('manufacturer_user_id', callerId);

      res.json({ ok: true, persisted: !updRes.error });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update PDF extraction session.' });
    }
  }
);

// Razorpay webhook and Express Razorpay payment processing have been retired.
// Both Customer and B2B Razorpay payments operate exclusively via Supabase Edge Functions.

app.use('/api', express.json({ limit: '64kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  const supabaseAdmin = getSupabaseAdminClient();
  res.json({
    ok: true,
    inviteServiceConfigured: Boolean(supabaseAdmin),
    geminiConfigured: Boolean(getGeminiApiKey()),
    razorpayBackend: 'supabase-edge-functions',
    webhookEnabled: false,
  });
});

app.get(
  '/api/admin/verification-admins',
  requireSuperAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const [rolesRes, adminUsersRes, profilesRes, authUsersMap] = await Promise.all([
        supabaseAdmin
          .from('platform_user_roles')
          .select('user_id, role_id, assigned_by, created_at')
          .in('role_id', ['verification_admin', 'super_admin']),
        supabaseAdmin.from('admin_users').select('user_id, email, created_at'),
        supabaseAdmin.from('customer_profiles').select('id, full_name, email, role, created_at'),
        listAllAuthUsersMap(supabaseAdmin),
      ]);

      if (rolesRes.error) {
        res.status(500).json({ error: rolesRes.error.message });
        return;
      }

      const profilesById = new Map<string, any>();
      if (!profilesRes.error && Array.isArray(profilesRes.data)) {
        for (const p of profilesRes.data) {
          profilesById.set(p.id, p);
        }
      }

      const superAdminIds = new Set<string>();
      if (!adminUsersRes.error && Array.isArray(adminUsersRes.data)) {
        for (const a of adminUsersRes.data) {
          superAdminIds.add(a.user_id);
        }
      }
      if (!profilesRes.error && Array.isArray(profilesRes.data)) {
        for (const p of profilesRes.data) {
          if (p.role === 'admin') superAdminIds.add(p.id);
        }
      }

      const verificationMap = new Map<
        string,
        {
          userId: string;
          roleId: string;
          isSuperAdmin: boolean;
          assignedAt: string;
          assignedBy: string | null;
        }
      >();

      for (const r of rolesRes.data ?? []) {
        if (r.role_id === 'super_admin') {
          superAdminIds.add(r.user_id);
          continue;
        }
        const existing = verificationMap.get(r.user_id);
        if (!existing || r.role_id === 'verification_admin') {
          verificationMap.set(r.user_id, {
            userId: r.user_id,
            roleId: r.role_id,
            isSuperAdmin: superAdminIds.has(r.user_id),
            assignedAt: r.created_at,
            assignedBy: r.assigned_by ?? null,
          });
        }
      }

      for (const superId of superAdminIds) {
        if (!verificationMap.has(superId)) {
          const prof = profilesById.get(superId);
          verificationMap.set(superId, {
            userId: superId,
            roleId: 'super_admin',
            isSuperAdmin: true,
            assignedAt: prof?.created_at || new Date().toISOString(),
            assignedBy: null,
          });
        } else {
          const item = verificationMap.get(superId)!;
          item.isSuperAdmin = true;
        }
      }

      const admins = Array.from(verificationMap.values())
        .map((entry) => {
          const authUser = authUsersMap.get(entry.userId);
          const profile = profilesById.get(entry.userId);
          const meta = (authUser?.user_metadata || {}) as Record<string, any>;
          const email = profile?.email || authUser?.email || '';
          const fullName =
            profile?.full_name ||
            meta.full_name ||
            (email ? email.split('@')[0] : 'Verification Admin');

          const isConfirmed = Boolean(authUser?.email_confirmed_at || authUser?.last_sign_in_at);
          return {
            userId: entry.userId,
            fullName,
            email,
            roleId: entry.roleId,
            isSuperAdmin: entry.isSuperAdmin,
            status: entry.isSuperAdmin
              ? 'Active'
              : isConfirmed
              ? 'Active'
              : 'Invitation Pending',
            assignedAt: entry.assignedAt,
            lastSignInAt: authUser?.last_sign_in_at ?? null,
          };
        })
        .sort((a, b) => {
          if (a.isSuperAdmin !== b.isSuperAdmin) return a.isSuperAdmin ? -1 : 1;
          return new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime();
        });

      res.json({ admins });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to load administrators.' });
    }
  }
);

app.post(
  '/api/admin/verification-admins/invite',
  requireSuperAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const caller = req.callerUser!;

      const rawName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
      const rawEmail =
        typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

      if (rawName.length < 2 || rawName.length > 120) {
        res.status(400).json({ error: 'Enter the administrator name (2 to 120 characters).' });
        return;
      }
      if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }

      const existingAuthUser = await findAuthUserByEmail(supabaseAdmin, rawEmail);

      // Enforce Single Active Verification Admin constraint
      if (rawEmail === 'bnihanth27@gmail.com'.toLowerCase()) {
        const { data: existingVerAdmins } = await supabaseAdmin
          .from('platform_user_roles')
          .select('user_id')
          .eq('role_id', 'verification_admin');

        if (existingVerAdmins && existingVerAdmins.length > 0) {
          const activeId = existingVerAdmins[0].user_id;
          if (!existingAuthUser || existingAuthUser.id !== activeId) {
            res.status(400).json({
              error:
                'Another user already holds the active Manufacturer Verification Admin role. Revoke their access first before assigning it to bnihanth27@gmail.com.',
            });
            return;
          }
        }
      }

      if (existingAuthUser) {
        const { data: existingRoles } = await supabaseAdmin
          .from('platform_user_roles')
          .select('role_id')
          .eq('user_id', existingAuthUser.id);

        const alreadyHasRole = (existingRoles ?? []).some(
          (r: any) =>
            r.role_id === 'verification_admin' ||
            r.role_id === 'super_admin'
        );

        if (alreadyHasRole) {
          res.status(200).json({
            ok: true,
            mode: 'already_assigned',
            message: `${rawEmail} already has verification administrator access.`,
            admin: {
              userId: existingAuthUser.id,
              fullName:
                (existingAuthUser.user_metadata as any)?.full_name || rawName,
              email: existingAuthUser.email || rawEmail,
              roleId: 'verification_admin',
              isSuperAdmin: false,
              status: existingAuthUser.email_confirmed_at ? 'Active' : 'Invitation Pending',
              assignedAt: new Date().toISOString(),
              lastSignInAt: existingAuthUser.last_sign_in_at ?? null,
            },
          });
          return;
        }

        const { error: assignErr } = await supabaseAdmin.from('platform_user_roles').upsert(
          {
            user_id: existingAuthUser.id,
            role_id: 'verification_admin',
            assigned_by: caller.id,
          },
          { onConflict: 'user_id,role_id' }
        );

        if (assignErr) {
          res.status(500).json({ error: assignErr.message });
          return;
        }

        res.status(200).json({
          ok: true,
          mode: 'assigned_existing',
          message: `Assigned Manufacturer Verification Admin role to existing account ${rawEmail}.`,
          admin: {
            userId: existingAuthUser.id,
            fullName: (existingAuthUser.user_metadata as any)?.full_name || rawName,
            email: existingAuthUser.email || rawEmail,
            roleId: 'verification_admin',
            isSuperAdmin: false,
            status: existingAuthUser.email_confirmed_at ? 'Active' : 'Invitation Pending',
            assignedAt: new Date().toISOString(),
            lastSignInAt: existingAuthUser.last_sign_in_at ?? null,
          },
        });
        return;
      }

      const redirectTo = getSafeInviteRedirectUrl(req);
      const { data: inviteData, error: inviteErr } =
        await supabaseAdmin.auth.admin.inviteUserByEmail(rawEmail, {
          data: {
            full_name: rawName,
          },
          ...(redirectTo ? { redirectTo } : {}),
        });

      if (inviteErr || !inviteData?.user) {
        res.status(400).json({
          error: inviteErr?.message || 'Unable to send Supabase Auth invitation.',
        });
        return;
      }

      const invitedUser = inviteData.user;

      await supabaseAdmin.from('customer_profiles').upsert(
        {
          id: invitedUser.id,
          full_name: rawName,
          email: rawEmail,
          role: 'customer',
        },
        { onConflict: 'id' }
      );

      await supabaseAdmin
        .from('platform_user_roles')
        .delete()
        .eq('user_id', invitedUser.id)
        .eq('role_id', 'customer');

      const { error: assignErr } = await supabaseAdmin.from('platform_user_roles').upsert(
        {
          user_id: invitedUser.id,
          role_id: 'verification_admin',
          assigned_by: caller.id,
        },
        { onConflict: 'user_id,role_id' }
      );

      if (assignErr) {
        res.status(500).json({ error: assignErr.message });
        return;
      }

      res.status(201).json({
        ok: true,
        mode: 'invited',
        message: `Invitation sent to ${rawEmail} and Manufacturer Verification Admin role assigned.`,
        admin: {
          userId: invitedUser.id,
          fullName: rawName,
          email: rawEmail,
          roleId: 'verification_admin',
          isSuperAdmin: false,
          status: 'Invitation Pending',
          assignedAt: new Date().toISOString(),
          lastSignInAt: null,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Invitation request failed.' });
    }
  }
);

app.post(
  '/api/admin/verification-admins/revoke',
  requireSuperAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const caller = req.callerUser!;
      const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';

      if (!UUID_REGEX.test(userId)) {
        res.status(400).json({ error: 'Valid administrator userId is required.' });
        return;
      }

      if (userId === caller.id) {
        res.status(400).json({ error: 'You cannot revoke your own Super Admin session.' });
        return;
      }

      const targetIsSuperAdmin = await isCallerSuperAdmin(supabaseAdmin, userId);
      if (targetIsSuperAdmin) {
        res.status(400).json({
          error: 'Super Admin accounts cannot be revoked here.',
        });
        return;
      }

      const { error: delErr } = await supabaseAdmin
        .from('platform_user_roles')
        .delete()
        .eq('user_id', userId)
        .in('role_id', [...VERIFICATION_ROLE_IDS]);

      if (delErr) {
        res.status(500).json({ error: delErr.message });
        return;
      }

      res.json({ ok: true, revokedUserId: userId });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to revoke role.' });
    }
  }
);

async function requireManufacturerOrAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    res.status(503).json({
      error: 'Server database integration requires SUPABASE_SERVICE_ROLE_KEY.',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    res.status(401).json({ error: 'Authenticated session token required.' });
    return;
  }

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData.user) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  const userId = userData.user.id;
  const isAdmin = await isCallerSuperAdmin(supabaseAdmin, userId);
  if (!isAdmin) {
    const [profileRes, mfgRes, roleRes] = await Promise.all([
      supabaseAdmin.from('customer_profiles').select('role').eq('id', userId).maybeSingle(),
      supabaseAdmin.from('manufacturer_profiles').select('status').eq('id', userId).maybeSingle(),
      supabaseAdmin
        .from('platform_user_roles')
        .select('role_id')
        .eq('user_id', userId)
        .eq('role_id', 'manufacturer')
        .maybeSingle(),
    ]);
    const role = profileRes.data?.role;
    const mfgStatus = mfgRes.data?.status;
    const hasMfgRole = role === 'manufacturer' || Boolean(roleRes.data) || mfgStatus === 'Approved';
    if (!hasMfgRole) {
      res.status(403).json({ error: 'Approved Manufacturer account required.' });
      return;
    }
    if (mfgRes.data && mfgStatus !== 'Approved') {
      res.status(403).json({ error: `Manufacturer account status (${mfgStatus}) is not approved.` });
      return;
    }
  }

  req.callerUser = userData.user;
  req.callerToken = token;
  req.userClient = getSupabaseUserClient(token);
  req.supabaseAdmin = supabaseAdmin;
  next();
}

async function requireAuthenticatedSupabaseUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    res.status(503).json({
      error: 'Server database integration requires SUPABASE_SERVICE_ROLE_KEY.',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    res.status(401).json({ error: 'Authenticated session token required.' });
    return;
  }

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData.user) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  req.callerUser = userData.user;
  req.callerToken = token;
  req.userClient = getSupabaseUserClient(token);
  req.supabaseAdmin = supabaseAdmin;
  next();
}

app.post(
  '/api/manufacturer/batches/release',
  requireManufacturerOrAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        batchId,
        decision,
        approverName,
        approverRole,
        reason,
        manufacturingDate,
        expiryDate,
        lots,
      } = req.body ?? {};

      if (!batchId || typeof batchId !== 'string') {
        res.status(400).json({ error: 'Valid batchId is required.' });
        return;
      }
      if (approverRole !== 'QA Inspector' && approverRole !== 'Supervisor') {
        res.status(403).json({
          error: 'Forbidden: ordinary operators cannot approve or release production batches.',
        });
        return;
      }
      if (!reason || typeof reason !== 'string' || reason.trim().length < 5) {
        res.status(400).json({ error: 'A formal release reason (min 5 chars) is required.' });
        return;
      }

      const supabaseAdmin = req.supabaseAdmin!;
      if (decision === 'Approve & Release') {
        if (!manufacturingDate || !expiryDate || !Array.isArray(lots) || lots.length === 0) {
          res.status(400).json({
            error: 'Manufacturing date, Expiry date, and accepted packaging lots are required.',
          });
          return;
        }
        const { data, error } = await supabaseAdmin.rpc('release_production_batch', {
          p_batch_id: batchId,
          p_approver_name: String(approverName || req.callerUser?.email || 'QA Inspector'),
          p_approver_role: approverRole,
          p_reason: reason.trim(),
          p_manufacturing_date: manufacturingDate,
          p_expiry_date: expiryDate,
          p_lots: lots,
        });
        if (error) {
          res.status(400).json({ error: error.message });
          return;
        }
        res.json({ ok: true, result: data });
        return;
      }

      const nextStatus = decision === 'Reject Batch' ? 'REJECTED' : 'BLOCKED';
      const { error: updErr } = await supabaseAdmin
        .from('production_batches')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', batchId);
      if (updErr) {
        res.status(400).json({ error: updErr.message });
        return;
      }
      res.json({ ok: true, status: nextStatus });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Batch release failed.' });
    }
  }
);

app.post(
  '/api/manufacturer/batches/publish-shop',
  requireManufacturerOrAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { batchId, actorName, actorRole } = req.body ?? {};
      if (!batchId || typeof batchId !== 'string') {
        res.status(400).json({ error: 'Valid batchId is required.' });
        return;
      }
      if (actorRole !== 'QA Inspector' && actorRole !== 'Supervisor') {
        res.status(403).json({
          error: 'Forbidden: QA Inspector or Supervisor approval required to publish to Customer Shop.',
        });
        return;
      }
      const { data, error } = await req.supabaseAdmin!.rpc('publish_batch_to_shop', {
        p_batch_id: batchId,
        p_actor_name: String(actorName || req.callerUser?.email || 'QA Inspector'),
        p_actor_role: actorRole,
      });
      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.json({ ok: true, result: data });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Shop publication failed.' });
    }
  }
);

app.post('/api/shop/fefo-checkout', async (req: Request, res: Response) => {
  try {
    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'Shop checkout database service not configured.' });
      return;
    }
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      res.status(401).json({ error: 'Authenticated customer session required.' });
      return;
    }
    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !userData.user) {
      res.status(401).json({ error: 'Invalid or expired customer session.' });
      return;
    }
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const results: any[] = [];
    for (const item of items) {
      if (!item?.productId || !item?.sizeLabel || typeof item?.quantity !== 'number') continue;
      const { data, error } = await supabaseAdmin.rpc('consume_shop_inventory_fefo', {
        p_product_id: String(item.productId),
        p_jar_size: String(item.sizeLabel),
        p_quantity: Math.floor(item.quantity),
      });
      if (error) {
        res.status(409).json({ error: error.message });
        return;
      }
      results.push(data);
    }
    res.json({ ok: true, results });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'FEFO checkout validation failed.' });
  }
});

// Pending Razorpay checkouts and payment processing moved to Supabase Edge Functions.

async function fetchLiveProductStockMetrics(
  supabaseAdmin: SupabaseClient | null,
  token?: string
) {
  const candidates: SupabaseClient[] = [];
  if (supabaseAdmin) candidates.push(supabaseAdmin);
  if (token) {
    const userClient = getSupabaseUserClient(token);
    if (userClient) candidates.push(userClient);
  }
  const anonClient = getSupabaseAnonClient();
  if (anonClient) candidates.push(anonClient);

  let products: any[] = [];
  let workingClient: SupabaseClient | null = null;
  let lastErr: string | null = null;

  for (const client of candidates) {
    const { data, error } = await client
      .from('customer_products')
      .select('*')
      .order('name', { ascending: true });
    if (!error && Array.isArray(data)) {
      products = data;
      workingClient = client;
      lastErr = null;
      break;
    }
    lastErr = error?.message || 'Unable to load customer_products.';
    if (!isPermissionDeniedError(error?.message, error?.code)) {
      break;
    }
  }

  if (!workingClient) {
    throw new Error(lastErr || 'Unable to load customer_products.');
  }

  const todayIso = new Date().toISOString().split('T')[0];
  const lotStatsByProduct = new Map<string, { hasLots: boolean; sellableJars: number }>();

  const { data: lots, error: lotsErr } = await workingClient
    .from('finished_inventory_lots')
    .select('product_id, accepted_jars, reserved_jars, sold_jars, published_to_customer_shop, expiry_date, release_status');

  if (!lotsErr && Array.isArray(lots)) {
    for (const lot of lots) {
      const pid = String(lot.product_id || '');
      if (!pid) continue;
      const entry = lotStatsByProduct.get(pid) || { hasLots: false, sellableJars: 0 };
      entry.hasLots = true;
      const published = lot.published_to_customer_shop !== false;
      const notExpired = !lot.expiry_date || String(lot.expiry_date) >= todayIso;
      const released = !lot.release_status || String(lot.release_status).toUpperCase() === 'RELEASED';
      if (published && notExpired && released) {
        const remaining = Math.max(
          0,
          Number(lot.accepted_jars || 0) - Number(lot.reserved_jars || 0) - Number(lot.sold_jars || 0)
        );
        entry.sellableJars += remaining;
      }
      lotStatsByProduct.set(pid, entry);
    }
  }

  const subscriberCountByProduct = new Map<string, number>();
  const { data: subs, error: subsErr } = await workingClient
    .from('new_customer_stock_notifications')
    .select('product_id, user_id, status')
    .eq('status', 'SUBSCRIBED');

  if (!subsErr && Array.isArray(subs)) {
    const seen = new Map<string, Set<string>>();
    for (const row of subs) {
      const pid = String(row.product_id || '');
      const uid = String(row.user_id || '');
      if (!pid || !uid) continue;
      if (!seen.has(pid)) seen.set(pid, new Set<string>());
      seen.get(pid)!.add(uid);
    }
    for (const [pid, userSet] of seen.entries()) {
      subscriberCountByProduct.set(pid, userSet.size);
    }
  }

  return (products || []).map((row: any) => {
    const pid = String(row.id);
    const lotStat = lotStatsByProduct.get(pid) || { hasLots: false, sellableJars: 0 };
    const manualOutOfStock = Boolean(row.manual_out_of_stock);
    const rawIsAvailable = row.is_available !== false;
    const evaluation = evaluateProductAvailability({
      isAvailable: rawIsAvailable,
      manualOutOfStock,
      hasTrackedFinishedLots: lotStat.hasLots,
      saleableFinishedJars: lotStat.sellableJars,
    });
    return {
      id: pid,
      name: String(row.name || ''),
      subtitle: String(row.subtitle || ''),
      category: String(row.category || ''),
      price: Number(row.price || 0),
      weightLabel: String(row.weight_label || '250 g'),
      image: String(row.image || ''),
      isAvailable: evaluation.isAvailable,
      manualOutOfStock,
      availabilityReason: evaluation.reason,
      hasTrackedFinishedLots: lotStat.hasLots,
      saleableFinishedJars: lotStat.sellableJars,
      subscriberCount: subscriberCountByProduct.get(pid) || 0,
      availabilityUpdatedAt: row.availability_updated_at || null,
    };
  });
}

// ---------------------------------------------------------------------------
// OUT OF STOCK MANAGEMENT & NOTIFY ME ENDPOINTS
// ---------------------------------------------------------------------------

app.get('/api/stock-availability/products', async (req: Request, res: Response) => {
  try {
    const supabaseAdmin = getSupabaseAdminClient();
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim() || undefined;
    if (!supabaseAdmin && !getSupabaseAnonClient()) {
      res.status(503).json({ ok: false, error: 'Supabase database service not configured.' });
      return;
    }
    const products = await fetchLiveProductStockMetrics(supabaseAdmin, token);
    res.json({ ok: true, products });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Unable to fetch product availability.' });
  }
});

app.post(
  '/api/stock-availability/manufacturer/update',
  requireManufacturerOrAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerUser = req.callerUser!;
      const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
      const isAvailable = req.body?.isAvailable;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 240) : '';

      if (!productId || typeof isAvailable !== 'boolean') {
        res.status(400).json({
          ok: false,
          error: 'Valid productId and boolean isAvailable are required.',
        });
        return;
      }

      const { data: existingProduct, error: lookupErr } = await supabaseAdmin
        .from('customer_products')
        .select('*')
        .eq('id', productId)
        .maybeSingle();

      if (lookupErr) {
        res.status(500).json({ ok: false, error: lookupErr.message });
        return;
      }
      if (!existingProduct) {
        res.status(404).json({ ok: false, error: 'Selected pickle product does not exist.' });
        return;
      }

      const productName = String(existingProduct.name || productId);

      // Verify saleable finished stock before restoring availability
      if (isAvailable) {
        const todayIso = new Date().toISOString().split('T')[0];
        const { data: productLots, error: lotErr } = await supabaseAdmin
          .from('finished_inventory_lots')
          .select('accepted_jars, reserved_jars, sold_jars, published_to_customer_shop, expiry_date, release_status')
          .eq('product_id', productId);

        let hasTrackedFinishedLots = false;
        let saleableFinishedJars = 0;
        if (!lotErr && Array.isArray(productLots) && productLots.length > 0) {
          hasTrackedFinishedLots = true;
          for (const lot of productLots) {
            const published = lot.published_to_customer_shop !== false;
            const notExpired = !lot.expiry_date || String(lot.expiry_date) >= todayIso;
            const released = !lot.release_status || String(lot.release_status).toUpperCase() === 'RELEASED';
            if (published && notExpired && released) {
              saleableFinishedJars += Math.max(
                0,
                Number(lot.accepted_jars || 0) - Number(lot.reserved_jars || 0) - Number(lot.sold_jars || 0)
              );
            }
          }
        }

        const stockCheck = canManufacturerMarkAvailable({
          productName,
          hasTrackedFinishedLots,
          saleableFinishedJars,
        });

        if (!stockCheck.allowed) {
          res.status(409).json({
            ok: false,
            code: 'NO_SALEABLE_FINISHED_STOCK',
            error: stockCheck.error,
          });
          return;
        }
      }

      const fullPayload: Record<string, any> = {
        is_available: isAvailable,
        manual_out_of_stock: !isAvailable,
        out_of_stock_reason: isAvailable ? null : reason || 'Marked Out of Stock by Manufacturer',
        availability_updated_at: new Date().toISOString(),
        availability_updated_by: callerUser.id,
      };

      let updateRes: any = { error: { message: 'No database client available.' } };
      const writeClients = [supabaseAdmin, req.userClient].filter(Boolean) as SupabaseClient[];

      for (const client of writeClients) {
        updateRes = await client
          .from('customer_products')
          .update(fullPayload)
          .eq('id', productId)
          .select('*')
          .maybeSingle();

        // Fallback cleanly if optional audit columns haven't been added via SQL migration yet
        if (updateRes.error && /column .* does not exist|schema cache/i.test(updateRes.error.message || '')) {
          updateRes = await client
            .from('customer_products')
            .update({ is_available: isAvailable })
            .eq('id', productId)
            .select('*')
            .maybeSingle();
        }

        if (!updateRes.error) {
          break;
        }
        if (!isPermissionDeniedError(updateRes.error.message, updateRes.error.code)) {
          break;
        }
      }

      if (updateRes.error) {
        res.status(500).json({ ok: false, error: updateRes.error.message });
        return;
      }

      let notifiedCount = 0;
      if (isAvailable) {
        const { data: activeSubs, error: subErr } = await supabaseAdmin
          .from('new_customer_stock_notifications')
          .select('id, user_id, product_id, status')
          .eq('product_id', productId)
          .eq('status', 'SUBSCRIBED');

        if (!subErr && Array.isArray(activeSubs) && activeSubs.length > 0) {
          const plan = planBackInStockNotifications(
            activeSubs.map((s: any) => ({
              id: String(s.id),
              userId: String(s.user_id),
              productId: String(s.product_id),
              status: s.status === 'NOTIFIED' ? 'NOTIFIED' : 'SUBSCRIBED',
            })),
            productId,
            productName
          );

          if (plan.subscriptionIdsToMarkNotified.length > 0) {
            // Atomically mark subscriptions NOTIFIED first to prevent duplicate notifications
            const { data: markedRows, error: markErr } = await supabaseAdmin
              .from('new_customer_stock_notifications')
              .update({
                status: 'NOTIFIED',
                updated_at: new Date().toISOString(),
              })
              .in('id', plan.subscriptionIdsToMarkNotified)
              .eq('status', 'SUBSCRIBED')
              .select('id, user_id');

            const markedUserIds = new Set(
              (!markErr && Array.isArray(markedRows) ? markedRows : []).map((r: any) => String(r.user_id))
            );

            for (const notif of plan.notifications) {
              if (!markErr && markedUserIds.size > 0 && !markedUserIds.has(notif.userId)) {
                continue;
              }
              const { error: notifErr } = await supabaseAdmin.from('notifications').insert({
                id: `stock-notif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
                user_id: notif.userId,
                role: 'customer',
                icon: 'basket-outline',
                title: notif.title,
                body: notif.body,
                time_label: 'Just now',
                target_route: `/customer/product/${productId}`,
                unread: true,
              });
              if (!notifErr) {
                notifiedCount += 1;
              }
            }
          }
        }
      }

      const message = isAvailable
        ? notifiedCount > 0
          ? `${productName} is now Available. ${notifiedCount} waiting customer${notifiedCount === 1 ? '' : 's'} notified.`
          : `${productName} has been marked Available and is purchasable again.`
        : `${productName} has been marked Out of Stock. Customers will no longer be able to purchase it.`;

      res.json({
        ok: true,
        product: {
          id: productId,
          name: productName,
          isAvailable,
          manualOutOfStock: !isAvailable,
        },
        notifiedCount,
        message,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update product availability.' });
    }
  }
);

app.get(
  '/api/stock-availability/customer/subscriptions',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const userId = req.callerUser!.id;

      const { data: rows, error } = await supabaseAdmin
        .from('new_customer_stock_notifications')
        .select('id, user_id, product_id, status, created_at, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });

      if (error) {
        if (/does not exist|relation/i.test(error.message || '')) {
          res.json({ ok: true, subscriptions: [] });
          return;
        }
        res.status(500).json({ ok: false, error: error.message });
        return;
      }

      const productIds = Array.from(new Set((rows || []).map((r: any) => String(r.product_id))));
      const productsById = new Map<string, any>();
      if (productIds.length > 0) {
        const { data: prods } = await supabaseAdmin
          .from('customer_products')
          .select('id, name, price, weight_label, image, is_available')
          .in('id', productIds);
        for (const p of prods || []) {
          productsById.set(String(p.id), p);
        }
      }

      const subscriptions = (rows || []).map((r: any) => {
        const prod = productsById.get(String(r.product_id));
        return {
          id: String(r.id),
          userId: String(r.user_id),
          productId: String(r.product_id),
          status: r.status === 'NOTIFIED' ? 'NOTIFIED' : 'SUBSCRIBED',
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          productName: prod?.name || r.product_id,
          productPrice: Number(prod?.price || 0),
          productWeight: prod?.weight_label || '250 g',
          productImage: prod?.image || '',
          productIsAvailable: prod ? prod.is_available !== false : false,
        };
      });

      res.json({ ok: true, subscriptions });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load stock subscriptions.' });
    }
  }
);

app.post(
  '/api/stock-availability/customer/notify-me',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const userId = req.callerUser!.id;
      const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';

      if (!productId) {
        res.status(400).json({ ok: false, error: 'Product ID is required.' });
        return;
      }

      const { data: product, error: prodErr } = await supabaseAdmin
        .from('customer_products')
        .select('id, name, is_available')
        .eq('id', productId)
        .maybeSingle();

      if (prodErr) {
        res.status(500).json({ ok: false, error: prodErr.message });
        return;
      }
      if (!product) {
        res.status(404).json({ ok: false, error: 'Product not found.' });
        return;
      }

      const { data: existing, error: existErr } = await supabaseAdmin
        .from('new_customer_stock_notifications')
        .select('id, status')
        .eq('user_id', userId)
        .eq('product_id', productId)
        .maybeSingle();

      if (existErr && !/does not exist/i.test(existErr.message || '')) {
        res.status(500).json({ ok: false, error: existErr.message });
        return;
      }

      if (existing && existing.status === 'SUBSCRIBED') {
        res.json({
          ok: true,
          alreadySubscribed: true,
          subscription: {
            id: String(existing.id),
            userId,
            productId,
            status: 'SUBSCRIBED',
          },
          message: `We'll notify you when ${product.name} is available again.`,
        });
        return;
      }

      const subId = existing?.id
        ? String(existing.id)
        : `sub-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

      const { error: upsertErr } = await supabaseAdmin
        .from('new_customer_stock_notifications')
        .upsert(
          {
            id: subId,
            user_id: userId,
            product_id: productId,
            status: 'SUBSCRIBED',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,product_id' }
        );

      if (upsertErr) {
        res.status(500).json({ ok: false, error: upsertErr.message });
        return;
      }

      res.json({
        ok: true,
        alreadySubscribed: false,
        subscription: {
          id: subId,
          userId,
          productId,
          status: 'SUBSCRIBED',
        },
        message: `We'll notify you when ${product.name} is available again.`,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to save Notify Me subscription.' });
    }
  }
);

app.delete(
  '/api/stock-availability/customer/notify-me/:productId',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const userId = req.callerUser!.id;
      const productId = String(req.params.productId || '').trim();
      if (!productId) {
        res.status(400).json({ ok: false, error: 'Product ID is required.' });
        return;
      }
      const { error } = await supabaseAdmin
        .from('new_customer_stock_notifications')
        .delete()
        .eq('user_id', userId)
        .eq('product_id', productId);

      if (error) {
        res.status(500).json({ ok: false, error: error.message });
        return;
      }
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to remove stock alert.' });
    }
  }
);

app.post('/api/stock-availability/customer/validate-cart', async (req: Request, res: Response) => {
  try {
    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      res.status(503).json({ ok: false, error: 'Supabase database service not configured.' });
      return;
    }
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const liveProducts = await fetchLiveProductStockMetrics(supabaseAdmin);
    const result = validateCartAvailability(
      items.map((i: any) => ({
        productId: String(i.productId || ''),
        name: String(i.name || ''),
        sizeLabel: String(i.sizeLabel || ''),
        quantity: Math.max(1, Number(i.quantity || 1)),
      })),
      liveProducts.map((p: any) => ({
        id: p.id,
        name: p.name,
        isAvailable: p.isAvailable,
        manualOutOfStock: p.manualOutOfStock,
        activeBatchStockJars: p.hasTrackedFinishedLots ? p.saleableFinishedJars : undefined,
      }))
    );
    res.json({ ok: true, ...result, products: liveProducts });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Unable to validate cart availability.' });
  }
});

// Customer Razorpay order creation and payment verification have migrated to
// Supabase Edge Functions (`create-payment-order`, `verify-payment`, `check-payment-status`).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

app.get(
  '/api/procurement/registered-fpos',
  requireManufacturerOrAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const todayIso = new Date().toISOString().slice(0, 10);

      const [spRes, ingRes, lstRes, qcRes, shpRes, qtRes] = await Promise.all([
        supabaseAdmin
          .from('supplier_profiles')
          .select('*')
          .order('created_at', { ascending: true }),
        supabaseAdmin
          .from('supplier_ingredients')
          .select('*')
          .order('created_at', { ascending: false }),
        Promise.resolve({ data: [] as any[], error: null }),
        supabaseAdmin
          .from('quality_records')
          .select('*')
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('shipments')
          .select('*')
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('quotations')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);

      if (spRes.error) {
        res.status(500).json({ error: spRes.error.message });
        return;
      }

      const ingredients = Array.isArray(ingRes.data) ? ingRes.data : [];
      const listings = Array.isArray(lstRes.data) ? lstRes.data : [];
      const qcs = Array.isArray(qcRes.data) ? qcRes.data : [];
      const shipments = Array.isArray(shpRes.data) ? shpRes.data : [];
      const quotations = Array.isArray(qtRes.data) ? qtRes.data : [];

      const fpos = (spRes.data ?? []).map((sp: any) => {
        const spId = String(sp.id);
        return {
          id: spId,
          org_name: sp.org_name ?? 'Registered FPO',
          supplier_type: sp.supplier_type ?? 'Farmer Producer Organization',
          contact_person: sp.contact_person ?? '',
          email: sp.email ?? '',
          mobile: sp.mobile ?? '',
          city: sp.city ?? '',
          district: sp.district ?? '',
          state: sp.state ?? '',
          pin_code: sp.pin_code ?? '',
          serviceable_locations: Array.isArray(sp.serviceable_locations) ? sp.serviceable_locations : [],
          estimated_lead_days: Number(sp.estimated_lead_days ?? 3),
          fssai_or_reg_no: sp.fssai_or_reg_no ?? '',
          verification_status: sp.verification_status ?? 'Pending',
          aadhaar_verified: Boolean(sp.aadhaar_verified),
          docs_verified: Boolean(sp.docs_verified || sp.verification_status === 'Verified'),
          description: sp.description ?? '',
          inventory: ingredients.filter(
            (si: any) => String(si.fpo_id ?? si.owner_id ?? '') === spId
          ),
          listings: listings.filter((fl: any) => String(fl.fpo_id ?? '') === spId),
          quality_records: qcs.filter(
            (qr: any) => String(qr.fpo_id ?? qr.owner_id ?? '') === spId
          ),
          shipments: shipments.filter(
            (sh: any) => String(sh.fpo_id ?? sh.owner_id ?? '') === spId
          ),
          quotations: quotations.filter(
            (qt: any) => String(qt.fpo_id ?? qt.owner_id ?? '') === spId
          ),
        };
      });

      res.json({ ok: true, fpos });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to load registered FPOs.' });
    }
  }
);

app.post(
  '/api/procurement/dispatch',
  requireManufacturerOrAdmin,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const { requestId, recipients, allowDirectInvite } = req.body ?? {};

      if (!requestId || typeof requestId !== 'string' || !requestId.trim()) {
        res.status(400).json({ error: 'Valid requestId is required.' });
        return;
      }
      if (!Array.isArray(recipients) || recipients.length === 0) {
        res.json({ ok: true, dispatchedCount: 0 });
        return;
      }

      const { data: reqRow, error: reqErr } = await supabaseAdmin
        .from('procurement_requests')
        .select('*')
        .eq('id', requestId.trim())
        .maybeSingle();

      if (reqErr) {
        res.status(500).json({ error: reqErr.message });
        return;
      }
      if (!reqRow) {
        res.status(404).json({ error: `Procurement request (${requestId}) not found.` });
        return;
      }

      const isAdmin = await isCallerSuperAdmin(supabaseAdmin, callerId);
      if (String(reqRow.manufacturer_id) !== callerId && !isAdmin) {
        res.status(403).json({ error: 'Only the procurement request owner may dispatch to FPOs.' });
        return;
      }

      // Resolve manufacturer display name cleanly
      let manufacturerName = String(reqRow.manufacturer_name ?? '').trim();
      if (!manufacturerName || manufacturerName.toLowerCase() === 'manufacturer') {
        const [mpRes, cpRes] = await Promise.all([
          supabaseAdmin
            .from('manufacturer_profiles')
            .select('company_name')
            .eq('id', reqRow.manufacturer_id)
            .maybeSingle(),
          supabaseAdmin
            .from('customer_profiles')
            .select('full_name')
            .eq('id', reqRow.manufacturer_id)
            .maybeSingle(),
        ]);
        manufacturerName =
          String(mpRes.data?.company_name ?? '').trim() ||
          String(cpRes.data?.full_name ?? '').trim() ||
          'Manufacturer';

        if (manufacturerName && manufacturerName !== reqRow.manufacturer_name) {
          await supabaseAdmin
            .from('procurement_requests')
            .update({ manufacturer_name: manufacturerName, updated_at: new Date().toISOString() })
            .eq('id', reqRow.id);
        }
      }

      // Preload candidate supplier profiles and valid listing IDs in bulk
      const candidateFpoIds = Array.from(
        new Set(
          recipients
            .map((r: any) => String(r?.fpo_id ?? '').trim())
            .filter((id: string) => UUID_RE.test(id))
        )
      );
      if (candidateFpoIds.length === 0) {
        res.json({ ok: true, dispatchedCount: 0 });
        return;
      }

      const candidateListingIds = Array.from(
        new Set(
          recipients
            .map((r: any) => String(r?.matched_listing_id ?? '').trim())
            .filter((id: string) => id.length > 0)
        )
      );

      const [spRes, existingRecRes, listingRes] = await Promise.all([
        supabaseAdmin
          .from('supplier_profiles')
          .select('id, org_name, verification_status')
          .in('id', candidateFpoIds),
        supabaseAdmin
          .from('fpo_request_recipients')
          .select('id, fpo_id, status')
          .eq('request_id', reqRow.id)
          .in('fpo_id', candidateFpoIds),
        Promise.resolve({ data: [] as any[], error: null }),
      ]);

      const supplierById = new Map<string, any>(
        (spRes.data ?? []).map((sp: any) => [String(sp.id), sp])
      );
      const existingRecByFpoId = new Map<string, any>(
        (existingRecRes.data ?? []).map((r: any) => [String(r.fpo_id), r])
      );
      const validListingIds = new Set<string>(
        (listingRes.data ?? []).map((l: any) => String(l.id))
      );

      let dispatchedCount = 0;
      const nowIso = new Date().toISOString();

      for (const item of recipients) {
        const fpoId = String(item?.fpo_id ?? '').trim();
        if (!UUID_RE.test(fpoId)) continue;

        const sp = supplierById.get(fpoId);
        if (!sp || String(sp.verification_status ?? 'Pending') === 'Rejected') continue;

        const rawElig = String(item?.eligibility_status ?? 'eligible');
        if (rawElig === 'ineligible' && !allowDirectInvite) continue;

        const safeElig =
          rawElig === 'eligible' || rawElig === 'partially_eligible'
            ? rawElig
            : 'partially_eligible';

        const rawListingId = String(item?.matched_listing_id ?? '').trim();
        const safeListingId = rawListingId && validListingIds.has(rawListingId) ? rawListingId : null;
        const rawIngredientId = String(item?.matched_ingredient_id ?? '').trim() || null;

        const existingRec = existingRecByFpoId.get(fpoId);
        const recId = existingRec?.id ? String(existingRec.id) : `rec-${reqRow.id}-${fpoId}`;
        const fpoName =
          String(sp.org_name ?? '').trim() || String(item?.fpo_name ?? '').trim() || 'Registered FPO';

        const commonFields = {
          manufacturer_name: manufacturerName,
          fpo_name: fpoName,
          matched_listing_id: safeListingId,
          matched_ingredient_id: rawIngredientId,
          raw_material: reqRow.raw_material,
          quality_grade: reqRow.quality_grade,
          required_quantity: reqRow.required_quantity,
          unit: reqRow.unit,
          max_price_per_unit: reqRow.max_price_per_unit,
          required_delivery_date: reqRow.required_delivery_date,
          delivery_address: reqRow.delivery_address,
          delivery_city_state: reqRow.delivery_city_state ?? '',
          notes: reqRow.notes ?? '',
          match_score: Number(item?.match_score ?? 0) || 0,
          eligibility_status: safeElig,
          eligibility_summary: String(item?.eligibility_summary ?? ''),
          updated_at: nowIso,
        };

        if (existingRec) {
          const { error: updErr } = await supabaseAdmin
            .from('fpo_request_recipients')
            .update(commonFields)
            .eq('id', recId);
          if (updErr) {
            res.status(500).json({ error: updErr.message });
            return;
          }
        } else {
          const { error: insErr } = await supabaseAdmin.from('fpo_request_recipients').insert({
            id: recId,
            request_id: reqRow.id,
            manufacturer_id: reqRow.manufacturer_id,
            fpo_id: fpoId,
            status: 'NEW',
            supplier_note: '',
            ...commonFields,
          });
          if (insErr) {
            res.status(500).json({ error: insErr.message });
            return;
          }
        }

        const notifId = `pn-req-${reqRow.id}-${fpoId}`;
        const targetRoute = `/supplier/incoming-requests?recipientId=${recId}`;
        const title = `New Procurement Request: ${reqRow.raw_material}`;
        const body = `${manufacturerName} requested ${reqRow.required_quantity} ${reqRow.unit} ${reqRow.raw_material} (${reqRow.quality_grade}) · Budget ≤ ₹${reqRow.max_price_per_unit}/${reqRow.unit} · Deliver by ${reqRow.required_delivery_date}.`;

        await supabaseAdmin.from('procurement_notifications').upsert(
          {
            id: notifId,
            recipient_user_id: fpoId,
            recipient_role: 'supplier',
            event_type: 'REQUEST_SENT_TO_FPO',
            title,
            body,
            target_route: targetRoute,
            reference_id: recId,
            is_read: false,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );

        await supabaseAdmin.from('notifications').upsert(
          {
            id: notifId,
            user_id: fpoId,
            role: 'supplier',
            icon: 'git-compare-outline',
            title,
            body: `${manufacturerName} requested ${reqRow.required_quantity} ${reqRow.unit} ${reqRow.raw_material} · Budget ≤ ₹${reqRow.max_price_per_unit}/${reqRow.unit}.`,
            time_label: 'Just now',
            target_route: targetRoute,
            unread: true,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );

        dispatchedCount += 1;
      }

      res.json({ ok: true, dispatchedCount });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to dispatch procurement request.' });
    }
  }
);

app.get(
  '/api/procurement/supplier-inbox',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const [recRes, qtRes, procNotifRes, notifRes] = await Promise.all([
        supabaseAdmin
          .from('fpo_request_recipients')
          .select('*')
          .eq('fpo_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('fpo_quotes')
          .select('*')
          .or(`fpo_id.eq.${callerId},manufacturer_id.eq.${callerId}`)
          .order('updated_at', { ascending: false }),
        supabaseAdmin
          .from('procurement_notifications')
          .select('*')
          .eq('recipient_user_id', callerId)
          .order('created_at', { ascending: false })
          .limit(50),
        supabaseAdmin
          .from('notifications')
          .select('*')
          .eq('user_id', callerId)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      res.json({
        ok: true,
        recipients: recRes.error ? [] : recRes.data ?? [],
        quotes: qtRes.error ? [] : qtRes.data ?? [],
        procurementNotifications: procNotifRes.error ? [] : procNotifRes.data ?? [],
        notifications: notifRes.error ? [] : notifRes.data ?? [],
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to load supplier inbox.' });
    }
  }
);

app.post(
  '/api/procurement/mark-viewed',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const recipientId = String(req.body?.recipientId ?? '').trim();
      if (!recipientId) {
        res.status(400).json({ error: 'recipientId is required.' });
        return;
      }

      await supabaseAdmin
        .from('fpo_request_recipients')
        .update({ status: 'VIEWED', updated_at: new Date().toISOString() })
        .eq('id', recipientId)
        .eq('fpo_id', callerId)
        .eq('status', 'NEW');

      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to mark request viewed.' });
    }
  }
);

app.post(
  '/api/procurement/respond',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const { recipientId, action, quotedPrice, deliveryCharge, paymentTerms, note } = req.body ?? {};

      if (!recipientId || typeof recipientId !== 'string') {
        res.status(400).json({ error: 'Valid recipientId is required.' });
        return;
      }
      if (!['QUOTE', 'ACCEPT', 'DECLINE', 'DRAFT'].includes(action)) {
        res.status(400).json({ error: 'Valid action (QUOTE, ACCEPT, DECLINE, DRAFT) is required.' });
        return;
      }

      const parsedPrice = quotedPrice != null ? Math.round(Number(quotedPrice)) : null;
      if (['QUOTE', 'ACCEPT', 'DRAFT'].includes(action) && (!parsedPrice || parsedPrice <= 0)) {
        res.status(400).json({ error: 'Quoted price per unit must be greater than zero.' });
        return;
      }

      const { data: rec, error: recErr } = await supabaseAdmin
        .from('fpo_request_recipients')
        .select('*')
        .eq('id', recipientId.trim())
        .maybeSingle();

      if (recErr) {
        res.status(500).json({ error: recErr.message });
        return;
      }
      if (!rec) {
        res.status(404).json({ error: `Incoming request (${recipientId}) not found.` });
        return;
      }

      const isAdmin = await isCallerSuperAdmin(supabaseAdmin, callerId);
      if (String(rec.fpo_id) !== callerId && !isAdmin) {
        res.status(403).json({ error: 'Not authorized to respond to this incoming request.' });
        return;
      }

      const { data: sp } = await supabaseAdmin
        .from('supplier_profiles')
        .select('verification_status')
        .eq('id', rec.fpo_id)
        .maybeSingle();

      if (sp && String(sp.verification_status ?? 'Pending') === 'Rejected' && !isAdmin) {
        res.status(403).json({ error: 'Rejected FPO accounts cannot submit quotations.' });
        return;
      }

      const nextRecStatus =
        action === 'DECLINE'
          ? 'DECLINED'
          : action === 'ACCEPT'
          ? 'ACCEPTED'
          : action === 'DRAFT'
          ? 'VIEWED'
          : 'QUOTED';

      const nextQuoteStatus =
        action === 'DECLINE'
          ? 'DECLINED'
          : action === 'ACCEPT'
          ? 'ACCEPTED'
          : action === 'DRAFT'
          ? 'DRAFT'
          : 'QUOTED';

      const nowIso = new Date().toISOString();
      const trimmedNote = typeof note === 'string' ? note.trim() : '';

      await supabaseAdmin
        .from('fpo_request_recipients')
        .update({
          status: nextRecStatus,
          supplier_note: trimmedNote || rec.supplier_note || '',
          updated_at: nowIso,
        })
        .eq('id', rec.id);

      const quoteHash = crypto
        .createHash('sha256')
        .update(`${rec.request_id}-${rec.fpo_id}`)
        .digest('hex')
        .slice(0, 10);
      const quoteId = `FQ-${quoteHash}`;

      const safeDeliveryCharge = Math.max(0, Math.round(Number(deliveryCharge ?? 0) || 0));
      const safePaymentTerms =
        typeof paymentTerms === 'string' && paymentTerms.trim()
          ? paymentTerms.trim()
          : '50% advance · Balance within 15 days';

      const { data: savedQuote, error: qtErr } = await supabaseAdmin
        .from('fpo_quotes')
        .upsert(
          {
            id: quoteId,
            request_id: rec.request_id,
            recipient_id: rec.id,
            listing_id: rec.matched_listing_id ?? null,
            manufacturer_id: rec.manufacturer_id,
            manufacturer_name: rec.manufacturer_name,
            fpo_id: rec.fpo_id,
            fpo_name: rec.fpo_name,
            initiated_by: 'supplier',
            raw_material: rec.raw_material,
            quality_grade: rec.quality_grade,
            quantity: rec.required_quantity,
            unit: rec.unit,
            target_price_per_unit: rec.max_price_per_unit,
            quoted_price_per_unit: parsedPrice,
            delivery_charge: safeDeliveryCharge,
            delivery_by: rec.required_delivery_date,
            payment_terms: safePaymentTerms,
            notes: trimmedNote,
            status: nextQuoteStatus,
            updated_at: nowIso,
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      if (qtErr || !savedQuote) {
        res.status(500).json({ error: qtErr?.message || 'Unable to save FPO quotation.' });
        return;
      }

      if (action === 'QUOTE' || action === 'ACCEPT') {
        await supabaseAdmin
          .from('procurement_requests')
          .update({ status: 'QUOTED', updated_at: nowIso })
          .eq('id', rec.request_id)
          .eq('status', 'EVALUATED');

        const notifId = `pn-qtsub-${quoteId}-${Date.now()}`;
        const mfgRoute = `/manufacturer/quotation-comparison?requestId=${rec.request_id}`;
        const title =
          action === 'ACCEPT' ? 'FPO Accepted Request & Quoted' : 'New FPO Quotation Submitted';
        const body = `${rec.fpo_name} quoted ₹${parsedPrice ?? 0}/${rec.unit} for ${rec.required_quantity} ${rec.unit} ${rec.raw_material}.`;

        await supabaseAdmin.from('procurement_notifications').upsert(
          {
            id: notifId,
            recipient_user_id: rec.manufacturer_id,
            recipient_role: 'manufacturer',
            event_type: 'QUOTE_SUBMITTED',
            title,
            body,
            target_route: mfgRoute,
            reference_id: quoteId,
            is_read: false,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );

        await supabaseAdmin.from('notifications').upsert(
          {
            id: notifId,
            user_id: rec.manufacturer_id,
            role: 'manufacturer',
            icon: 'pricetag-outline',
            title,
            body,
            time_label: 'Just now',
            target_route: mfgRoute,
            unread: true,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );
      }

      res.json({ ok: true, quote: savedQuote });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to respond to manufacturer request.' });
    }
  }
);

app.post(
  '/api/procurement/listing-respond',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const { quoteId, action, quotedPrice, deliveryCharge, paymentTerms, note } = req.body ?? {};

      if (!quoteId || typeof quoteId !== 'string') {
        res.status(400).json({ error: 'Valid quoteId is required.' });
        return;
      }
      if (!['QUOTE', 'ACCEPT', 'DECLINE'].includes(action)) {
        res.status(400).json({ error: 'Valid action (QUOTE, ACCEPT, DECLINE) is required.' });
        return;
      }

      const { data: existing, error: exErr } = await supabaseAdmin
        .from('fpo_quotes')
        .select('*')
        .eq('id', quoteId.trim())
        .maybeSingle();

      if (exErr) {
        res.status(500).json({ error: exErr.message });
        return;
      }
      if (!existing) {
        res.status(404).json({ error: `Supply inquiry (${quoteId}) not found.` });
        return;
      }

      const isAdmin = await isCallerSuperAdmin(supabaseAdmin, callerId);
      if (String(existing.fpo_id) !== callerId && !isAdmin) {
        res.status(403).json({ error: 'Not authorized to respond to this supply inquiry.' });
        return;
      }

      const parsedPrice = quotedPrice != null ? Math.round(Number(quotedPrice)) : null;
      if (
        (action === 'QUOTE' || action === 'ACCEPT') &&
        (!parsedPrice || parsedPrice <= 0) &&
        !(Number(existing.target_price_per_unit ?? 0) > 0)
      ) {
        res.status(400).json({ error: 'Quoted price per unit must be greater than zero.' });
        return;
      }

      const nextStatus =
        action === 'DECLINE' ? 'DECLINED' : action === 'ACCEPT' ? 'ACCEPTED' : 'QUOTED';
      const nowIso = new Date().toISOString();

      const { data: updatedQuote, error: updErr } = await supabaseAdmin
        .from('fpo_quotes')
        .update({
          status: nextStatus,
          quoted_price_per_unit:
            parsedPrice && parsedPrice > 0 ? parsedPrice : existing.quoted_price_per_unit,
          delivery_charge: Math.max(0, Math.round(Number(deliveryCharge ?? 0) || 0)),
          payment_terms:
            typeof paymentTerms === 'string' && paymentTerms.trim()
              ? paymentTerms.trim()
              : existing.payment_terms,
          notes: typeof note === 'string' && note.trim() ? note.trim() : existing.notes,
          updated_at: nowIso,
        })
        .eq('id', existing.id)
        .select('*')
        .single();

      if (updErr || !updatedQuote) {
        res.status(500).json({ error: updErr?.message || 'Unable to update supply inquiry.' });
        return;
      }

      const notifId = `pn-qt-${existing.id}-${Date.now()}`;
      const title =
        nextStatus === 'DECLINED'
          ? 'Supplier Declined Supply Inquiry'
          : nextStatus === 'ACCEPTED'
          ? 'Supplier Accepted Supply Request'
          : 'FPO Submitted Counter-Quote';
      const body = `${updatedQuote.fpo_name} ${
        nextStatus === 'DECLINED'
          ? 'declined'
          : nextStatus === 'ACCEPTED'
          ? 'accepted'
          : `quoted ₹${updatedQuote.quoted_price_per_unit ?? 0}/${updatedQuote.unit} for`
      } ${updatedQuote.quantity} ${updatedQuote.unit} ${updatedQuote.raw_material}.`;

      await supabaseAdmin.from('procurement_notifications').upsert(
        {
          id: notifId,
          recipient_user_id: updatedQuote.manufacturer_id,
          recipient_role: 'manufacturer',
          event_type: 'QUOTE_SUBMITTED',
          title,
          body,
          target_route: '/manufacturer/supplier-marketplace',
          reference_id: existing.id,
          is_read: false,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

      await supabaseAdmin.from('notifications').upsert(
        {
          id: notifId,
          user_id: updatedQuote.manufacturer_id,
          role: 'manufacturer',
          icon: 'document-text-outline',
          title,
          body: `${updatedQuote.fpo_name} responded to your ${updatedQuote.raw_material} inquiry.`,
          time_label: 'Just now',
          target_route: '/manufacturer/supplier-marketplace',
          unread: true,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

      res.json({ ok: true, quote: updatedQuote });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unable to respond to supply inquiry.' });
    }
  }
);

app.post(
  '/api/business-chat/resolve-manufacturers',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const userClient = req.userClient;
      const callerId = req.callerUser!.id;
      const rawIds = Array.isArray(req.body?.manufacturerIds) ? req.body.manufacturerIds : [];
      const validIds = Array.from(
        new Set(
          rawIds
            .map((id: unknown) => String(id ?? '').trim())
            .filter((id: string) => UUID_RE.test(id))
        )
      ).slice(0, 50) as string[];

      if (validIds.length === 0) {
        res.json({ ok: true, manufacturers: {} });
        return;
      }

      const [mpAdminRes, cpAdminRes] = await Promise.all([
        supabaseAdmin
          .from('manufacturer_profiles')
          .select('id, company_name, status')
          .in('id', validIds),
        supabaseAdmin
          .from('customer_profiles')
          .select('id, full_name')
          .in('id', validIds),
      ]);

      let mpRows = mpAdminRes.error ? [] : (mpAdminRes.data ?? []);
      let cpRows = cpAdminRes.error ? [] : (cpAdminRes.data ?? []);

      if (mpAdminRes.error && userClient && validIds.includes(callerId)) {
        const ownMp = await userClient
          .from('manufacturer_profiles')
          .select('id, company_name, status')
          .eq('id', callerId)
          .maybeSingle();
        if (!ownMp.error && ownMp.data) mpRows = [ownMp.data];
      }
      if (cpAdminRes.error && userClient && validIds.includes(callerId)) {
        const ownCp = await userClient
          .from('customer_profiles')
          .select('id, full_name')
          .eq('id', callerId)
          .maybeSingle();
        if (!ownCp.error && ownCp.data) cpRows = [ownCp.data];
      }

      const cpById = new Map<string, string>();
      for (const row of cpRows) {
        if (row?.id) {
          cpById.set(String(row.id), String(row.full_name ?? '').trim());
        }
      }

      const mpById = new Map<string, { companyName: string; status: string | null }>();
      for (const row of mpRows) {
        if (row?.id) {
          mpById.set(String(row.id), {
            companyName: String(row.company_name ?? '').trim(),
            status: row.status ? String(row.status) : null,
          });
        }
      }

      const manufacturers: Record<
        string,
        { id: string; companyName: string; fullName: string; status: string | null }
      > = {};

      // Enrich from auth.users metadata when manufacturer_profiles / customer_profiles lack service_role grant
      const authMissingIds = validIds.filter((id) => !mpById.get(id)?.companyName && !cpById.get(id));
      if (authMissingIds.length > 0) {
        await Promise.all(
          authMissingIds.slice(0, 15).map(async (id) => {
            try {
              const { data: uRes } = await supabaseAdmin.auth.admin.getUserById(id);
              const meta = (uRes?.user?.user_metadata || {}) as Record<string, any>;
              const metaCompany = String(meta.company_name || meta.business_name || '').trim();
              const metaFull = String(meta.full_name || '').trim();
              if (metaCompany && !mpById.has(id)) {
                mpById.set(id, { companyName: metaCompany, status: null });
              }
              if (metaFull && !cpById.has(id)) {
                cpById.set(id, metaFull);
              }
            } catch {
              // ignore individual auth lookup errors
            }
          })
        );
      }

      for (const id of validIds) {
        const mp = mpById.get(id);
        const fullName = cpById.get(id) ?? '';
        const companyName = mp?.companyName || fullName || '';
        if (companyName || mp || fullName) {
          manufacturers[id] = {
            id,
            companyName,
            fullName,
            status: mp?.status ?? null,
          };
        }
      }

      res.json({ ok: true, manufacturers });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'Unable to resolve manufacturer business names.',
      });
    }
  }
);

let openRequestsProbeCache: {
  checkedAt: number;
  tableAvailable: boolean;
  responsesTableAvailable: boolean;
} | null = null;

function isSupabaseMissingTableErr(err: any): boolean {
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? '').toLowerCase();
  const status = Number(err?.status ?? 0);
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    status === 404 ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

app.get('/api/business-chat/open-requests', async (req: Request, res: Response) => {
  try {
    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      res.json({
        ok: true,
        tableAvailable: false,
        responsesTableAvailable: false,
        requests: [],
      });
      return;
    }

    const now = Date.now();
    if (!openRequestsProbeCache || now - openRequestsProbeCache.checkedAt > 5 * 60_000) {
      const [reqProbe, respProbe] = await Promise.all([
        supabaseAdmin.from('manufacturer_open_requests').select('id').limit(1),
        supabaseAdmin.from('manufacturer_open_request_responses').select('id').limit(1),
      ]);
      openRequestsProbeCache = {
        checkedAt: now,
        tableAvailable: !reqProbe.error || !isSupabaseMissingTableErr(reqProbe.error),
        responsesTableAvailable: !respProbe.error || !isSupabaseMissingTableErr(respProbe.error),
      };
    }

    if (!openRequestsProbeCache.tableAvailable) {
      res.json({
        ok: true,
        tableAvailable: false,
        responsesTableAvailable: openRequestsProbeCache.responsesTableAvailable,
        requests: [],
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();
    if (!token) {
      res.json({
        ok: true,
        tableAvailable: true,
        responsesTableAvailable: openRequestsProbeCache.responsesTableAvailable,
        requests: [],
      });
      return;
    }

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !userData.user) {
      res.json({
        ok: true,
        tableAvailable: true,
        responsesTableAvailable: openRequestsProbeCache.responsesTableAvailable,
        requests: [],
      });
      return;
    }

    const callerId = userData.user.id;
    const queryFilter = UUID_RE.test(callerId)
      ? `status.eq.open,manufacturer_user_id.eq.${callerId}`
      : 'status.eq.open';

    const { data, error } = await supabaseAdmin
      .from('manufacturer_open_requests')
      .select('*')
      .or(queryFilter)
      .order('created_at', { ascending: false });

    if (error) {
      if (isSupabaseMissingTableErr(error)) {
        openRequestsProbeCache = {
          checkedAt: now,
          tableAvailable: false,
          responsesTableAvailable: openRequestsProbeCache.responsesTableAvailable,
        };
      }
      res.json({
        ok: true,
        tableAvailable: false,
        responsesTableAvailable: openRequestsProbeCache.responsesTableAvailable,
        requests: [],
      });
      return;
    }

    res.json({
      ok: true,
      tableAvailable: true,
      responsesTableAvailable: openRequestsProbeCache.responsesTableAvailable,
      requests: data ?? [],
    });
  } catch {
    res.json({
      ok: true,
      tableAvailable: false,
      responsesTableAvailable: false,
      requests: [],
    });
  }
});

// ============================================================================
// SUPPLIER HUB & STRICT PRIVATE BUSINESS CHAT APIS (SUPABASE SINGLE SOURCE OF TRUTH)
// ============================================================================

const HUB_MIGRATION_FILE = 'supabase/new_supplier_hub_migration.sql';
const HUB_ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function hubMigrationPendingPayload(detail?: string) {
  return {
    ok: false,
    migrationPending: true,
    migrationFile: HUB_MIGRATION_FILE,
    error:
      detail ||
      `Supplier Hub database tables are not yet provisioned. Execute ${HUB_MIGRATION_FILE} in Supabase Dashboard -> SQL Editor.`,
  };
}

function isHubMissingColumnErr(err: any): boolean {
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? '').toLowerCase();
  return code === 'PGRST204' || code === '42703' || msg.includes('column') && msg.includes('does not exist');
}

async function resolvePartyDisplayNames(
  supabaseAdmin: SupabaseClient,
  userClient: SupabaseClient | null | undefined,
  callerId: string,
  userIds: string[]
): Promise<Map<string, { supplierName: string; manufacturerName: string; fullName: string; verificationStatus: string }>> {
  const result = new Map<string, { supplierName: string; manufacturerName: string; fullName: string; verificationStatus: string }>();
  const uniqueIds = Array.from(new Set(userIds.map((u) => String(u ?? '').trim()).filter((u) => UUID_RE.test(u))));
  if (uniqueIds.length === 0) return result;

  const [spRes, mpRes, cpRes] = await Promise.all([
    supabaseAdmin
      .from('supplier_profiles')
      .select('id, org_name, organization_name, contact_person, verification_status')
      .in('id', uniqueIds),
    supabaseAdmin
      .from('manufacturer_profiles')
      .select('id, company_name, full_name, status')
      .in('id', uniqueIds),
    supabaseAdmin
      .from('customer_profiles')
      .select('id, full_name')
      .in('id', uniqueIds),
  ]);

  for (const sp of spRes.data ?? []) {
    const id = String(sp.id);
    const cur = result.get(id) ?? { supplierName: '', manufacturerName: '', fullName: '', verificationStatus: 'Pending' };
    cur.supplierName = String(sp.org_name || sp.organization_name || '').trim();
    cur.fullName = cur.fullName || String(sp.contact_person || '').trim();
    cur.verificationStatus = String(sp.verification_status || 'Pending');
    result.set(id, cur);
  }

  let mpRows = mpRes.error ? [] : (mpRes.data ?? []);
  if (mpRes.error && userClient && uniqueIds.includes(callerId)) {
    const own = await userClient
      .from('manufacturer_profiles')
      .select('id, company_name, full_name, status')
      .eq('id', callerId)
      .maybeSingle();
    if (!own.error && own.data) mpRows = [own.data];
  }
  for (const mp of mpRows) {
    const id = String(mp.id);
    const cur = result.get(id) ?? { supplierName: '', manufacturerName: '', fullName: '', verificationStatus: 'Pending' };
    cur.manufacturerName = String(mp.company_name || mp.full_name || '').trim();
    result.set(id, cur);
  }

  let cpRows = cpRes.error ? [] : (cpRes.data ?? []);
  if (cpRes.error && userClient && uniqueIds.includes(callerId)) {
    const own = await userClient.from('customer_profiles').select('id, full_name').eq('id', callerId).maybeSingle();
    if (!own.error && own.data) cpRows = [own.data];
  }
  for (const cp of cpRows) {
    const id = String(cp.id);
    const cur = result.get(id) ?? { supplierName: '', manufacturerName: '', fullName: '', verificationStatus: 'Pending' };
    cur.fullName = cur.fullName || String(cp.full_name || '').trim();
    result.set(id, cur);
  }

  const stillMissing = uniqueIds.filter((id) => {
    const e = result.get(id);
    return !e || (!e.supplierName && !e.manufacturerName && !e.fullName);
  });
  if (stillMissing.length > 0) {
    await Promise.all(
      stillMissing.slice(0, 15).map(async (id) => {
        try {
          const { data: uRes } = await supabaseAdmin.auth.admin.getUserById(id);
          const meta = (uRes?.user?.user_metadata || {}) as Record<string, any>;
          const cur = result.get(id) ?? { supplierName: '', manufacturerName: '', fullName: '', verificationStatus: 'Pending' };
          cur.manufacturerName = cur.manufacturerName || String(meta.company_name || meta.business_name || '').trim();
          cur.supplierName = cur.supplierName || String(meta.org_name || meta.organization_name || '').trim();
          cur.fullName = cur.fullName || String(meta.full_name || uRes?.user?.email?.split('@')[0] || '').trim();
          result.set(id, cur);
        } catch {
          // ignore
        }
      })
    );
  }

  return result;
}

function mapHubGodown(row: any) {
  return {
    id: String(row.id),
    supplierUserId: String(row.supplier_user_id),
    godownName: String(row.godown_name ?? ''),
    address: String(row.address ?? ''),
    city: String(row.city ?? ''),
    state: String(row.state ?? ''),
    postalCode: String(row.postal_code ?? ''),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

function mapHubIngredient(row: any, supplierProfileMap?: Map<string, any>) {
  const sp = supplierProfileMap?.get(String(row.supplier_user_id));
  const rawImages = Array.isArray(row.image_urls) ? row.image_urls : [];
  return {
    id: String(row.id),
    supplierUserId: String(row.supplier_user_id),
    godownId: String(row.godown_id ?? ''),
    supplierBusinessName:
      String(row.supplier_business_name ?? '').trim() ||
      sp?.supplierName ||
      sp?.fullName ||
      'Verified Supplier',
    supplierVerificationStatus: sp?.verificationStatus || 'Pending',
    ingredientName: String(row.ingredient_name ?? ''),
    ingredientCategory: String(row.ingredient_category ?? ''),
    totalQuantityKg: Number(row.total_quantity_kg ?? 0),
    availableQuantityKg: Number(row.available_quantity_kg ?? 0),
    reservedQuantityKg: Number(row.reserved_quantity_kg ?? 0),
    soldQuantityKg: Number(row.sold_quantity_kg ?? 0),
    qualityGrade: String(row.quality_grade ?? ''),
    customQualitySpecs: String(row.custom_quality_specs ?? ''),
    pricePerKg: row.price_per_kg != null ? Number(row.price_per_kg) : null,
    availableFromDate: String(row.available_from_date ?? ''),
    godownName: String(row.godown_name ?? ''),
    godownAddress: String(row.godown_address ?? ''),
    city: String(row.city ?? ''),
    state: String(row.state ?? ''),
    postalCode: String(row.postal_code ?? ''),
    description: String(row.description ?? ''),
    imageUrls: rawImages
      .filter((img: any) => img && typeof img.url === 'string' && img.url.trim().length > 0)
      .map((img: any) => ({
        path: String(img.path ?? ''),
        url: String(img.url),
        name: img.name ? String(img.name) : undefined,
      })),
    stockStatus: (row.stock_status || 'Available') as 'Available' | 'Reserved' | 'Sold Out',
    isActive: row.is_active !== false,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

function mapHubRequirement(row: any, mfgProfileMap?: Map<string, any>) {
  const mp = mfgProfileMap?.get(String(row.manufacturer_user_id));
  const sp = mfgProfileMap?.get(String(row.supplier_user_id));
  return {
    id: String(row.id),
    manufacturerUserId: String(row.manufacturer_user_id),
    manufacturerProfileId: row.manufacturer_profile_id ? String(row.manufacturer_profile_id) : null,
    manufacturerBusinessName:
      String(row.manufacturer_business_name ?? '').trim() ||
      mp?.manufacturerName ||
      mp?.fullName ||
      'Manufacturer Partner',
    supplierUserId: String(row.supplier_user_id),
    supplierProfileId: row.supplier_profile_id ? String(row.supplier_profile_id) : null,
    supplierBusinessName:
      sp?.supplierName ||
      String(row.supplier_business_name ?? '').trim() ||
      sp?.fullName ||
      'Supplier Partner',
    ingredientListingId: String(row.ingredient_listing_id),
    ingredientName: String(row.ingredient_name ?? ''),
    requiredQuantityKg: Number(row.required_quantity_kg ?? 0),
    acceptedQuantityKg:
      row.accepted_quantity_kg != null ? Number(row.accepted_quantity_kg) : null,
    requiredQualityGrade: String(row.required_quality_grade ?? ''),
    desiredPurchaseDate: String(row.desired_purchase_date ?? ''),
    desiredDeliveryDate: String(row.desired_delivery_date ?? ''),
    proposedDeliveryDate: row.proposed_delivery_date ? String(row.proposed_delivery_date) : null,
    manufacturerDeliveryLocation: String(row.manufacturer_delivery_location ?? ''),
    additionalRequirements: String(row.additional_requirements ?? ''),
    godownName: String(row.godown_name ?? ''),
    supplierCity: String(row.supplier_city ?? ''),
    supplierState: String(row.supplier_state ?? ''),
    status: String(row.status ?? 'pending'),
    supplierResponseNote: String(row.supplier_response_note ?? ''),
    respondedBySupplierId: row.responded_by_supplier_id ? String(row.responded_by_supplier_id) : null,
    acceptedAt: row.accepted_at ? String(row.accepted_at) : null,
    purchaseOrderId: row.purchase_order_id ? String(row.purchase_order_id) : null,
    stockReservedAt: row.stock_reserved_at ? String(row.stock_reserved_at) : null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

function validateServerGodownBody(body: any): { ok: true; data: { godownName: string; address: string; city: string; state: string; postalCode: string } } | { ok: false; error: string } {
  const godownName = String(body?.godownName ?? '').trim();
  const address = String(body?.address ?? '').trim();
  const city = String(body?.city ?? '').trim();
  const state = String(body?.state ?? '').trim();
  const postalCode = String(body?.postalCode ?? '').trim();
  if (godownName.length < 2) return { ok: false, error: 'Godown / Warehouse Name is required.' };
  if (address.length < 3) return { ok: false, error: 'Godown Location / Full Address is required.' };
  if (city.length < 2) return { ok: false, error: 'City is mandatory for physical godown stock location.' };
  if (state.length < 2) return { ok: false, error: 'State is mandatory for physical godown stock location.' };
  if (postalCode && !/^[A-Za-z0-9\s-]{4,10}$/.test(postalCode)) {
    return { ok: false, error: 'Postal Code format is invalid.' };
  }
  return { ok: true, data: { godownName, address, city, state, postalCode } };
}

function validateServerIngredientBody(body: any) {
  const ingredientName = String(body?.ingredientName ?? '').trim();
  const ingredientCategory = String(body?.ingredientCategory ?? '').trim();
  const availableQuantityKg = Number(body?.availableQuantityKg);
  const qualityGrade = String(body?.qualityGrade ?? '').trim();
  const customQualitySpecs = String(body?.customQualitySpecs ?? '').trim();
  const availableFromDate = String(body?.availableFromDate ?? '').trim();
  const description = String(body?.description ?? '').trim();
  const godownId = String(body?.godownId ?? '').trim();

  if (ingredientName.length < 2) return { ok: false as const, error: 'Ingredient Name is required.' };
  if (ingredientCategory.length < 2) return { ok: false as const, error: 'Ingredient Category is required.' };
  const isLiquid = ingredientCategory.toLowerCase() === 'oils & mediums' || ingredientCategory.toLowerCase().includes('oil');
  const unitPlural = isLiquid ? 'Liters' : 'KG';
  const unitSingular = isLiquid ? 'Liter' : 'KG';
  if (!Number.isFinite(availableQuantityKg) || availableQuantityKg < 0) {
    return { ok: false as const, error: `Available Quantity (${unitPlural}) must be 0 or greater.` };
  }
  if (qualityGrade.length < 2) return { ok: false as const, error: 'Quality Grade is required.' };
  if (qualityGrade === 'Custom Grade' && customQualitySpecs.length < 3) {
    return { ok: false as const, error: 'Custom Quality Specifications are required when Custom Grade is selected.' };
  }
  if (!HUB_ISO_DATE_RE.test(availableFromDate)) {
    return { ok: false as const, error: 'Available From Date must be in YYYY-MM-DD format.' };
  }

  let pricePerKg: number | null = null;
  if (body?.pricePerKg !== undefined && body?.pricePerKg !== null && String(body.pricePerKg).trim() !== '') {
    const p = Number(body.pricePerKg);
    if (!Number.isFinite(p) || p <= 0) {
      return { ok: false as const, error: `Price per ${unitSingular} must be greater than zero when provided.` };
    }
    pricePerKg = Math.round(p * 100) / 100;
  }

  const gCheck = validateServerGodownBody({
    godownName: body?.godownName,
    address: body?.godownAddress ?? body?.address,
    city: body?.city,
    state: body?.state,
    postalCode: body?.postalCode,
  });
  if (!gCheck.ok) return { ok: false as const, error: gCheck.error };

  const reqStatus = String(body?.stockStatus ?? 'Available').trim();
  const validStatus = ['Available', 'Reserved', 'Sold Out'].includes(reqStatus) ? reqStatus : 'Available';
  const roundedQty = Math.round(availableQuantityKg * 100) / 100;
  const finalStatus = roundedQty === 0 || validStatus === 'Sold Out' ? 'Sold Out' : validStatus;
  const finalQty = finalStatus === 'Sold Out' ? 0 : roundedQty;

  const imageUrls = Array.isArray(body?.imageUrls)
    ? body.imageUrls
        .filter((img: any) => img && typeof img.url === 'string' && img.url.trim().length > 0)
        .slice(0, 8)
        .map((img: any) => ({
          path: String(img.path ?? '').trim(),
          url: String(img.url).trim(),
          name: img.name ? String(img.name).trim() : undefined,
        }))
    : [];

  return {
    ok: true as const,
    data: {
      ingredientName,
      ingredientCategory,
      availableQuantityKg: finalQty,
      qualityGrade,
      customQualitySpecs,
      pricePerKg,
      availableFromDate,
      godownId: UUID_RE.test(godownId) ? godownId : '',
      godownName: gCheck.data.godownName,
      godownAddress: gCheck.data.address,
      city: gCheck.data.city,
      state: gCheck.data.state,
      postalCode: gCheck.data.postalCode,
      description,
      imageUrls,
      stockStatus: finalStatus as 'Available' | 'Reserved' | 'Sold Out',
    },
  };
}

// ----------------------------------------------------------------------------
// STRICTLY PRIVATE PARTICIPANT BUSINESS CHAT ROUTES (REUSES EXISTING TABLES)
// ----------------------------------------------------------------------------

function mapConvRowToClient(
  row: any,
  names: Map<string, { supplierName: string; manufacturerName: string; fullName: string; verificationStatus?: string }>
) {
  const mfgId = String(row.manufacturer_user_id ?? '');
  const supId = String(row.supplier_user_id ?? '');
  const mfgInfo = names.get(mfgId);
  const supInfo = names.get(supId);
  const rawMfgName = String(row.manufacturer_name ?? '').trim();
  const resolvedMfgName =
    mfgInfo?.manufacturerName ||
    mfgInfo?.fullName ||
    (rawMfgName && rawMfgName.toLowerCase() !== 'lakshmi pickles' ? rawMfgName : '') ||
    rawMfgName ||
    'Manufacturer Partner';
  const resolvedSupName =
    supInfo?.supplierName ||
    String(row.supplier_name ?? '').trim() ||
    supInfo?.fullName ||
    'Supplier Partner';
  const requestId = String(row.request_id ?? 'DIRECT');
  const lastPreview = String(row.last_message_preview ?? row.last_message ?? '').trim() || undefined;
  const lastMsgAt = String(row.last_message_at ?? row.updated_at ?? new Date().toISOString());

  return {
    id: String(row.id),
    manufacturerUserId: mfgId,
    manufacturerName: resolvedMfgName,
    manufacturerVerified:
      String(mfgInfo?.verificationStatus ?? '').toLowerCase() === 'approved' ||
      String(mfgInfo?.verificationStatus ?? '').toLowerCase() === 'verified',
    supplierUserId: supId,
    supplierName: resolvedSupName,
    supplierVerified:
      String(supInfo?.verificationStatus ?? '').toLowerCase() === 'verified' ||
      String(supInfo?.verificationStatus ?? '').toLowerCase() === 'approved',
    requestId,
    isDirectChat: requestId === 'DIRECT',
    ingredientName: String(row.ingredient_name ?? (requestId === 'DIRECT' ? 'Direct Business Chat' : 'Raw Material')),
    requiredQuantity: Number(row.required_quantity ?? 0),
    unit: String(row.unit ?? 'kg'),
    deliveryLocation: String(row.delivery_location ?? ''),
    ingredientListingId: row.ingredient_listing_id ? String(row.ingredient_listing_id) : null,
    requirementId: row.requirement_id ? String(row.requirement_id) : null,
    desiredPurchaseDate: row.desired_purchase_date ? String(row.desired_purchase_date) : null,
    desiredDeliveryDate: row.desired_delivery_date ? String(row.desired_delivery_date) : null,
    godownName: row.godown_name ? String(row.godown_name) : null,
    supplierCity: row.supplier_city ? String(row.supplier_city) : null,
    supplierState: row.supplier_state ? String(row.supplier_state) : null,
    conversationStatus: row.conversation_status === 'archived' ? ('archived' as const) : ('active' as const),
    lastMessageId: row.last_message_id ? String(row.last_message_id) : null,
    lastMessage: lastPreview,
    lastMessagePreview: lastPreview,
    lastMessageAt: lastMsgAt,
    updatedAt: String(row.updated_at ?? lastMsgAt),
    createdAt: row.created_at ? String(row.created_at) : String(row.updated_at ?? lastMsgAt),
  };
}

function mapChatQuotationRow(row: any): BusinessChatRules.BusinessChatQuotation {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    requirementId: row.requirement_id ? String(row.requirement_id) : null,
    manufacturerUserId: String(row.manufacturer_user_id),
    supplierUserId: String(row.supplier_user_id),
    materialName: String(row.material_name ?? ''),
    requiredQuantity: Number(row.required_quantity ?? 0),
    unit: String(row.unit ?? 'kg'),
    requiredGrade: String(row.required_grade ?? 'Premium'),
    expectedPrice: row.expected_price != null ? Number(row.expected_price) : null,
    purchaseDate: row.purchase_date ? String(row.purchase_date) : null,
    expectedDeliveryDate: row.expected_delivery_date ? String(row.expected_delivery_date) : null,
    additionalRequirements: row.additional_requirements ? String(row.additional_requirements) : null,
    specAttachmentPath: row.spec_attachment_path ? String(row.spec_attachment_path) : null,
    specAttachmentName: row.spec_attachment_name ? String(row.spec_attachment_name) : null,
    specAttachmentMimeType: row.spec_attachment_mime_type ? String(row.spec_attachment_mime_type) : null,
    specAttachmentSize: row.spec_attachment_size != null ? Number(row.spec_attachment_size) : null,
    quotedPricePerUnit: row.quoted_price_per_unit != null ? Number(row.quoted_price_per_unit) : null,
    availableQuantity: row.available_quantity != null ? Number(row.available_quantity) : null,
    quotedGrade: row.quoted_grade ? String(row.quoted_grade) : null,
    deliveryCommitment: row.delivery_commitment ? String(row.delivery_commitment) : null,
    additionalTerms: row.additional_terms ? String(row.additional_terms) : null,
    quotePdfPath: row.quote_pdf_path ? String(row.quote_pdf_path) : null,
    quotePdfName: row.quote_pdf_name ? String(row.quote_pdf_name) : null,
    quotePdfMimeType: row.quote_pdf_mime_type ? String(row.quote_pdf_mime_type) : null,
    quotePdfSize: row.quote_pdf_size != null ? Number(row.quote_pdf_size) : null,
    status: normalizeQuotationStatus(row.status),
    linkedPurchaseOrderId: row.linked_purchase_order_id ? String(row.linked_purchase_order_id) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    respondedAt: row.responded_at ? String(row.responded_at) : null,
    decidedAt: row.decided_at ? String(row.decided_at) : null,
  };
}

function mapBusinessMessageRow(
  m: any,
  quotationsById?: Map<string, BusinessChatRules.BusinessChatQuotation>
): BusinessChatRules.BusinessChatMessageRecord {
  const createdIso = String(m.created_at ?? m.timestamp ?? new Date().toISOString());
  const contentText = String(m.content ?? m.text ?? '');
  const rawMsgType = String(m.message_type ?? '');
  const metaCardType = m.metadata && typeof m.metadata === 'object' ? String(m.metadata.cardType ?? '') : '';
  const messageType = (
    metaCardType === 'payment_request'
      ? 'payment_request'
      : ['text', 'image', 'pdf', 'quotation_request', 'quotation_response', 'payment_request', 'system'].includes(
          rawMsgType
        )
      ? rawMsgType
      : 'text'
  ) as BusinessChatRules.ChatMessageType;
  const qId = m.quotation_id ? String(m.quotation_id) : null;
  const deliveryStatus = (
    ['sent', 'delivered', 'read'].includes(String(m.delivery_status ?? ''))
      ? String(m.delivery_status)
      : 'sent'
  ) as BusinessChatRules.ChatDeliveryStatus;

  return {
    id: String(m.id),
    conversationId: String(m.conversation_id),
    senderId: String(m.sender_id),
    senderRole: m.sender_role === 'supplier' ? 'supplier' : 'manufacturer',
    messageType,
    text: contentText,
    content: contentText,
    attachmentPath: m.attachment_path ? String(m.attachment_path) : null,
    attachmentName: m.attachment_name ? String(m.attachment_name) : null,
    attachmentMimeType: m.attachment_mime_type ? String(m.attachment_mime_type) : null,
    attachmentSize: m.attachment_size != null ? Number(m.attachment_size) : null,
    metadata: m.metadata && typeof m.metadata === 'object' ? m.metadata : {},
    quotationId: qId,
    quotation: qId && quotationsById ? quotationsById.get(qId) ?? null : null,
    deliveryStatus,
    createdAtIso: createdIso,
    timestamp: new Date(createdIso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    editedAt: m.edited_at ? String(m.edited_at) : null,
    deletedAt: m.deleted_at ? String(m.deleted_at) : null,
  };
}

async function ensurePrivateBusinessChatBucket(supabaseAdmin: SupabaseClient): Promise<void> {
  try {
    const { data } = await supabaseAdmin.storage.getBucket(BUSINESS_CHAT_BUCKET);
    if (data) return;
    await supabaseAdmin.storage.createBucket(BUSINESS_CHAT_BUCKET, {
      public: false,
      fileSizeLimit: 26214400, // 25 MB
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    });
  } catch {
    // Bucket may already exist or creation handled via SQL migration
  }
}

async function insertBusinessChatMessageRow(
  supabaseAdmin: SupabaseClient,
  payload: {
    id: string;
    conversationId: string;
    senderId: string;
    senderRole: 'manufacturer' | 'supplier';
    messageType: BusinessChatRules.ChatMessageType;
    content: string;
    attachmentPath?: string | null;
    attachmentName?: string | null;
    attachmentMimeType?: string | null;
    attachmentSize?: number | null;
    metadata?: Record<string, any>;
    quotationId?: string | null;
    nowIso: string;
  }
) {
  const fullInsert: Record<string, any> = {
    id: payload.id,
    conversation_id: payload.conversationId,
    sender_id: payload.senderId,
    sender_role: payload.senderRole,
    text: payload.content,
    content: payload.content,
    message_type: payload.messageType,
    attachment_path: payload.attachmentPath ?? null,
    attachment_name: payload.attachmentName ?? null,
    attachment_mime_type: payload.attachmentMimeType ?? null,
    attachment_size: payload.attachmentSize ?? null,
    metadata: payload.metadata ?? {},
    quotation_id: payload.quotationId ?? null,
    delivery_status: 'sent',
    timestamp: payload.nowIso,
    created_at: payload.nowIso,
    updated_at: payload.nowIso,
  };

  let insRes = await supabaseAdmin
    .from('new_business_messages')
    .insert(fullInsert)
    .select('*')
    .single();

  if (insRes.error && isHubMissingColumnErr(insRes.error)) {
    insRes = await supabaseAdmin
      .from('new_business_messages')
      .insert({
        id: payload.id,
        conversation_id: payload.conversationId,
        sender_id: payload.senderId,
        sender_role: payload.senderRole,
        text: payload.content,
        timestamp: payload.nowIso,
      })
      .select('*')
      .single();
  }

  if (!insRes.error && insRes.data) {
    const preview = buildConversationPreview({
      messageType: payload.messageType,
      content: payload.content,
      attachmentName: payload.attachmentName,
    });
    const updRes = await supabaseAdmin
      .from('new_business_conversations')
      .update({
        last_message_id: payload.id,
        last_message_preview: preview,
        last_message: preview,
        last_message_at: payload.nowIso,
        updated_at: payload.nowIso,
      })
      .eq('id', payload.conversationId);
    if (updRes.error && isHubMissingColumnErr(updRes.error)) {
      const fallbackUpd = await supabaseAdmin
        .from('new_business_conversations')
        .update({ updated_at: payload.nowIso, last_message: preview })
        .eq('id', payload.conversationId);
      if (fallbackUpd.error && isHubMissingColumnErr(fallbackUpd.error)) {
        await supabaseAdmin
          .from('new_business_conversations')
          .update({ updated_at: payload.nowIso })
          .eq('id', payload.conversationId);
      }
    }
  }

  return insRes;
}

app.get(
  '/api/business-chat/suppliers-directory',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const search = String(req.query?.search ?? '').trim().toLowerCase();

      const { data: profiles, error } = await supabaseAdmin
        .from('supplier_profiles')
        .select('id, org_name, contact_person, city, district, state, verification_status, supplier_type')
        .order('org_name', { ascending: true })
        .limit(100);

      if (error) {
        res.status(500).json({ ok: false, error: error.message });
        return;
      }

      const items = (profiles ?? [])
        .filter((sp: any) => String(sp.id) !== callerId)
        .map((sp: any) => ({
          supplierUserId: String(sp.id),
          businessName: String(sp.org_name || sp.contact_person || 'Registered Supplier'),
          contactPerson: String(sp.contact_person ?? ''),
          city: String(sp.city || sp.district || ''),
          state: String(sp.state || ''),
          supplierType: String(sp.supplier_type || 'Supplier'),
          verified:
            String(sp.verification_status ?? '').toLowerCase() === 'verified' ||
            String(sp.verification_status ?? '').toLowerCase() === 'approved',
        }))
        .filter((s: any) =>
          !search
            ? true
            : s.businessName.toLowerCase().includes(search) ||
              s.city.toLowerCase().includes(search) ||
              s.state.toLowerCase().includes(search)
        );

      res.json({ ok: true, suppliers: items });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load supplier directory.' });
    }
  }
);

app.get(
  '/api/business-chat/conversations',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const roleFilter = String(req.query?.role ?? '').trim().toLowerCase();
      const statusFilter = String(req.query?.status ?? 'active').trim().toLowerCase();

      const buildQuery = (orderCol: string, includeStatusFilter: boolean) => {
        let q = supabaseAdmin
          .from('new_business_conversations')
          .select('*')
          .order(orderCol, { ascending: false });
        if (roleFilter === 'manufacturer') {
          q = q.eq('manufacturer_user_id', callerId);
        } else if (roleFilter === 'supplier') {
          q = q.eq('supplier_user_id', callerId);
        } else {
          q = q.or(`manufacturer_user_id.eq.${callerId},supplier_user_id.eq.${callerId}`);
        }
        if (includeStatusFilter && (statusFilter === 'active' || statusFilter === 'archived')) {
          q = q.eq('conversation_status', statusFilter);
        }
        return q;
      };

      let convRes = await buildQuery('last_message_at', true);
      if (convRes.error && isHubMissingColumnErr(convRes.error)) {
        convRes = await buildQuery('updated_at', false);
      }

      if (convRes.error) {
        res.status(500).json({ ok: false, error: convRes.error.message });
        return;
      }

      const rows = convRes.data ?? [];
      const partyIds = rows.flatMap((r: any) => [String(r.manufacturer_user_id), String(r.supplier_user_id)]);
      const names = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, partyIds);

      // Only query fallback previews for threads lacking last_message_preview
      const missingPreviewIds = rows
        .filter((r: any) => !r.last_message_preview && !r.last_message)
        .map((r: any) => String(r.id));
      const lastMsgByConv = new Map<string, string>();
      if (missingPreviewIds.length > 0) {
        const { data: msgRows } = await supabaseAdmin
          .from('new_business_messages')
          .select('conversation_id, text, timestamp')
          .in('conversation_id', missingPreviewIds)
          .order('timestamp', { ascending: false })
          .limit(100);
        for (const m of msgRows ?? []) {
          const cid = String(m.conversation_id);
          if (!lastMsgByConv.has(cid)) {
            lastMsgByConv.set(cid, String(m.text ?? ''));
          }
        }
      }

      const conversations = rows.map((r: any) => {
        const mapped = mapConvRowToClient(r, names);
        if (!mapped.lastMessage && lastMsgByConv.has(mapped.id)) {
          mapped.lastMessage = lastMsgByConv.get(mapped.id);
          mapped.lastMessagePreview = mapped.lastMessage;
        }
        return mapped;
      });

      res.json({ ok: true, conversations });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load business conversations.' });
    }
  }
);

app.post(
  '/api/business-chat/conversations',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const body = req.body ?? {};

      const isDirectChat = Boolean(body.isDirectChat) || String(body.requestId ?? '').trim().toUpperCase() === 'DIRECT';
      const rawListingId = String(body.ingredientListingId ?? '').trim();
      const rawRequirementId = String(body.requirementId ?? '').trim();
      const rawRequestId = String(body.requestId ?? '').trim();
      let supplierUserId = String(body.supplierUserId ?? '').trim();
      let manufacturerUserId = String(body.manufacturerUserId ?? '').trim();

      let ingredientName = String(body.ingredientName ?? '').trim();
      let requiredQuantity = Number(body.requiredQuantity ?? 0);
      let unit = String(body.unit ?? 'kg').trim() || 'kg';
      let deliveryLocation = String(body.deliveryLocation ?? '').trim();
      let desiredPurchaseDate = String(body.desiredPurchaseDate ?? '').trim();
      let desiredDeliveryDate = String(body.desiredDeliveryDate ?? '').trim();
      let godownName = String(body.godownName ?? '').trim();
      let supplierCity = String(body.supplierCity ?? '').trim();
      let supplierState = String(body.supplierState ?? '').trim();

      // 1. If requirementId is supplied, verify participant membership & hydrate context authoritatively
      if (!isDirectChat && UUID_RE.test(rawRequirementId)) {
        const { data: reqRow, error: reqErr } = await supabaseAdmin
          .from('new_manufacturer_requirements')
          .select('*')
          .eq('id', rawRequirementId)
          .maybeSingle();
        if (!reqErr && reqRow) {
          if (
            String(reqRow.manufacturer_user_id) !== callerId &&
            String(reqRow.supplier_user_id) !== callerId
          ) {
            res.status(403).json({ ok: false, error: 'Forbidden: you are not a participant of this requirement.' });
            return;
          }
          manufacturerUserId = String(reqRow.manufacturer_user_id);
          supplierUserId = String(reqRow.supplier_user_id);
          ingredientName = String(reqRow.ingredient_name || ingredientName);
          requiredQuantity = Number(reqRow.required_quantity_kg || requiredQuantity);
          deliveryLocation = String(reqRow.manufacturer_delivery_location || deliveryLocation);
          desiredPurchaseDate = String(reqRow.desired_purchase_date || desiredPurchaseDate);
          desiredDeliveryDate = String(reqRow.desired_delivery_date || desiredDeliveryDate);
          godownName = String(reqRow.godown_name || godownName);
          supplierCity = String(reqRow.supplier_city || supplierCity);
          supplierState = String(reqRow.supplier_state || supplierState);
        }
      }

      // 2. If ingredientListingId is supplied, resolve authoritative supplier & physical godown location
      if (!isDirectChat && UUID_RE.test(rawListingId)) {
        const { data: lstRow, error: lstErr } = await supabaseAdmin
          .from('new_supplier_ingredients')
          .select('*')
          .eq('id', rawListingId)
          .maybeSingle();
        if (!lstErr && lstRow) {
          supplierUserId = String(lstRow.supplier_user_id);
          if (!manufacturerUserId || (manufacturerUserId !== callerId && callerId !== supplierUserId)) {
            manufacturerUserId = callerId;
          }
          ingredientName = ingredientName || String(lstRow.ingredient_name);
          if (!requiredQuantity || requiredQuantity <= 0) {
            requiredQuantity = Number(lstRow.available_quantity_kg || 100);
          }
          godownName = godownName || String(lstRow.godown_name);
          supplierCity = supplierCity || String(lstRow.city);
          supplierState = supplierState || String(lstRow.state);
        }
      }

      // 3. Enforce strict participant binding: caller MUST be one of the two parties
      if (!manufacturerUserId) manufacturerUserId = callerId;
      if (callerId !== manufacturerUserId && callerId !== supplierUserId) {
        if (UUID_RE.test(supplierUserId) && supplierUserId !== callerId) {
          manufacturerUserId = callerId;
        } else if (UUID_RE.test(manufacturerUserId) && manufacturerUserId !== callerId) {
          supplierUserId = callerId;
        } else {
          res.status(403).json({
            ok: false,
            error: 'Forbidden: caller must be either the manufacturer or supplier participant.',
          });
          return;
        }
      }

      if (!supplierUserId) {
        res.status(400).json({ ok: false, error: 'Target supplierUserId is required.' });
        return;
      }
      if (manufacturerUserId === supplierUserId) {
        res.status(400).json({ ok: false, error: 'Cannot start a business chat with your own account.' });
        return;
      }

      const effectiveReqId = isDirectChat
        ? 'DIRECT'
        : rawRequirementId ||
          rawRequestId ||
          (UUID_RE.test(rawListingId) ? `hub-${rawListingId}` : 'DIRECT');

      const names = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        manufacturerUserId,
        supplierUserId,
      ]);
      const mfgInfo = names.get(manufacturerUserId);
      const supInfo = names.get(supplierUserId);
      const manufacturerName = mfgInfo?.manufacturerName || mfgInfo?.fullName || 'Manufacturer Partner';
      const supplierName = supInfo?.supplierName || supInfo?.fullName || 'Supplier Partner';

      // Look for existing strictly paired conversation (separate per requirement + direct chat)
      let queryExisting = supabaseAdmin
        .from('new_business_conversations')
        .select('*')
        .eq('manufacturer_user_id', manufacturerUserId)
        .eq('supplier_user_id', supplierUserId);

      if (!isDirectChat && UUID_RE.test(rawRequirementId)) {
        queryExisting = queryExisting.eq('requirement_id', rawRequirementId);
      } else if (!isDirectChat && UUID_RE.test(rawListingId)) {
        queryExisting = queryExisting.eq('ingredient_listing_id', rawListingId);
      } else {
        queryExisting = queryExisting.eq('request_id', effectiveReqId);
      }

      const { data: existingConv } = await queryExisting.maybeSingle();
      if (existingConv) {
        const mapped = mapConvRowToClient(existingConv, names);
        res.json({ ok: true, conversation: mapped });
        return;
      }

      const convId =
        effectiveReqId === 'DIRECT'
          ? `conv-direct-${manufacturerUserId.slice(0, 8)}-${supplierUserId.slice(0, 8)}`
          : UUID_RE.test(rawListingId)
          ? `conv-hub-${rawListingId.slice(0, 12)}-${manufacturerUserId.slice(0, 8)}-${supplierUserId.slice(0, 8)}`
          : `conv-${effectiveReqId}-${manufacturerUserId.slice(0, 8)}-${supplierUserId.slice(0, 8)}`;

      const nowIso = new Date().toISOString();
      const baseInsert: Record<string, any> = {
        id: convId,
        manufacturer_user_id: manufacturerUserId,
        manufacturer_name: manufacturerName,
        supplier_user_id: supplierUserId,
        supplier_name: supplierName,
        request_id: effectiveReqId,
        ingredient_name:
          ingredientName || (effectiveReqId === 'DIRECT' ? 'Direct Business Inquiry' : 'Raw Ingredient'),
        required_quantity: Math.max(0, Number(requiredQuantity) || 0),
        unit,
        delivery_location:
          deliveryLocation || [supplierCity, supplierState].filter(Boolean).join(', ') || 'Plant Delivery',
        updated_at: nowIso,
      };

      const extendedFields: Record<string, any> = {
        ...baseInsert,
        ingredient_listing_id: !isDirectChat && UUID_RE.test(rawListingId) ? rawListingId : null,
        requirement_id: !isDirectChat && UUID_RE.test(rawRequirementId) ? rawRequirementId : null,
        desired_purchase_date: desiredPurchaseDate || null,
        desired_delivery_date: desiredDeliveryDate || null,
        godown_name: godownName || null,
        supplier_city: supplierCity || null,
        supplier_state: supplierState || null,
        conversation_status: 'active',
        last_message_at: nowIso,
        created_at: nowIso,
      };

      let insertedRes = await supabaseAdmin
        .from('new_business_conversations')
        .upsert(extendedFields, { onConflict: 'id' })
        .select('*')
        .single();

      if (insertedRes.error && isHubMissingColumnErr(insertedRes.error)) {
        insertedRes = await supabaseAdmin
          .from('new_business_conversations')
          .upsert(baseInsert, { onConflict: 'id' })
          .select('*')
          .single();
      }

      if (insertedRes.error || !insertedRes.data) {
        res.status(500).json({ ok: false, error: insertedRes.error?.message || 'Unable to create conversation.' });
        return;
      }

      res.status(201).json({
        ok: true,
        conversation: mapConvRowToClient(insertedRes.data, names),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to open business conversation.' });
    }
  }
);

app.patch(
  '/api/business-chat/conversations/:id/archive',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const convId = String(req.params.id ?? '').trim();
      const targetStatus = req.body?.archived === false ? 'active' : 'archived';

      const { data: conv } = await supabaseAdmin
        .from('new_business_conversations')
        .select('*')
        .eq('id', convId)
        .maybeSingle();

      if (!conv) {
        res.status(404).json({ ok: false, error: 'Conversation not found.' });
        return;
      }
      if (!canParticipantAccessConversation(callerId, conv)) {
        res.status(403).json({ ok: false, error: 'Forbidden: only conversation participants can update archival state.' });
        return;
      }

      const upd = await supabaseAdmin
        .from('new_business_conversations')
        .update({ conversation_status: targetStatus, updated_at: new Date().toISOString() })
        .eq('id', convId)
        .select('*')
        .single();

      if (upd.error) {
        res.status(500).json({ ok: false, error: upd.error.message });
        return;
      }

      res.json({ ok: true, conversationStatus: targetStatus });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update conversation archival state.' });
    }
  }
);

app.get(
  '/api/business-chat/messages',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const conversationId = String(req.query?.conversationId ?? '').trim();
      const rawLimit = Number(req.query?.limit ?? DEFAULT_CHAT_PAGE_SIZE);
      const pageSize = Math.min(
        Math.max(Number.isFinite(rawLimit) ? Math.floor(rawLimit) : DEFAULT_CHAT_PAGE_SIZE, 1),
        MAX_CHAT_PAGE_SIZE
      );
      const beforeCreatedAt = String(req.query?.beforeCreatedAt ?? '').trim();
      const beforeId = String(req.query?.beforeId ?? '').trim();

      if (!conversationId) {
        res.status(400).json({ ok: false, error: 'conversationId is required.' });
        return;
      }

      const { data: conv, error: convErr } = await supabaseAdmin
        .from('new_business_conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (convErr) {
        res.status(500).json({ ok: false, error: convErr.message });
        return;
      }
      if (!conv) {
        res.status(404).json({ ok: false, error: 'Conversation not found.' });
        return;
      }

      const isAdmin = await isCallerSuperAdmin(supabaseAdmin, callerId);
      const isParticipant = canParticipantAccessConversation(callerId, conv);
      if (!isParticipant && !isAdmin) {
        res.status(403).json({
          ok: false,
          error: 'Forbidden: you do not have permission to access this private negotiation thread.',
        });
        return;
      }

      // Indexed cursor-based query (descending pageSize + 1 to detect hasMore cleanly)
      const fetchMessagesPage = async (timeCol: 'created_at' | 'timestamp') => {
        let q = supabaseAdmin
          .from('new_business_messages')
          .select('*')
          .eq('conversation_id', conversationId)
          .order(timeCol, { ascending: false })
          .order('id', { ascending: false })
          .limit(pageSize + 1);

        if (beforeCreatedAt) {
          if (beforeId) {
            q = q.or(
              `${timeCol}.lt.${beforeCreatedAt},and(${timeCol}.eq.${beforeCreatedAt},id.lt.${beforeId})`
            );
          } else {
            q = q.lt(timeCol, beforeCreatedAt);
          }
        }
        return q;
      };

      let msgRes = await fetchMessagesPage('created_at');
      if (msgRes.error && isHubMissingColumnErr(msgRes.error)) {
        msgRes = await fetchMessagesPage('timestamp');
      }

      if (msgRes.error) {
        res.status(500).json({ ok: false, error: msgRes.error.message });
        return;
      }

      const rawRows = msgRes.data ?? [];
      const hasMore = rawRows.length > pageSize;
      const pageRowsDesc = hasMore ? rawRows.slice(0, pageSize) : rawRows;
      // Reverse to ascending chronological order for chat rendering
      const pageRowsAsc = [...pageRowsDesc].reverse();

      // Batch-fetch structured quotations linked to messages in this page
      const quoteIds = Array.from(
        new Set(pageRowsAsc.map((m: any) => (m.quotation_id ? String(m.quotation_id) : '')).filter(Boolean))
      );
      const quotationsById = new Map<string, BusinessChatRules.BusinessChatQuotation>();
      if (quoteIds.length > 0) {
        const qRes = await supabaseAdmin
          .from('new_business_chat_quotations')
          .select('*')
          .in('id', quoteIds)
          .eq('conversation_id', conversationId);
        if (!qRes.error) {
          for (const qr of qRes.data ?? []) {
            const mappedQ = mapChatQuotationRow(qr);
            quotationsById.set(mappedQ.id, mappedQ);
          }
        }
      }

      const [names, convQuotesRes, convPayReqsRes] = await Promise.all([
        resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
          String(conv.manufacturer_user_id),
          String(conv.supplier_user_id),
        ]),
        supabaseAdmin
          .from('new_business_chat_quotations')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: false })
          .limit(20),
        supabaseAdmin
          .from('new_supplier_payment_requests')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: false })
          .limit(30),
      ]);

      const mappedMessages = pageRowsAsc.map((m: any) => mapBusinessMessageRow(m, quotationsById));
      const oldest = mappedMessages[0];
      const nextCursor =
        hasMore && oldest
          ? { beforeCreatedAt: oldest.createdAtIso, beforeId: oldest.id }
          : null;

      const quotations = convQuotesRes.error
        ? []
        : (convQuotesRes.data ?? []).map(mapChatQuotationRow);
      const paymentRequests = convPayReqsRes.error
        ? []
        : (convPayReqsRes.data ?? []).map(mapSupplierPaymentRequestRow);

      res.json({
        ok: true,
        conversation: mapConvRowToClient(conv, names),
        messages: mappedMessages,
        quotations,
        paymentRequests,
        pagination: {
          pageSize,
          hasMore,
          nextCursor,
        },
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load messages.' });
    }
  }
);

app.post(
  '/api/business-chat/messages',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const body = req.body ?? {};
      const conversationId = String(body.conversationId ?? '').trim();
      const text = String(body.text ?? body.content ?? '').trim();
      const messageType = (
        ['text', 'image', 'pdf', 'quotation_request', 'quotation_response', 'system'].includes(
          String(body.messageType ?? 'text')
        )
          ? String(body.messageType)
          : 'text'
      ) as BusinessChatRules.ChatMessageType;
      const attachmentPath = body.attachmentPath ? String(body.attachmentPath).trim() : null;
      const attachmentName = body.attachmentName ? String(body.attachmentName).trim() : null;
      const attachmentMimeType = body.attachmentMimeType ? String(body.attachmentMimeType).trim() : null;
      const attachmentSize = body.attachmentSize != null ? Number(body.attachmentSize) : null;
      const metadata = body.metadata && typeof body.metadata === 'object' ? body.metadata : {};
      const clientTempId = body.clientTempId ? String(body.clientTempId).trim() : undefined;

      if (!conversationId) {
        res.status(400).json({ ok: false, error: 'conversationId is required.' });
        return;
      }
      if (messageType === 'text' && (!text || text.length > 4000)) {
        res.status(400).json({ ok: false, error: 'Message text is required (max 4000 chars).' });
        return;
      }
      if ((messageType === 'image' || messageType === 'pdf') && !attachmentPath) {
        res.status(400).json({ ok: false, error: 'Attachment storage path is required for media messages.' });
        return;
      }
      if (attachmentPath && !attachmentPath.startsWith(`${conversationId}/`)) {
        res.status(403).json({ ok: false, error: 'Forbidden: attachment path does not belong to this conversation.' });
        return;
      }

      const { data: conv, error: convErr } = await supabaseAdmin
        .from('new_business_conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (convErr) {
        res.status(500).json({ ok: false, error: convErr.message });
        return;
      }
      if (!conv) {
        res.status(404).json({ ok: false, error: 'Conversation not found.' });
        return;
      }

      // Derive sender role strictly from authenticated session & conversation row
      const senderRole = resolveParticipantRole(callerId, conv);
      if (!senderRole) {
        res.status(403).json({
          ok: false,
          error: 'Forbidden: non-participants cannot post messages to this private conversation.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const msgId = `msg-${crypto.randomUUID()}`;
      const displayContent =
        text ||
        (messageType === 'image'
          ? attachmentName || 'Shared an image'
          : messageType === 'pdf'
          ? attachmentName || 'Shared a PDF document'
          : '');

      const insRes = await insertBusinessChatMessageRow(supabaseAdmin, {
        id: msgId,
        conversationId,
        senderId: callerId,
        senderRole,
        messageType,
        content: displayContent,
        attachmentPath,
        attachmentName,
        attachmentMimeType,
        attachmentSize,
        metadata,
        nowIso,
      });

      if (insRes.error || !insRes.data) {
        res.status(500).json({ ok: false, error: insRes.error?.message || 'Unable to send message.' });
        return;
      }

      const mapped = mapBusinessMessageRow(insRes.data);
      if (clientTempId) mapped.clientTempId = clientTempId;

      res.status(201).json({
        ok: true,
        message: mapped,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to send message.' });
    }
  }
);

// Raw binary streaming upload for private chat images (<= 10 MB) and PDFs (<= 25 MB).
// Never stores Base64 in PostgreSQL; validates binary magic bytes + MIME + size + participant access.
app.post(
  '/api/business-chat/attachments/upload',
  requireAuthenticatedSupabaseUser,
  express.raw({ type: '*/*', limit: '26mb' }),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const conversationId = String(req.query?.conversationId ?? '').trim();
      const rawFileName = String(req.query?.fileName ?? 'attachment').trim();
      const declaredMime = String(req.query?.mimeType ?? req.headers['content-type'] ?? '').trim();
      const expectedKindRaw = String(req.query?.kind ?? '').trim().toLowerCase();
      const expectedKind =
        expectedKindRaw === 'image' || expectedKindRaw === 'pdf'
          ? (expectedKindRaw as 'image' | 'pdf')
          : undefined;
      const sendAsMessage = String(req.query?.sendAsMessage ?? 'true').toLowerCase() !== 'false';
      const caption = String(req.query?.caption ?? '').trim().slice(0, 1000);
      const clientTempId = String(req.query?.clientTempId ?? '').trim() || undefined;

      if (!conversationId) {
        res.status(400).json({ ok: false, error: 'conversationId query parameter is required.' });
        return;
      }

      const { data: conv, error: convErr } = await supabaseAdmin
        .from('new_business_conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (convErr) {
        res.status(500).json({ ok: false, error: convErr.message });
        return;
      }
      if (!conv) {
        res.status(404).json({ ok: false, error: 'Conversation not found.' });
        return;
      }

      const senderRole = resolveParticipantRole(callerId, conv);
      if (!senderRole) {
        res.status(403).json({
          ok: false,
          error: 'Forbidden: only authorized conversation participants can upload attachments.',
        });
        return;
      }

      const rawBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body ?? '');
      const validation = validateChatAttachmentUpload({
        bytes: new Uint8Array(rawBuffer),
        fileName: rawFileName,
        mimeType: declaredMime,
        expectedKind,
      });

      if (!validation.ok || !validation.kind || !validation.normalizedMime || !validation.normalizedExt) {
        res.status(400).json({ ok: false, error: validation.error || 'Invalid attachment file.' });
        return;
      }

      await ensurePrivateBusinessChatBucket(supabaseAdmin);

      const safeDisplayName = sanitizeStorageFileName(rawFileName, validation.normalizedExt);
      const uniqueId = crypto.randomUUID();
      const storagePath = buildChatAttachmentStoragePath({
        conversationId,
        kind: validation.kind,
        uniqueId,
        ext: validation.normalizedExt,
      });

      const uploadRes = await supabaseAdmin.storage
        .from(BUSINESS_CHAT_BUCKET)
        .upload(storagePath, rawBuffer, {
          contentType: validation.normalizedMime,
          upsert: false,
        });

      if (uploadRes.error) {
        res.status(500).json({
          ok: false,
          error: `Storage upload failed: ${uploadRes.error.message}`,
        });
        return;
      }

      const signedRes = await supabaseAdmin.storage
        .from(BUSINESS_CHAT_BUCKET)
        .createSignedUrl(storagePath, 3600);

      const attachmentInfo = {
        path: storagePath,
        name: safeDisplayName,
        mimeType: validation.normalizedMime,
        size: rawBuffer.length,
        kind: validation.kind,
        signedUrl: signedRes.data?.signedUrl ?? null,
      };

      if (!sendAsMessage) {
        res.status(201).json({ ok: true, attachment: attachmentInfo });
        return;
      }

      const nowIso = new Date().toISOString();
      const msgId = `msg-${crypto.randomUUID()}`;
      const insRes = await insertBusinessChatMessageRow(supabaseAdmin, {
        id: msgId,
        conversationId,
        senderId: callerId,
        senderRole,
        messageType: validation.kind,
        content: caption || safeDisplayName,
        attachmentPath: storagePath,
        attachmentName: safeDisplayName,
        attachmentMimeType: validation.normalizedMime,
        attachmentSize: rawBuffer.length,
        metadata: {
          attachment: {
            filename: safeDisplayName,
            mime_type: validation.normalizedMime,
            size: rawBuffer.length,
          },
        },
        nowIso,
      });

      if (insRes.error || !insRes.data) {
        res.status(500).json({ ok: false, error: insRes.error?.message || 'Unable to save attachment message.' });
        return;
      }

      const mapped = mapBusinessMessageRow(insRes.data);
      if (clientTempId) mapped.clientTempId = clientTempId;

      res.status(201).json({
        ok: true,
        attachment: attachmentInfo,
        message: mapped,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Attachment upload failed.' });
    }
  }
);

app.post(
  '/api/business-chat/attachments/signed-url',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const conversationId = String(req.body?.conversationId ?? '').trim();
      const attachmentPath = String(req.body?.attachmentPath ?? '').trim();
      const downloadName = req.body?.downloadName ? String(req.body.downloadName).trim() : undefined;

      if (!conversationId || !attachmentPath) {
        res.status(400).json({ ok: false, error: 'conversationId and attachmentPath are required.' });
        return;
      }

      // Block path traversal and cross-conversation object reads
      if (attachmentPath.includes('..') || !attachmentPath.startsWith(`${conversationId}/`)) {
        res.status(403).json({ ok: false, error: 'Forbidden: attachment path is outside this conversation.' });
        return;
      }

      const { data: conv } = await supabaseAdmin
        .from('new_business_conversations')
        .select('id, manufacturer_user_id, supplier_user_id')
        .eq('id', conversationId)
        .maybeSingle();

      if (!conv || !canParticipantAccessConversation(callerId, conv)) {
        res.status(403).json({ ok: false, error: 'Forbidden: unauthorized attachment access.' });
        return;
      }

      const signedRes = await supabaseAdmin.storage
        .from(BUSINESS_CHAT_BUCKET)
        .createSignedUrl(
          attachmentPath,
          3600,
          downloadName ? { download: downloadName } : undefined
        );

      if (signedRes.error || !signedRes.data?.signedUrl) {
        res.status(404).json({
          ok: false,
          error: signedRes.error?.message || 'Unable to generate secure attachment link.',
        });
        return;
      }

      res.json({
        ok: true,
        signedUrl: signedRes.data.signedUrl,
        expiresInSeconds: 3600,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to retrieve attachment.' });
    }
  }
);

app.get(
  '/api/business-chat/quotations',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const conversationId = String(req.query?.conversationId ?? '').trim();

      if (!conversationId) {
        res.status(400).json({ ok: false, error: 'conversationId is required.' });
        return;
      }

      const { data: conv } = await supabaseAdmin
        .from('new_business_conversations')
        .select('id, manufacturer_user_id, supplier_user_id')
        .eq('id', conversationId)
        .maybeSingle();

      if (!conv || !canParticipantAccessConversation(callerId, conv)) {
        res.status(403).json({ ok: false, error: 'Forbidden: you do not have access to these quotations.' });
        return;
      }

      const qRes = await supabaseAdmin
        .from('new_business_chat_quotations')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false });

      if (qRes.error && isSupabaseMissingTableErr(qRes.error)) {
        res.json({ ok: true, migrationPending: true, quotations: [] });
        return;
      }
      if (qRes.error) {
        res.status(500).json({ ok: false, error: qRes.error.message });
        return;
      }

      res.json({
        ok: true,
        quotations: (qRes.data ?? []).map(mapChatQuotationRow),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load quotations.' });
    }
  }
);

app.post(
  '/api/business-chat/quotations',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const body = req.body ?? {};
      const conversationId = String(body.conversationId ?? '').trim();
      const materialName = String(body.materialName ?? '').trim();
      const requiredQuantity = Number(body.requiredQuantity);
      const unit = String(body.unit ?? 'kg').trim() || 'kg';
      const requiredGrade = String(body.requiredGrade ?? 'Premium').trim() || 'Premium';
      const expectedPrice =
        body.expectedPrice !== undefined && body.expectedPrice !== null && String(body.expectedPrice).trim() !== ''
          ? Number(body.expectedPrice)
          : null;
      const purchaseDate = String(body.purchaseDate ?? '').trim() || null;
      const expectedDeliveryDate = String(body.expectedDeliveryDate ?? '').trim() || null;
      const additionalRequirements = String(body.additionalRequirements ?? '').trim() || null;
      const status = body.asDraft ? 'Draft' : 'Sent';

      if (!conversationId || !materialName) {
        res.status(400).json({ ok: false, error: 'conversationId and materialName are required.' });
        return;
      }
      if (!Number.isFinite(requiredQuantity) || requiredQuantity <= 0) {
        res.status(400).json({ ok: false, error: 'requiredQuantity must be greater than zero.' });
        return;
      }

      const { data: conv } = await supabaseAdmin
        .from('new_business_conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (!conv) {
        res.status(404).json({ ok: false, error: 'Conversation not found.' });
        return;
      }

      const role = resolveParticipantRole(callerId, conv);
      if (!role) {
        res.status(403).json({ ok: false, error: 'Forbidden: only conversation participants can create quotations.' });
        return;
      }

      // Validate optional spec attachment belongs to this conversation
      const specPath = body.specAttachmentPath ? String(body.specAttachmentPath).trim() : null;
      if (specPath && !specPath.startsWith(`${conversationId}/`)) {
        res.status(403).json({ ok: false, error: 'Forbidden: specification attachment belongs to another conversation.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const isSupplierDirectQuote = role === 'supplier' && body.quotedPricePerUnit != null;
      const initialStatus = isSupplierDirectQuote ? 'Quoted' : status;

      const quotePayload: Record<string, any> = {
        conversation_id: conversationId,
        requirement_id: conv.requirement_id || conv.request_id || null,
        manufacturer_user_id: String(conv.manufacturer_user_id),
        supplier_user_id: String(conv.supplier_user_id),
        material_name: materialName,
        required_quantity: requiredQuantity,
        unit,
        required_grade: requiredGrade,
        expected_price: Number.isFinite(expectedPrice as number) ? expectedPrice : null,
        purchase_date: purchaseDate && /^\d{4}-\d{2}-\d{2}$/.test(purchaseDate) ? purchaseDate : null,
        expected_delivery_date:
          expectedDeliveryDate && /^\d{4}-\d{2}-\d{2}$/.test(expectedDeliveryDate)
            ? expectedDeliveryDate
            : null,
        additional_requirements: additionalRequirements,
        spec_attachment_path: specPath,
        spec_attachment_name: body.specAttachmentName ? String(body.specAttachmentName).trim() : null,
        spec_attachment_mime_type: body.specAttachmentMimeType ? String(body.specAttachmentMimeType).trim() : null,
        spec_attachment_size: body.specAttachmentSize != null ? Number(body.specAttachmentSize) : null,
        quoted_price_per_unit: isSupplierDirectQuote ? Number(body.quotedPricePerUnit) : null,
        available_quantity: isSupplierDirectQuote
          ? Number(body.availableQuantity ?? requiredQuantity)
          : null,
        quoted_grade: isSupplierDirectQuote ? String(body.quotedGrade ?? requiredGrade) : null,
        delivery_commitment: isSupplierDirectQuote ? String(body.deliveryCommitment ?? '').trim() || null : null,
        additional_terms: isSupplierDirectQuote ? String(body.additionalTerms ?? '').trim() || null : null,
        quote_pdf_path: isSupplierDirectQuote && body.quotePdfPath ? String(body.quotePdfPath).trim() : null,
        quote_pdf_name: isSupplierDirectQuote && body.quotePdfName ? String(body.quotePdfName).trim() : null,
        quote_pdf_mime_type:
          isSupplierDirectQuote && body.quotePdfMimeType ? String(body.quotePdfMimeType).trim() : null,
        quote_pdf_size:
          isSupplierDirectQuote && body.quotePdfSize != null ? Number(body.quotePdfSize) : null,
        status: initialStatus,
        responded_at: isSupplierDirectQuote ? nowIso : null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const { data: createdQuote, error: qErr } = await supabaseAdmin
        .from('new_business_chat_quotations')
        .insert(quotePayload)
        .select('*')
        .single();

      if (qErr) {
        if (isSupabaseMissingTableErr(qErr)) {
          res.status(503).json({
            ok: false,
            error: 'Run supabase/new_business_chat_v2_migration.sql in Supabase SQL Editor to enable structured quotations.',
          });
          return;
        }
        res.status(500).json({ ok: false, error: qErr.message });
        return;
      }

      const mappedQuote = mapChatQuotationRow(createdQuote);
      const msgType: BusinessChatRules.ChatMessageType = isSupplierDirectQuote
        ? 'quotation_response'
        : 'quotation_request';
      const summaryLine = isSupplierDirectQuote
        ? `${materialName} · ₹${mappedQuote.quotedPricePerUnit}/${unit} for ${mappedQuote.availableQuantity} ${unit}`
        : `${materialName} · ${requiredQuantity.toLocaleString('en-IN')} ${unit} (${requiredGrade})`;

      const msgId = `msg-${crypto.randomUUID()}`;
      const insMsg = await insertBusinessChatMessageRow(supabaseAdmin, {
        id: msgId,
        conversationId,
        senderId: callerId,
        senderRole: role,
        messageType: msgType,
        content: summaryLine,
        attachmentPath: isSupplierDirectQuote ? mappedQuote.quotePdfPath : mappedQuote.specAttachmentPath,
        attachmentName: isSupplierDirectQuote ? mappedQuote.quotePdfName : mappedQuote.specAttachmentName,
        attachmentMimeType: isSupplierDirectQuote
          ? mappedQuote.quotePdfMimeType
          : mappedQuote.specAttachmentMimeType,
        attachmentSize: isSupplierDirectQuote ? mappedQuote.quotePdfSize : mappedQuote.specAttachmentSize,
        quotationId: mappedQuote.id,
        metadata: {
          quotation: {
            material: materialName,
            quantity: requiredQuantity,
            unit,
            grade: requiredGrade,
            status: mappedQuote.status,
          },
        },
        nowIso,
      });

      // Notify counterparty privately
      const recipientId = role === 'manufacturer' ? String(conv.supplier_user_id) : String(conv.manufacturer_user_id);
      const recipientRole = role === 'manufacturer' ? 'supplier' : 'manufacturer';
      const targetRoute =
        recipientRole === 'supplier'
          ? `/supplier/newDirectManufacturerChat?conversationId=${encodeURIComponent(conversationId)}`
          : `/manufacturer/newManufacturerChatConversation?conversationId=${encodeURIComponent(conversationId)}`;
      await supabaseAdmin.from('notifications').upsert(
        {
          id: `biz-quote-${mappedQuote.id}-${initialStatus}`,
          user_id: recipientId,
          role: recipientRole,
          icon: 'document-text-outline',
          title: isSupplierDirectQuote
            ? `Quotation Received: ${materialName}`
            : `New Quotation Request: ${materialName}`,
          body: `${summaryLine} in Business Chat.`,
          time_label: 'Just now',
          target_route: targetRoute,
          unread: true,
        },
        { onConflict: 'id' }
      );

      const message = insMsg.data
        ? mapBusinessMessageRow(insMsg.data, new Map([[mappedQuote.id, mappedQuote]]))
        : undefined;

      res.status(201).json({
        ok: true,
        quotation: mappedQuote,
        message,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to create quotation request.' });
    }
  }
);

app.post(
  '/api/business-chat/quotations/:id/respond',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const quoteId = String(req.params.id ?? '').trim();
      const body = req.body ?? {};

      const quotedPricePerUnit = Number(body.quotedPricePerUnit);
      const availableQuantity = Number(body.availableQuantity);
      const quotedGrade = String(body.quotedGrade ?? '').trim();
      const deliveryCommitment = String(body.deliveryCommitment ?? '').trim();
      const additionalTerms = String(body.additionalTerms ?? '').trim() || null;
      const quotePdfPath = body.quotePdfPath ? String(body.quotePdfPath).trim() : null;

      if (!Number.isFinite(quotedPricePerUnit) || quotedPricePerUnit <= 0) {
        res.status(400).json({ ok: false, error: 'quotedPricePerUnit must be greater than zero.' });
        return;
      }
      if (!Number.isFinite(availableQuantity) || availableQuantity <= 0) {
        res.status(400).json({ ok: false, error: 'availableQuantity must be greater than zero.' });
        return;
      }

      const { data: existing, error: fetchErr } = await supabaseAdmin
        .from('new_business_chat_quotations')
        .select('*')
        .eq('id', quoteId)
        .maybeSingle();

      if (fetchErr) {
        res.status(500).json({ ok: false, error: fetchErr.message });
        return;
      }
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Quotation not found.' });
        return;
      }
      if (String(existing.supplier_user_id) !== callerId) {
        res.status(403).json({ ok: false, error: 'Forbidden: only the assigned supplier can submit a quotation.' });
        return;
      }
      if (quotePdfPath && !quotePdfPath.startsWith(`${existing.conversation_id}/`)) {
        res.status(403).json({ ok: false, error: 'Forbidden: quotation PDF path does not match this conversation.' });
        return;
      }

      const curStatus = normalizeQuotationStatus(existing.status);
      const nextStatus: BusinessChatRules.QuotationStatus =
        curStatus === 'Quoted' || curStatus === 'Negotiating' ? 'Negotiating' : 'Quoted';
      const check = validateQuotationTransition({
        currentStatus: curStatus,
        targetStatus: nextStatus,
        actorRole: 'supplier',
      });
      if (!check.ok) {
        res.status(check.httpStatus).json({ ok: false, error: check.error });
        return;
      }

      const nowIso = new Date().toISOString();
      const { data: updated, error: updErr } = await supabaseAdmin
        .from('new_business_chat_quotations')
        .update({
          quoted_price_per_unit: quotedPricePerUnit,
          available_quantity: availableQuantity,
          quoted_grade: quotedGrade || existing.required_grade,
          delivery_commitment: deliveryCommitment || existing.delivery_commitment,
          additional_terms: additionalTerms,
          quote_pdf_path: quotePdfPath ?? existing.quote_pdf_path,
          quote_pdf_name: body.quotePdfName ? String(body.quotePdfName).trim() : existing.quote_pdf_name,
          quote_pdf_mime_type: body.quotePdfMimeType
            ? String(body.quotePdfMimeType).trim()
            : existing.quote_pdf_mime_type,
          quote_pdf_size: body.quotePdfSize != null ? Number(body.quotePdfSize) : existing.quote_pdf_size,
          status: nextStatus,
          responded_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', quoteId)
        .eq('supplier_user_id', callerId)
        .select('*')
        .single();

      if (updErr || !updated) {
        res.status(500).json({ ok: false, error: updErr?.message || 'Unable to save quotation response.' });
        return;
      }

      const mappedQuote = mapChatQuotationRow(updated);
      const summaryLine = `${mappedQuote.materialName} · ₹${quotedPricePerUnit}/${mappedQuote.unit} · ${availableQuantity.toLocaleString('en-IN')} ${mappedQuote.unit} (${nextStatus})`;
      const msgId = `msg-${crypto.randomUUID()}`;
      const insMsg = await insertBusinessChatMessageRow(supabaseAdmin, {
        id: msgId,
        conversationId: String(existing.conversation_id),
        senderId: callerId,
        senderRole: 'supplier',
        messageType: 'quotation_response',
        content: summaryLine,
        attachmentPath: mappedQuote.quotePdfPath,
        attachmentName: mappedQuote.quotePdfName,
        attachmentMimeType: mappedQuote.quotePdfMimeType,
        attachmentSize: mappedQuote.quotePdfSize,
        quotationId: mappedQuote.id,
        metadata: {
          quotation: {
            material: mappedQuote.materialName,
            quotedPricePerUnit,
            availableQuantity,
            unit: mappedQuote.unit,
            status: nextStatus,
          },
        },
        nowIso,
      });

      await supabaseAdmin.from('notifications').upsert(
        {
          id: `biz-quote-resp-${mappedQuote.id}-${Date.now()}`,
          user_id: String(existing.manufacturer_user_id),
          role: 'manufacturer',
          icon: 'pricetag-outline',
          title: `Supplier Quoted: ${mappedQuote.materialName}`,
          body: `${summaryLine}. Review and accept or negotiate inside Business Chat.`,
          time_label: 'Just now',
          target_route: `/manufacturer/newManufacturerChatConversation?conversationId=${encodeURIComponent(String(existing.conversation_id))}`,
          unread: true,
        },
        { onConflict: 'id' }
      );

      res.json({
        ok: true,
        quotation: mappedQuote,
        message: insMsg.data
          ? mapBusinessMessageRow(insMsg.data, new Map([[mappedQuote.id, mappedQuote]]))
          : undefined,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to submit supplier quotation.' });
    }
  }
);

app.patch(
  '/api/business-chat/quotations/:id/status',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const quoteId = String(req.params.id ?? '').trim();
      const targetStatus = normalizeQuotationStatus(req.body?.status);
      const createPurchaseOrder = Boolean(req.body?.createPurchaseOrder);
      const note = String(req.body?.note ?? '').trim();

      const { data: existing, error: fetchErr } = await supabaseAdmin
        .from('new_business_chat_quotations')
        .select('*')
        .eq('id', quoteId)
        .maybeSingle();

      if (fetchErr) {
        res.status(500).json({ ok: false, error: fetchErr.message });
        return;
      }
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Quotation not found.' });
        return;
      }

      const actorRole = resolveParticipantRole(callerId, existing);
      if (!actorRole) {
        res.status(403).json({ ok: false, error: 'Forbidden: only participants can update quotation status.' });
        return;
      }

      const curStatus = normalizeQuotationStatus(existing.status);
      const check = validateQuotationTransition({
        currentStatus: curStatus,
        targetStatus,
        actorRole,
      });
      if (!check.ok) {
        res.status(check.httpStatus).json({ ok: false, error: check.error });
        return;
      }

      const nowIso = new Date().toISOString();
      let createdPoId: string | null = existing.linked_purchase_order_id
        ? String(existing.linked_purchase_order_id)
        : null;

      // Confirmed Decision 1: Manufacturer confirms acceptance -> create Purchase Order + Live Delivery Shipment
      if (targetStatus === 'Accepted' && createPurchaseOrder && !createdPoId) {
        const mfgId = String(existing.manufacturer_user_id);
        const supId = String(existing.supplier_user_id);
        const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
          mfgId,
          supId,
        ]);
        const mfgName = partyMap.get(mfgId)?.manufacturerName || 'Manufacturer Partner';
        const supName = partyMap.get(supId)?.supplierName || 'Verified Supplier';
        const { data: convRow } = await supabaseAdmin
          .from('new_business_conversations')
          .select('delivery_location')
          .eq('id', String(existing.conversation_id))
          .maybeSingle();

        const qty = Number(existing.available_quantity ?? existing.required_quantity ?? 1);
        const unitPrice = Number(existing.quoted_price_per_unit ?? existing.expected_price ?? 0);
        const totalValue = Math.round(qty * unitPrice * 100) / 100;
        const poId = `PO-${nowIso.slice(0, 10).replace(/-/g, '')}-${crypto
          .randomBytes(3)
          .toString('hex')
          .toUpperCase()}`;
        const expectedDate =
          existing.expected_delivery_date || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

        const poPayload: Record<string, any> = {
          id: poId,
          manufacturer_id: mfgId,
          manufacturer_name: mfgName,
          supplier_user_id: supId,
          fpo_id: supId,
          fpo_name: supName,
          ingredient_name: String(existing.material_name),
          raw_material: String(existing.material_name),
          quality_grade: String(existing.quoted_grade || existing.required_grade || 'Premium'),
          quantity_ordered: qty,
          quantity: qty,
          unit: String(existing.unit || 'kg'),
          agreed_price_per_unit: unitPrice,
          price_per_unit: unitPrice,
          delivery_charge: 0,
          total_value: totalValue,
          delivery_by: String(expectedDate),
          expected_delivery_date: String(expectedDate),
          delivery_address: String(convRow?.delivery_location || 'Manufacturer Plant Warehouse'),
          payment_terms: String(existing.additional_terms || 'Agreed in Business Chat'),
          status: 'CONFIRMED',
          quantity_received: 0,
          quantity_accepted: 0,
          quantity_rejected: 0,
          received_quantity: 0,
          accepted_quantity: 0,
          rejected_quantity: 0,
        };

        let poIns = await supabaseAdmin.from('purchase_orders').insert(poPayload).select('*').single();
        if (poIns.error && isHubMissingColumnErr(poIns.error)) {
          poIns = await supabaseAdmin
            .from('purchase_orders')
            .insert({
              id: poId,
              manufacturer_id: mfgId,
              fpo_id: supId,
              fpo_name: supName,
              ingredient_name: String(existing.material_name),
              quality_grade: String(existing.quoted_grade || existing.required_grade || 'Premium'),
              quantity_ordered: qty,
              unit: String(existing.unit || 'kg'),
              agreed_price_per_unit: unitPrice,
              total_value: totalValue,
              status: 'CONFIRMED',
            })
            .select('*')
            .single();
        }
        if (!poIns.error && poIns.data) {
          createdPoId = String(poIns.data.id);
          await ensureDeliveryShipmentForPurchaseOrder(
            supabaseAdmin,
            req.userClient,
            callerId,
            poIns.data,
            partyMap
          );
        }
      }

      const patch: Record<string, any> = {
        status: targetStatus,
        updated_at: nowIso,
      };
      if (['Accepted', 'Rejected', 'Expired'].includes(targetStatus)) {
        patch.decided_at = nowIso;
      }
      if (createdPoId) {
        patch.linked_purchase_order_id = createdPoId;
      }

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('new_business_chat_quotations')
        .update(patch)
        .eq('id', quoteId)
        .select('*')
        .single();

      if (updErr || !updated) {
        res.status(500).json({ ok: false, error: updErr?.message || 'Unable to update quotation status.' });
        return;
      }

      const mappedQuote = mapChatQuotationRow(updated);
      let systemMessage: BusinessChatRules.BusinessChatMessageRecord | undefined;

      if (targetStatus !== 'Viewed') {
        const statusSummary =
          targetStatus === 'Accepted'
            ? `Quotation Accepted for ${mappedQuote.materialName}${createdPoId ? ` — Purchase Order ${createdPoId} created & Live Delivery Tracker started.` : '.'}`
            : targetStatus === 'Rejected'
            ? `Quotation Rejected for ${mappedQuote.materialName}${note ? ` (${note})` : '.'}`
            : targetStatus === 'Negotiating'
            ? `Negotiation requested on ${mappedQuote.materialName}${note ? `: ${note}` : '.'}`
            : `Quotation status updated to ${targetStatus} for ${mappedQuote.materialName}.`;

        const insMsg = await insertBusinessChatMessageRow(supabaseAdmin, {
          id: `msg-${crypto.randomUUID()}`,
          conversationId: String(existing.conversation_id),
          senderId: callerId,
          senderRole: actorRole,
          messageType: 'system',
          content: statusSummary,
          quotationId: mappedQuote.id,
          metadata: {
            quotationStatus: targetStatus,
            linkedPurchaseOrderId: createdPoId,
          },
          nowIso,
        });
        if (insMsg.data) {
          systemMessage = mapBusinessMessageRow(insMsg.data, new Map([[mappedQuote.id, mappedQuote]]));
        }

        const recipientId =
          actorRole === 'manufacturer'
            ? String(existing.supplier_user_id)
            : String(existing.manufacturer_user_id);
        const recipientRole = actorRole === 'manufacturer' ? 'supplier' : 'manufacturer';
        await supabaseAdmin.from('notifications').upsert(
          {
            id: `biz-quote-status-${mappedQuote.id}-${targetStatus}`,
            user_id: recipientId,
            role: recipientRole,
            icon: targetStatus === 'Accepted' ? 'checkmark-circle-outline' : 'chatbubble-ellipses-outline',
            title: `Quotation ${targetStatus}: ${mappedQuote.materialName}`,
            body: statusSummary,
            time_label: 'Just now',
            target_route:
              recipientRole === 'supplier'
                ? `/supplier/newDirectManufacturerChat?conversationId=${encodeURIComponent(String(existing.conversation_id))}`
                : `/manufacturer/newManufacturerChatConversation?conversationId=${encodeURIComponent(String(existing.conversation_id))}`,
            unread: true,
          },
          { onConflict: 'id' }
        );
      }

      res.json({
        ok: true,
        quotation: mappedQuote,
        purchaseOrderId: createdPoId,
        message: systemMessage,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update quotation status.' });
    }
  }
);

// ----------------------------------------------------------------------------
// SUPPLIER-TO-MANUFACTURER RAZORPAY PAYMENT REQUESTS (IN BUSINESS CHAT)
// ----------------------------------------------------------------------------

function mapSupplierPaymentRequestRow(row: any): SupplierPaymentRules.SupplierPaymentRequestRecord {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    purchaseOrderId: String(row.purchase_order_id),
    supplierUserId: String(row.supplier_user_id),
    supplierName: String(row.supplier_name || 'Verified Supplier'),
    manufacturerUserId: String(row.manufacturer_user_id),
    manufacturerName: String(row.manufacturer_name || 'Manufacturer Partner'),
    productName: String(row.product_name || 'Raw Material'),
    quantity: Number(row.quantity ?? 0),
    unit: String(row.unit || 'kg'),
    agreedAmountInr: Number(row.agreed_amount_inr ?? 0),
    amountPaise: Number(row.amount_paise ?? 0),
    currency: 'INR',
    description: String(row.description || ''),
    remarks: row.remarks ? String(row.remarks) : null,
    razorpayMode: row.razorpay_mode === 'live' ? 'live' : 'test',
    razorpayOrderId: String(row.razorpay_order_id || ''),
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
    razorpaySignatureVerified: Boolean(row.razorpay_signature_verified),
    razorpayQrCodeId: row.razorpay_qr_code_id ? String(row.razorpay_qr_code_id) : null,
    razorpayQrImageUrl: row.razorpay_qr_image_url ? String(row.razorpay_qr_image_url) : null,
    paymentMethod: row.payment_method ? String(row.payment_method) : null,
    status: normalizeSupplierPaymentStatus(row.status),
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
    chatMessageId: row.chat_message_id ? String(row.chat_message_id) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    paidAt: row.paid_at ? String(row.paid_at) : null,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

// B2B Supplier-to-Manufacturer Razorpay payment request endpoints
// (get-b2b-payment-data, create-b2b-payment-request, get-b2b-checkout-config,
//  verify-b2b-payment, cancel-b2b-payment-request, mark-b2b-payment-failed, check-payment-status)
// have migrated exclusively to Supabase Edge Functions.

// ----------------------------------------------------------------------------
// SUPPLIER HUB ROUTES: GODOWNS, INGREDIENTS, STOCK, REQUIREMENTS
// ----------------------------------------------------------------------------

app.get(
  '/api/supplier-hub/godowns',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const [gRes, iRes] = await Promise.all([
        supabaseAdmin
          .from('new_supplier_godowns')
          .select('*')
          .eq('supplier_user_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_supplier_ingredients')
          .select('id, godown_id, available_quantity_kg, reserved_quantity_kg, stock_status, is_active')
          .eq('supplier_user_id', callerId),
      ]);

      if (gRes.error && isSupabaseMissingTableErr(gRes.error)) {
        res.json(hubMigrationPendingPayload());
        return;
      }
      if (gRes.error) {
        res.status(500).json({ ok: false, error: gRes.error.message });
        return;
      }

      const ingRows = iRes.error ? [] : (iRes.data ?? []);
      const godowns = (gRes.data ?? []).map((g: any) => {
        const mapped = mapHubGodown(g);
        const linked = ingRows.filter((i: any) => String(i.godown_id) === mapped.id && i.is_active !== false);
        return {
          ...mapped,
          ingredientsCount: linked.length,
          totalAvailableKg: linked.reduce((s: number, i: any) => s + Number(i.available_quantity_kg || 0), 0),
          totalReservedKg: linked.reduce((s: number, i: any) => s + Number(i.reserved_quantity_kg || 0), 0),
        };
      });

      res.json({ ok: true, godowns });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load godowns.' });
    }
  }
);

app.post(
  '/api/supplier-hub/godowns',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const check = validateServerGodownBody(req.body);
      if (!check.ok) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }

      // Check duplicate godown (same name & city for same supplier)
      const { data: existingList, error: dupErr } = await supabaseAdmin
        .from('new_supplier_godowns')
        .select('id, godown_name, city')
        .eq('supplier_user_id', callerId);

      if (dupErr && isSupabaseMissingTableErr(dupErr)) {
        res.status(503).json(hubMigrationPendingPayload());
        return;
      }

      const dup = (existingList ?? []).find(
        (g: any) =>
          String(g.godown_name ?? '').trim().toLowerCase() === check.data.godownName.toLowerCase() &&
          String(g.city ?? '').trim().toLowerCase() === check.data.city.toLowerCase()
      );
      if (dup) {
        res.status(409).json({
          ok: false,
          error: `A godown named "${check.data.godownName}" in ${check.data.city} already exists.`,
        });
        return;
      }

      const { data: created, error } = await supabaseAdmin
        .from('new_supplier_godowns')
        .insert({
          supplier_user_id: callerId,
          godown_name: check.data.godownName,
          address: check.data.address,
          city: check.data.city,
          state: check.data.state,
          postal_code: check.data.postalCode,
          is_active: true,
        })
        .select('*')
        .single();

      if (error || !created) {
        if (error && isSupabaseMissingTableErr(error)) {
          res.status(503).json(hubMigrationPendingPayload());
          return;
        }
        res.status(500).json({ ok: false, error: error?.message || 'Unable to create godown.' });
        return;
      }

      res.status(201).json({ ok: true, godown: mapHubGodown(created) });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to create godown.' });
    }
  }
);

app.put(
  '/api/supplier-hub/godowns/:id',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const godownId = String(req.params.id ?? '').trim();

      if (!UUID_RE.test(godownId)) {
        res.status(400).json({ ok: false, error: 'Valid godown ID is required.' });
        return;
      }

      const check = validateServerGodownBody(req.body);
      if (!check.ok) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }

      const { data: existing, error: exErr } = await supabaseAdmin
        .from('new_supplier_godowns')
        .select('*')
        .eq('id', godownId)
        .maybeSingle();

      if (exErr && isSupabaseMissingTableErr(exErr)) {
        res.status(503).json(hubMigrationPendingPayload());
        return;
      }
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Godown not found.' });
        return;
      }
      if (String(existing.supplier_user_id) !== callerId) {
        res.status(403).json({ ok: false, error: 'Forbidden: you do not own this godown.' });
        return;
      }

      // Sync godown & linked ingredients atomically
      const { data: updatedGodown, error: updErr } = await supabaseAdmin
        .from('new_supplier_godowns')
        .update({
          godown_name: check.data.godownName,
          address: check.data.address,
          city: check.data.city,
          state: check.data.state,
          postal_code: check.data.postalCode,
          updated_at: new Date().toISOString(),
        })
        .eq('id', godownId)
        .eq('supplier_user_id', callerId)
        .select('*')
        .single();

      if (updErr || !updatedGodown) {
        res.status(500).json({ ok: false, error: updErr?.message || 'Unable to update godown.' });
        return;
      }

      await supabaseAdmin
        .from('new_supplier_ingredients')
        .update({
          godown_name: check.data.godownName,
          godown_address: check.data.address,
          city: check.data.city,
          state: check.data.state,
          postal_code: check.data.postalCode,
          updated_at: new Date().toISOString(),
        })
        .eq('godown_id', godownId)
        .eq('supplier_user_id', callerId);

      res.json({ ok: true, godown: mapHubGodown(updatedGodown) });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update godown.' });
    }
  }
);

app.get(
  '/api/supplier-hub/supplier/dashboard',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const [gRes, iRes, rRes, lRes] = await Promise.all([
        supabaseAdmin
          .from('new_supplier_godowns')
          .select('*')
          .eq('supplier_user_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_supplier_ingredients')
          .select('*')
          .eq('supplier_user_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_manufacturer_requirements')
          .select('*')
          .eq('supplier_user_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_ingredient_stock_logs')
          .select('*')
          .eq('supplier_user_id', callerId)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (
        (gRes.error && isSupabaseMissingTableErr(gRes.error)) ||
        (iRes.error && isSupabaseMissingTableErr(iRes.error)) ||
        (rRes.error && isSupabaseMissingTableErr(rRes.error))
      ) {
        res.json(hubMigrationPendingPayload());
        return;
      }

      const rawIng = iRes.data ?? [];
      const rawGodowns = gRes.data ?? [];
      const rawReqs = rRes.data ?? [];
      const rawLogs = lRes.error ? [] : (lRes.data ?? []);

      const mfgIds = rawReqs.map((r: any) => String(r.manufacturer_user_id));
      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [callerId, ...mfgIds]);

      const ingredients = rawIng.map((row: any) => mapHubIngredient(row, partyMap));
      const godowns = rawGodowns.map((g: any) => {
        const mapped = mapHubGodown(g);
        const linked = ingredients.filter((i) => i.godownId === mapped.id && i.isActive);
        return {
          ...mapped,
          ingredientsCount: linked.length,
          totalAvailableKg: linked.reduce((s, i) => s + i.availableQuantityKg, 0),
          totalReservedKg: linked.reduce((s, i) => s + i.reservedQuantityKg, 0),
        };
      });
      const requirements = rawReqs.map((row: any) => mapHubRequirement(row, partyMap));
      const activeListings = ingredients.filter((i) => i.isActive && i.stockStatus !== 'Sold Out');
      const distinctNames = new Set(
        ingredients.filter((i) => i.isActive).map((i) => i.ingredientName.trim().toLowerCase())
      );

      res.json({
        ok: true,
        metrics: {
          activeListingsCount: activeListings.length,
          totalAvailableKg: Math.round(
            ingredients.filter((i) => i.isActive).reduce((s, i) => s + i.availableQuantityKg, 0) * 100
          ) / 100,
          distinctIngredientsCount: distinctNames.size,
          reservedStockKg: Math.round(
            ingredients.reduce((s, i) => s + i.reservedQuantityKg, 0) * 100
          ) / 100,
          soldOutCount: ingredients.filter(
            (i) => i.stockStatus === 'Sold Out' || i.availableQuantityKg === 0
          ).length,
          incomingEnquiriesCount: requirements.filter(
            (r) => r.status === 'pending' || r.status === 'in_discussion'
          ).length,
          activeGodownsCount: godowns.filter((g) => g.isActive).length,
        },
        godowns,
        ingredients,
        requirements,
        stockLogs: rawLogs.map((log: any) => ({
          id: String(log.id),
          ingredientId: String(log.ingredient_id),
          supplierUserId: String(log.supplier_user_id),
          changeType: String(log.change_type),
          deltaKg: Number(log.delta_kg ?? 0),
          previousAvailableKg: Number(log.previous_available_kg ?? 0),
          newAvailableKg: Number(log.new_available_kg ?? 0),
          previousReservedKg: Number(log.previous_reserved_kg ?? 0),
          newReservedKg: Number(log.new_reserved_kg ?? 0),
          note: String(log.note ?? ''),
          createdAt: String(log.created_at ?? ''),
        })),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load supplier hub dashboard.' });
    }
  }
);

app.post(
  '/api/supplier-hub/ingredients',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const check = validateServerIngredientBody(req.body);
      if (!check.ok) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }

      const d = check.data;

      // Resolve or create physical godown (owned by callerId)
      let resolvedGodownId = d.godownId;
      let resolvedGodownName = d.godownName;
      let resolvedAddress = d.godownAddress;
      let resolvedCity = d.city;
      let resolvedState = d.state;
      let resolvedPostal = d.postalCode;

      if (resolvedGodownId) {
        const { data: gRow, error: gErr } = await supabaseAdmin
          .from('new_supplier_godowns')
          .select('*')
          .eq('id', resolvedGodownId)
          .maybeSingle();
        if (gErr && isSupabaseMissingTableErr(gErr)) {
          res.status(503).json(hubMigrationPendingPayload());
          return;
        }
        if (!gRow) {
          res.status(404).json({ ok: false, error: 'Selected godown not found.' });
          return;
        }
        if (String(gRow.supplier_user_id) !== callerId) {
          res.status(403).json({ ok: false, error: 'Forbidden: selected godown belongs to another supplier.' });
          return;
        }
        resolvedGodownName = String(gRow.godown_name);
        resolvedAddress = String(gRow.address);
        resolvedCity = String(gRow.city);
        resolvedState = String(gRow.state);
        resolvedPostal = String(gRow.postal_code ?? '');
      } else {
        // Reuse existing godown if same name + city, else create new godown
        const { data: existingGodowns, error: gListErr } = await supabaseAdmin
          .from('new_supplier_godowns')
          .select('*')
          .eq('supplier_user_id', callerId);
        if (gListErr && isSupabaseMissingTableErr(gListErr)) {
          res.status(503).json(hubMigrationPendingPayload());
          return;
        }
        const matched = (existingGodowns ?? []).find(
          (g: any) =>
            String(g.godown_name ?? '').trim().toLowerCase() === d.godownName.toLowerCase() &&
            String(g.city ?? '').trim().toLowerCase() === d.city.toLowerCase()
        );
        if (matched) {
          resolvedGodownId = String(matched.id);
          // Keep updated address/state if edited
          if (
            String(matched.address) !== d.godownAddress ||
            String(matched.state) !== d.state ||
            String(matched.postal_code ?? '') !== d.postalCode
          ) {
            await supabaseAdmin
              .from('new_supplier_godowns')
              .update({
                address: d.godownAddress,
                state: d.state,
                postal_code: d.postalCode,
                updated_at: new Date().toISOString(),
              })
              .eq('id', resolvedGodownId);
          }
        } else {
          const { data: newGodown, error: newGErr } = await supabaseAdmin
            .from('new_supplier_godowns')
            .insert({
              supplier_user_id: callerId,
              godown_name: d.godownName,
              address: d.godownAddress,
              city: d.city,
              state: d.state,
              postal_code: d.postalCode,
              is_active: true,
            })
            .select('*')
            .single();
          if (newGErr || !newGodown) {
            res.status(500).json({ ok: false, error: newGErr?.message || 'Unable to save godown record.' });
            return;
          }
          resolvedGodownId = String(newGodown.id);
        }
      }

      const names = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [callerId]);
      const spInfo = names.get(callerId);
      const supplierBusinessName = spInfo?.supplierName || spInfo?.fullName || 'Verified FPO Supplier';

      const { data: inserted, error: insErr } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .insert({
          supplier_user_id: callerId,
          godown_id: resolvedGodownId,
          supplier_business_name: supplierBusinessName,
          ingredient_name: d.ingredientName,
          ingredient_category: d.ingredientCategory,
          total_quantity_kg: d.availableQuantityKg,
          available_quantity_kg: d.availableQuantityKg,
          reserved_quantity_kg: 0,
          sold_quantity_kg: 0,
          quality_grade: d.qualityGrade,
          custom_quality_specs: d.customQualitySpecs,
          price_per_kg: d.pricePerKg,
          available_from_date: d.availableFromDate,
          godown_name: resolvedGodownName,
          godown_address: resolvedAddress,
          city: resolvedCity,
          state: resolvedState,
          postal_code: resolvedPostal,
          description: d.description,
          image_urls: d.imageUrls,
          stock_status: d.stockStatus,
          is_active: true,
        })
        .select('*')
        .single();

      if (insErr || !inserted) {
        if (insErr && isSupabaseMissingTableErr(insErr)) {
          res.status(503).json(hubMigrationPendingPayload());
          return;
        }
        res.status(500).json({ ok: false, error: insErr?.message || 'Unable to publish raw ingredient.' });
        return;
      }

      await supabaseAdmin.from('new_ingredient_stock_logs').insert({
        ingredient_id: inserted.id,
        supplier_user_id: callerId,
        actor_user_id: callerId,
        change_type: 'CREATED',
        delta_kg: d.availableQuantityKg,
        previous_available_kg: 0,
        new_available_kg: d.availableQuantityKg,
        previous_reserved_kg: 0,
        new_reserved_kg: 0,
        note: `Published at ${resolvedGodownName} (${resolvedCity}, ${resolvedState})`,
      });

      res.status(201).json({ ok: true, ingredient: mapHubIngredient(inserted, names) });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to publish raw ingredient.' });
    }
  }
);

app.put(
  '/api/supplier-hub/ingredients/:id',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const ingredientId = String(req.params.id ?? '').trim();

      if (!UUID_RE.test(ingredientId)) {
        res.status(400).json({ ok: false, error: 'Valid ingredient listing ID is required.' });
        return;
      }

      const { data: existing, error: exErr } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .select('*')
        .eq('id', ingredientId)
        .maybeSingle();

      if (exErr && isSupabaseMissingTableErr(exErr)) {
        res.status(503).json(hubMigrationPendingPayload());
        return;
      }
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Ingredient listing not found.' });
        return;
      }
      if (String(existing.supplier_user_id) !== callerId) {
        res.status(403).json({ ok: false, error: 'Forbidden: only the owning supplier can update this listing.' });
        return;
      }

      const check = validateServerIngredientBody(req.body);
      if (!check.ok) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }
      const d = check.data;

      let resolvedGodownId = d.godownId || String(existing.godown_id);
      if (d.godownId) {
        const { data: gRow } = await supabaseAdmin
          .from('new_supplier_godowns')
          .select('*')
          .eq('id', d.godownId)
          .maybeSingle();
        if (!gRow || String(gRow.supplier_user_id) !== callerId) {
          res.status(403).json({ ok: false, error: 'Forbidden: selected godown does not belong to you.' });
          return;
        }
        resolvedGodownId = String(gRow.id);
      }

      const prevAvail = Number(existing.available_quantity_kg ?? 0);
      const reservedQty = Number(existing.reserved_quantity_kg ?? 0);
      const soldQty = Number(existing.sold_quantity_kg ?? 0);

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .update({
          godown_id: resolvedGodownId,
          ingredient_name: d.ingredientName,
          ingredient_category: d.ingredientCategory,
          available_quantity_kg: d.availableQuantityKg,
          total_quantity_kg: Math.max(Number(existing.total_quantity_kg ?? 0), d.availableQuantityKg + reservedQty + soldQty),
          quality_grade: d.qualityGrade,
          custom_quality_specs: d.customQualitySpecs,
          price_per_kg: d.pricePerKg,
          available_from_date: d.availableFromDate,
          godown_name: d.godownName,
          godown_address: d.godownAddress,
          city: d.city,
          state: d.state,
          postal_code: d.postalCode,
          description: d.description,
          image_urls: d.imageUrls,
          stock_status: d.stockStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ingredientId)
        .eq('supplier_user_id', callerId)
        .select('*')
        .single();

      if (updErr || !updated) {
        res.status(500).json({ ok: false, error: updErr?.message || 'Unable to update ingredient listing.' });
        return;
      }

      await supabaseAdmin.from('new_ingredient_stock_logs').insert({
        ingredient_id: ingredientId,
        supplier_user_id: callerId,
        actor_user_id: callerId,
        change_type: 'EDITED',
        delta_kg: d.availableQuantityKg - prevAvail,
        previous_available_kg: prevAvail,
        new_available_kg: d.availableQuantityKg,
        previous_reserved_kg: reservedQty,
        new_reserved_kg: reservedQty,
        note: `Updated listing (${d.city}, ${d.state})`,
      });

      res.json({ ok: true, ingredient: mapHubIngredient(updated) });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update ingredient listing.' });
    }
  }
);

app.post(
  '/api/supplier-hub/ingredients/:id/stock',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const ingredientId = String(req.params.id ?? '').trim();

      if (!UUID_RE.test(ingredientId)) {
        res.status(400).json({ ok: false, error: 'Valid ingredient listing ID is required.' });
        return;
      }

      const { data: existing, error: exErr } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .select('*')
        .eq('id', ingredientId)
        .maybeSingle();

      if (exErr && isSupabaseMissingTableErr(exErr)) {
        res.status(503).json(hubMigrationPendingPayload());
        return;
      }
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Ingredient listing not found.' });
        return;
      }
      if (String(existing.supplier_user_id) !== callerId) {
        res.status(403).json({ ok: false, error: 'Forbidden: only the owning supplier may adjust stock.' });
        return;
      }

      const prevAvail = Number(existing.available_quantity_kg ?? 0);
      const reservedQty = Number(existing.reserved_quantity_kg ?? 0);
      const soldQty = Number(existing.sold_quantity_kg ?? 0);
      const nextActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : existing.is_active !== false;

      let nextAvail =
        req.body?.availableQuantityKg !== undefined
          ? Math.max(0, Math.round(Number(req.body.availableQuantityKg) * 100) / 100)
          : prevAvail;
      if (!Number.isFinite(nextAvail)) nextAvail = prevAvail;

      const requestedStatus = String(req.body?.stockStatus ?? '').trim();
      let nextStatus = ['Available', 'Reserved', 'Sold Out'].includes(requestedStatus)
        ? requestedStatus
        : nextAvail === 0
        ? 'Sold Out'
        : 'Available';

      if (nextStatus === 'Sold Out') {
        nextAvail = 0;
      }

      const changeType =
        nextActive === false && existing.is_active !== false
          ? 'DEACTIVATED'
          : nextActive === true && existing.is_active === false
          ? 'REACTIVATED'
          : nextStatus === 'Sold Out'
          ? 'SOLD_OUT'
          : nextAvail > prevAvail
          ? 'STOCK_ADDED'
          : nextAvail < prevAvail
          ? 'STOCK_REDUCED'
          : 'STOCK_SET';

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .update({
          available_quantity_kg: nextAvail,
          total_quantity_kg: Math.max(Number(existing.total_quantity_kg ?? 0), nextAvail + reservedQty + soldQty),
          stock_status: nextStatus,
          is_active: nextActive,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ingredientId)
        .eq('supplier_user_id', callerId)
        .select('*')
        .single();

      if (updErr || !updated) {
        res.status(500).json({ ok: false, error: updErr?.message || 'Unable to adjust stock.' });
        return;
      }

      await supabaseAdmin.from('new_ingredient_stock_logs').insert({
        ingredient_id: ingredientId,
        supplier_user_id: callerId,
        actor_user_id: callerId,
        change_type: changeType,
        delta_kg: nextAvail - prevAvail,
        previous_available_kg: prevAvail,
        new_available_kg: nextAvail,
        previous_reserved_kg: reservedQty,
        new_reserved_kg: reservedQty,
        note: String(req.body?.note ?? '').trim() || `Status: ${nextStatus}`,
      });

      res.json({ ok: true, ingredient: mapHubIngredient(updated) });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to adjust stock.' });
    }
  }
);

app.delete(
  '/api/supplier-hub/ingredients/:id',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const ingredientId = String(req.params.id ?? '').trim();

      if (!UUID_RE.test(ingredientId)) {
        res.status(400).json({ ok: false, error: 'Valid ingredient listing ID is required.' });
        return;
      }

      const { data: existing, error: exErr } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .select('*')
        .eq('id', ingredientId)
        .maybeSingle();

      if (exErr && isSupabaseMissingTableErr(exErr)) {
        res.status(503).json(hubMigrationPendingPayload());
        return;
      }
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Ingredient listing not found.' });
        return;
      }
      if (String(existing.supplier_user_id) !== callerId) {
        res.status(403).json({ ok: false, error: 'Forbidden: only the owning supplier can delete this listing.' });
        return;
      }

      if (Number(existing.reserved_quantity_kg ?? 0) > 0 || Number(existing.sold_quantity_kg ?? 0) > 0) {
        res.status(409).json({
          ok: false,
          error: 'Cannot delete a listing with reserved or sold quantities. Mark it Sold Out or Deactivate instead.',
        });
        return;
      }

      const [reqCheck, chatCheck] = await Promise.all([
        supabaseAdmin
          .from('new_manufacturer_requirements')
          .select('id')
          .eq('ingredient_listing_id', ingredientId)
          .limit(1),
        supabaseAdmin
          .from('new_business_conversations')
          .select('id')
          .eq('ingredient_listing_id', ingredientId)
          .limit(1),
      ]);

      if ((reqCheck.data && reqCheck.data.length > 0) || (chatCheck.data && chatCheck.data.length > 0)) {
        res.status(409).json({
          ok: false,
          error: 'Listing is linked to manufacturer enquiries or chat threads and cannot be deleted. Deactivate it instead.',
        });
        return;
      }

      const { error: delErr } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .delete()
        .eq('id', ingredientId)
        .eq('supplier_user_id', callerId);

      if (delErr) {
        res.status(500).json({ ok: false, error: delErr.message });
        return;
      }

      res.json({ ok: true, deletedId: ingredientId });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to delete listing.' });
    }
  }
);

app.get(
  '/api/supplier-hub/marketplace',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const { data: rows, error } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error && isSupabaseMissingTableErr(error)) {
        res.json({ ...hubMigrationPendingPayload(), listings: [], facets: { cities: [], states: [], categories: [] } });
        return;
      }
      if (error) {
        res.status(500).json({ ok: false, error: error.message });
        return;
      }

      const rawRows = rows ?? [];
      const supplierIds = rawRows.map((r: any) => String(r.supplier_user_id));
      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, supplierIds);
      const mapped = rawRows.map((r: any) => mapHubIngredient(r, partyMap));

      const search = String(req.query?.search ?? '').trim().toLowerCase();
      const category = String(req.query?.category ?? '').trim().toLowerCase();
      const qualityGrade = String(req.query?.qualityGrade ?? '').trim().toLowerCase();
      const city = String(req.query?.city ?? '').trim().toLowerCase();
      const state = String(req.query?.state ?? '').trim().toLowerCase();
      const minAvail = req.query?.minAvailableKg ? Number(req.query.minAvailableKg) : 0;
      const maxPrice = req.query?.maxPricePerKg ? Number(req.query.maxPricePerKg) : null;
      const sortBy = String(req.query?.sortBy ?? 'newest').trim();
      const includeSoldOut = String(req.query?.includeSoldOut ?? 'true') !== 'false';

      const filtered = mapped
        .filter((item) => {
          if (!includeSoldOut && (item.stockStatus === 'Sold Out' || item.availableQuantityKg <= 0)) return false;
          if (search) {
            const hay = `${item.ingredientName} ${item.ingredientCategory} ${item.supplierBusinessName} ${item.godownName} ${item.city} ${item.state}`.toLowerCase();
            if (!hay.includes(search)) return false;
          }
          if (category && category !== 'all' && item.ingredientCategory.toLowerCase() !== category) return false;
          if (qualityGrade && qualityGrade !== 'all' && !item.qualityGrade.toLowerCase().includes(qualityGrade)) return false;
          if (minAvail > 0 && item.availableQuantityKg < minAvail) return false;
          if (city && !item.city.toLowerCase().includes(city)) return false;
          if (state && !item.state.toLowerCase().includes(state)) return false;
          if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice > 0) {
            if (item.pricePerKg !== null && item.pricePerKg > maxPrice) return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (sortBy === 'lowest_price') {
            const aP = a.pricePerKg ?? Number.MAX_SAFE_INTEGER;
            const bP = b.pricePerKg ?? Number.MAX_SAFE_INTEGER;
            if (aP !== bP) return aP - bP;
          } else if (sortBy === 'highest_stock') {
            if (b.availableQuantityKg !== a.availableQuantityKg) return b.availableQuantityKg - a.availableQuantityKg;
          }
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        });

      const cities = Array.from(new Set(mapped.map((m) => m.city).filter(Boolean))).sort();
      const states = Array.from(new Set(mapped.map((m) => m.state).filter(Boolean))).sort();
      const categories = Array.from(new Set(mapped.map((m) => m.ingredientCategory).filter(Boolean))).sort();

      res.json({
        ok: true,
        listings: filtered,
        facets: { cities, states, categories },
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load Supplier Hub marketplace.' });
    }
  }
);

app.get(
  '/api/supplier-hub/listings/:id',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const listingId = String(req.params.id ?? '').trim();

      if (!UUID_RE.test(listingId)) {
        res.status(400).json({ ok: false, error: 'Valid listing ID is required.' });
        return;
      }

      const { data: row, error } = await supabaseAdmin
        .from('new_supplier_ingredients')
        .select('*')
        .eq('id', listingId)
        .maybeSingle();

      if (error && isSupabaseMissingTableErr(error)) {
        res.json(hubMigrationPendingPayload());
        return;
      }
      if (!row) {
        res.status(404).json({ ok: false, error: 'Ingredient listing not found.' });
        return;
      }
      if (row.is_active === false && String(row.supplier_user_id) !== callerId) {
        res.status(404).json({ ok: false, error: 'Ingredient listing is not active.' });
        return;
      }

      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        String(row.supplier_user_id),
      ]);
      res.json({ ok: true, listing: mapHubIngredient(row, partyMap) });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load ingredient listing.' });
    }
  }
);

app.get(
  '/api/supplier-hub/manufacturer/requirements',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const { data: rows, error } = await supabaseAdmin
        .from('new_manufacturer_requirements')
        .select('*')
        .eq('manufacturer_user_id', callerId)
        .order('created_at', { ascending: false });

      if (error && isSupabaseMissingTableErr(error)) {
        res.json({ ...hubMigrationPendingPayload(), requirements: [] });
        return;
      }
      if (error) {
        res.status(500).json({ ok: false, error: error.message });
        return;
      }

      const rawRows = rows ?? [];
      const supplierIds = rawRows.map((r: any) => String(r.supplier_user_id));
      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [callerId, ...supplierIds]);

      const requirements = rawRows.map((r: any) => {
        const mapped = mapHubRequirement(r, partyMap);
        const sp = partyMap.get(mapped.supplierUserId);
        return {
          ...mapped,
          supplierBusinessName: sp?.supplierName || sp?.fullName || 'Supplier Partner',
        };
      });

      res.json({ ok: true, requirements });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load ingredient requirements.' });
    }
  }
);

async function resolveProcurementActorContext(
  supabaseAdmin: SupabaseClient,
  userId: string
): Promise<{
  isManufacturer: boolean;
  isSupplier: boolean;
  isAdmin: boolean;
  manufacturerProfileId: string | null;
  supplierProfileId: string | null;
}> {
  const [mpRes, spRes, cpRes, rolesRes, godownRes] = await Promise.all([
    supabaseAdmin.from('manufacturer_profiles').select('id, status').eq('id', userId).maybeSingle(),
    supabaseAdmin.from('supplier_profiles').select('id, verification_status').eq('id', userId).maybeSingle(),
    supabaseAdmin.from('customer_profiles').select('id, role').eq('id', userId).maybeSingle(),
    supabaseAdmin.from('platform_user_roles').select('role_id').eq('user_id', userId),
    supabaseAdmin.from('new_supplier_godowns').select('id').eq('supplier_user_id', userId).limit(1),
  ]);

  const roleIds = new Set<string>((rolesRes.data ?? []).map((r: any) => String(r.role_id || '').toLowerCase()));
  const cpRole = String(cpRes.data?.role || '').toLowerCase();
  const isAdmin =
    roleIds.has('admin') ||
    roleIds.has('super_admin') ||
    cpRole === 'admin' ||
    cpRole === 'super_admin';

  const mpId = mpRes.data?.id ? String(mpRes.data.id) : null;
  const spId = spRes.data?.id ? String(spRes.data.id) : null;
  const mpStatus = String(mpRes.data?.status || '');
  const isManufacturer =
    isAdmin ||
    (mpId !== null && mpStatus !== 'Rejected') ||
    roleIds.has('manufacturer') ||
    cpRole === 'manufacturer';

  const isSupplier =
    isAdmin ||
    spId !== null ||
    roleIds.has('supplier') ||
    cpRole === 'supplier' ||
    (Array.isArray(godownRes.data) && godownRes.data.length > 0);

  return {
    isManufacturer,
    isSupplier,
    isAdmin,
    manufacturerProfileId: mpId,
    supplierProfileId: spId,
  };
}

function mapPurchaseOrderToClient(
  po: any,
  partyMap?: Map<string, { supplierName: string; manufacturerName: string; fullName: string }>,
  receipts?: any[]
) {
  const mfgId = String(po.manufacturer_id ?? '');
  const supId = String(po.supplier_user_id ?? po.fpo_id ?? '');
  const mfgInfo = partyMap?.get(mfgId);
  const supInfo = partyMap?.get(supId);
  const orderedQty = Number(po.accepted_quantity_ordered ?? po.quantity_ordered ?? po.quantity ?? 0);
  const receivedQty = Number(po.quantity_received ?? po.received_quantity ?? 0);
  const acceptedQty = Number(po.quantity_accepted ?? po.accepted_quantity ?? 0);
  const rejectedQty = Number(po.quantity_rejected ?? po.rejected_quantity ?? 0);
  const remainingPendingQty = Math.max(0, Math.round((orderedQty - receivedQty) * 1000) / 1000);
  const status = String(po.status ?? 'CONFIRMED').toUpperCase();
  const modeInfo = resolveReceivingActionMode({
    hasPurchaseOrder: true,
    poStatus: status,
  });

  return {
    id: String(po.id),
    manufacturerId: mfgId,
    manufacturerProfileId: po.manufacturer_profile_id ? String(po.manufacturer_profile_id) : null,
    manufacturerName:
      String(po.manufacturer_name ?? '').trim() ||
      mfgInfo?.manufacturerName ||
      mfgInfo?.fullName ||
      'Manufacturer Partner',
    supplierUserId: supId,
    supplierProfileId: po.supplier_profile_id ? String(po.supplier_profile_id) : null,
    fpoId: supId,
    fpoName:
      String(po.fpo_name ?? '').trim() ||
      supInfo?.supplierName ||
      supInfo?.fullName ||
      'Verified Supplier',
    requestId: po.request_id ? String(po.request_id) : (po.source_requirement_id ? String(po.source_requirement_id) : null),
    sourceType: String(po.source_type ?? 'hub_requirement'),
    sourceRequirementId: po.source_requirement_id ? String(po.source_requirement_id) : (po.request_id ? String(po.request_id) : null),
    ingredientName: String(po.ingredient_name ?? po.raw_material ?? ''),
    qualityGrade: String(po.quality_grade ?? 'Grade A'),
    lotId: String(po.lot_id ?? ''),
    deliveryAddress: String(po.delivery_address ?? ''),
    paymentTerms: String(po.payment_terms ?? 'Net 30'),
    storageLocation: String(po.storage_location ?? 'Main Raw Material Store'),
    quantityOrdered: orderedQty,
    acceptedQuantityOrdered: orderedQty,
    quantityReceived: receivedQty,
    quantityAccepted: acceptedQty,
    quantityRejected: rejectedQty,
    remainingPendingQuantity: remainingPendingQty,
    unit: String(po.unit ?? 'kg'),
    agreedPricePerUnit: Number(po.agreed_price_per_unit ?? po.price_per_unit ?? 0),
    totalValue: Number(po.total_value ?? 0),
    status,
    receivingMode: modeInfo.mode,
    receivingStatusLabel: modeInfo.statusLabel,
    canInspectAndReceive: modeInfo.canInspectAndReceive,
    canConfirmArrival: modeInfo.canConfirmArrival,
    canConfirmPo: false,
    hasPurchaseOrder: true,
    dispatchVehicleRef: po.dispatch_vehicle_ref ? String(po.dispatch_vehicle_ref) : null,
    dispatchNotes: po.dispatch_notes ? String(po.dispatch_notes) : null,
    dispatchedAt: po.dispatched_at ? String(po.dispatched_at) : null,
    deliveredAt: po.delivered_at ? String(po.delivered_at) : null,
    expectedDeliveryDate: String(po.expected_delivery_date ?? po.delivery_by ?? '') || null,
    createdAt: String(po.created_at ?? ''),
    updatedAt: String(po.updated_at ?? po.created_at ?? ''),
    receipts: (receipts ?? []).map((r: any) => ({
      id: String(r.id),
      purchaseOrderId: String(r.purchase_order_id),
      receivedQuantity: Number(r.received_quantity ?? 0),
      acceptedQuantity: Number(r.accepted_quantity ?? 0),
      rejectedQuantity: Number(r.rejected_quantity ?? 0),
      remainingPendingQuantity: Number(r.remaining_pending_quantity ?? 0),
      inspectionStatus: String(r.inspection_status ?? r.quality_inspection_status ?? 'ACCEPTED'),
      rejectionReason: r.rejection_reason ? String(r.rejection_reason) : null,
      inspectionNotes: r.inspection_notes ? String(r.inspection_notes) : '',
      inspectorName: String(r.inspector_name ?? r.received_by ?? 'Quality Inspector'),
      receivedAt: String(r.received_at ?? r.receipt_date ?? r.created_at ?? ''),
    })),
  };
}

async function createOrGetPurchaseOrderForHubRequirement(
  supabaseAdmin: SupabaseClient,
  userClient: SupabaseClient | null | undefined,
  callerId: string,
  reqRow: any
): Promise<{ ok: true; alreadyExisted: boolean; purchaseOrder: any } | { ok: false; status: number; error: string }> {
  const mfgId = String(reqRow.manufacturer_user_id);
  const supId = String(reqRow.supplier_user_id);
  if (callerId !== mfgId && callerId !== supId) {
    return { ok: false, status: 403, error: 'Forbidden: you are not a participant of this requirement.' };
  }
  const reqStatus = String(reqRow.status ?? '').toLowerCase();
  if (reqStatus !== 'confirmed' && reqStatus !== 'fulfilled') {
    return {
      ok: false,
      status: 400,
      error: 'A Purchase Order can only be created after the selected Supplier accepts the requirement.',
    };
  }

  // 1. Try atomic PostgreSQL RPC first if migration has been executed
  if (userClient) {
    const rpcRes = await userClient.rpc('new_create_or_get_po_from_requirement', {
      p_requirement_id: reqRow.id,
    });
    if (!rpcRes.error && rpcRes.data && (rpcRes.data as any).purchase_order) {
      const data = rpcRes.data as any;
      return {
        ok: true,
        alreadyExisted: Boolean(data.already_existed),
        purchaseOrder: data.purchase_order,
      };
    }
  }

  // 2. Check for existing active PO to guarantee no duplicates
  const { data: existingList } = await supabaseAdmin
    .from('purchase_orders')
    .select('*')
    .eq('request_id', String(reqRow.id))
    .not('status', 'in', '("CANCELLED","REJECTED")')
    .limit(1);

  if (existingList && existingList.length > 0) {
    return { ok: true, alreadyExisted: true, purchaseOrder: existingList[0] };
  }

  // 3. Resolve authoritative parties & listing price
  const [listingRes, partyMap, mfgCtx, supCtx] = await Promise.all([
    supabaseAdmin
      .from('new_supplier_ingredients')
      .select('price_per_kg, supplier_business_name')
      .eq('id', reqRow.ingredient_listing_id)
      .maybeSingle(),
    resolvePartyDisplayNames(supabaseAdmin, userClient, callerId, [mfgId, supId]),
    resolveProcurementActorContext(supabaseAdmin, mfgId),
    resolveProcurementActorContext(supabaseAdmin, supId),
  ]);

  const supInfo = partyMap.get(supId);
  const mfgInfo = partyMap.get(mfgId);
  const supName =
    supInfo?.supplierName ||
    String(listingRes.data?.supplier_business_name ?? '').trim() ||
    supInfo?.fullName ||
    'Verified Supplier';
  const mfgName =
    mfgInfo?.manufacturerName ||
    String(reqRow.manufacturer_business_name ?? '').trim() ||
    mfgInfo?.fullName ||
    'Manufacturer Partner';

  const unitPrice = Number(listingRes.data?.price_per_kg ?? 0);
  const qty = Number(reqRow.accepted_quantity_kg ?? reqRow.required_quantity_kg ?? 0);
  const totalValue = Math.round(qty * unitPrice * 100) / 100;
  const poId = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const lotCode = `LOT-${String(reqRow.ingredient_name || 'RAW')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const expectedDateStr = String(
    reqRow.proposed_delivery_date || reqRow.desired_delivery_date || new Date().toISOString().slice(0, 10)
  );
  const poStatus = reqStatus === 'fulfilled' ? 'DISPATCHED' : 'CONFIRMED';

  // Variant B (new_phase1_receiving_migration)
  const variantBPayload: Record<string, any> = {
    id: poId,
    manufacturer_id: mfgId,
    fpo_id: supId,
    fpo_name: supName,
    request_id: String(reqRow.id),
    ingredient_name: String(reqRow.ingredient_name),
    quality_grade: String(reqRow.required_quality_grade || 'Grade A'),
    quantity_ordered: qty,
    quantity_received: 0,
    quantity_accepted: 0,
    quantity_rejected: 0,
    unit: 'kg',
    agreed_price_per_unit: unitPrice,
    total_value: totalValue,
    status: poStatus,
  };

  // Variant A (new_fix_customer_orders_and_purchase_orders)
  const variantAPayload: Record<string, any> = {
    id: poId,
    manufacturer_id: mfgId,
    manufacturer_name: mfgName,
    fpo_id: supId,
    fpo_name: supName,
    request_id: String(reqRow.id),
    ingredient_id: reqRow.ingredient_listing_id || null,
    raw_material: String(reqRow.ingredient_name),
    quality_grade: String(reqRow.required_quality_grade || 'Grade A'),
    lot_id: lotCode,
    quantity: qty,
    unit: 'kg',
    price_per_unit: unitPrice,
    delivery_charge: 0,
    total_value: totalValue,
    delivery_by: expectedDateStr,
    delivery_address: String(reqRow.manufacturer_delivery_location || 'Plant Warehouse'),
    payment_terms: 'Net 30',
    status: poStatus,
    received_quantity: 0,
    accepted_quantity: 0,
    rejected_quantity: 0,
    material_receiving_status: 'Awaiting Inspection',
  };

  // Unified post-migration payload (populates BOTH variant columns + profile/source FKs)
  const unifiedPayload: Record<string, any> = {
    ...variantAPayload,
    ...variantBPayload,
    manufacturer_profile_id: mfgCtx.manufacturerProfileId,
    supplier_user_id: supId,
    supplier_profile_id: supCtx.supplierProfileId,
    source_type: 'hub_requirement',
    source_requirement_id: String(reqRow.id),
    accepted_quantity_ordered: qty,
    expected_delivery_date: expectedDateStr,
  };

  let insertRes = await supabaseAdmin.from('purchase_orders').insert(unifiedPayload).select('*').single();

  if (insertRes.error && isHubMissingColumnErr(insertRes.error)) {
    insertRes = await supabaseAdmin.from('purchase_orders').insert(variantAPayload).select('*').single();
  }
  if (insertRes.error && isHubMissingColumnErr(insertRes.error)) {
    insertRes = await supabaseAdmin.from('purchase_orders').insert(variantBPayload).select('*').single();
  }

  // Handle legacy FK constraint if migration hasn't replaced purchase_orders_fpo_id_fkey or request_id_fkey yet
  if (insertRes.error && String(insertRes.error.code || '') === '23503') {
    const errMsg = String(insertRes.error.message || '');
    if (errMsg.includes('fpo_id') && !supCtx.supplierProfileId) {
      await supabaseAdmin.from('supplier_profiles').upsert(
        {
          id: supId,
          org_name: supName,
          supplier_type: 'Registered Supplier',
          contact_person: supInfo?.fullName || supName,
          verification_status: 'Pending',
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
    }
    const retryA = { ...variantAPayload, ...(errMsg.includes('request_id') ? { request_id: null } : {}) };
    const retryB = { ...variantBPayload, ...(errMsg.includes('request_id') ? { request_id: null } : {}) };
    insertRes = await supabaseAdmin.from('purchase_orders').insert(retryA).select('*').single();
    if (insertRes.error && isHubMissingColumnErr(insertRes.error)) {
      insertRes = await supabaseAdmin.from('purchase_orders').insert(retryB).select('*').single();
    }
  }

  if (insertRes.error || !insertRes.data) {
    // Re-check for race condition duplicate
    const { data: raceRow } = await supabaseAdmin
      .from('purchase_orders')
      .select('*')
      .eq('request_id', String(reqRow.id))
      .not('status', 'in', '("CANCELLED","REJECTED")')
      .maybeSingle();
    if (raceRow) {
      return { ok: true, alreadyExisted: true, purchaseOrder: raceRow };
    }
    return {
      ok: false,
      status: 500,
      error: insertRes.error?.message || 'Unable to create Purchase Order from requirement.',
    };
  }

  // Link PO ID back on requirement if column exists
  await supabaseAdmin
    .from('new_manufacturer_requirements')
    .update({ purchase_order_id: String(insertRes.data.id), updated_at: new Date().toISOString() })
    .eq('id', reqRow.id);

  // Notify selected Supplier privately
  await supabaseAdmin.from('notifications').upsert(
    {
      id: `po-created-${insertRes.data.id}`,
      user_id: supId,
      role: 'supplier',
      icon: 'document-text-outline',
      title: `Purchase Order Confirmed: ${insertRes.data.id}`,
      body: `${mfgName} confirmed PO ${insertRes.data.id} for ${qty} kg ${reqRow.ingredient_name}. Prepare dispatch.`,
      time_label: 'Just now',
      target_route: '/supplier/(tabs)/deliveries',
      unread: true,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );

  // Auto-provision independent delivery tracking shipment for this Purchase Order
  await ensureDeliveryShipmentForPurchaseOrder(
    supabaseAdmin,
    userClient,
    callerId,
    insertRes.data,
    partyMap
  );

  return { ok: true, alreadyExisted: false, purchaseOrder: insertRes.data };
}

app.post(
  '/api/supplier-hub/requirements',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const body = req.body ?? {};

      const listingId = String(body.ingredientListingId ?? '').trim();
      const requestedSupplierId = String(body.selectedSupplierUserId ?? body.supplierUserId ?? '').trim();
      const qty = Number(body.requiredQuantityKg);
      const desiredPurchaseDate = String(body.desiredPurchaseDate ?? '').trim();
      const desiredDeliveryDate = String(body.desiredDeliveryDate ?? '').trim();
      const requiredQualityGrade = String(body.requiredQualityGrade ?? '').trim();
      const deliveryLocation = String(body.manufacturerDeliveryLocation ?? '').trim();
      const additionalRequirements = String(body.additionalRequirements ?? '').trim();

      if (!UUID_RE.test(listingId)) {
        res.status(400).json({ ok: false, error: 'Valid ingredient listing ID is required.' });
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        res.status(400).json({ ok: false, error: 'Required Quantity (KG) must be greater than zero.' });
        return;
      }
      if (!HUB_ISO_DATE_RE.test(desiredPurchaseDate) || !HUB_ISO_DATE_RE.test(desiredDeliveryDate)) {
        res.status(400).json({ ok: false, error: 'Desired Purchase Date and Delivery Date must be YYYY-MM-DD.' });
        return;
      }
      if (desiredDeliveryDate < desiredPurchaseDate) {
        res.status(400).json({ ok: false, error: 'Desired Delivery Date cannot be earlier than Purchase Date.' });
        return;
      }
      if (deliveryLocation.length < 3) {
        res.status(400).json({ ok: false, error: 'Manufacturer Delivery Location is required.' });
        return;
      }

      const [callerCtx, listingRes] = await Promise.all([
        resolveProcurementActorContext(supabaseAdmin, callerId),
        supabaseAdmin.from('new_supplier_ingredients').select('*').eq('id', listingId).maybeSingle(),
      ]);

      if (listingRes.error && isSupabaseMissingTableErr(listingRes.error)) {
        res.status(503).json(hubMigrationPendingPayload());
        return;
      }
      const listing = listingRes.data;
      if (!listing) {
        res.status(404).json({ ok: false, error: 'Ingredient listing not found.' });
        return;
      }

      const targetSupplierUserId = String(listing.supplier_user_id);
      if (requestedSupplierId && requestedSupplierId !== targetSupplierUserId) {
        res.status(400).json({
          ok: false,
          error: 'Selected Supplier does not match the owner of the chosen ingredient listing.',
        });
        return;
      }

      const availableQty = Number(listing.available_quantity_kg ?? 0);
      const soldQty = Number(listing.sold_quantity_kg ?? 0);
      const stockLeft = Math.max(0, Math.round((availableQty - soldQty) * 100) / 100);
      const isLiquidCat = String(listing.ingredient_category ?? '').toLowerCase().includes('oil');
      const unitLabel = isLiquidCat ? 'L' : 'kg';

      if (
        listing.is_active === false ||
        listing.stock_status === 'Sold Out' ||
        stockLeft <= 0
      ) {
        res.status(409).json({
          ok: false,
          error: 'This listing is currently Sold Out or has no stock left and cannot accept procurement requests.',
        });
        return;
      }

      const supplierCtx = await resolveProcurementActorContext(supabaseAdmin, targetSupplierUserId);
      const routingCheck = validatePrivateRequestRouting({
        callerUserId: callerId,
        selectedSupplierUserId: targetSupplierUserId,
        callerIsManufacturer: callerCtx.isManufacturer,
        supplierExists: true,
        requiredQuantityKg: qty,
        availableQuantityKg: stockLeft,
        unitLabel,
      });
      if (!routingCheck.ok) {
        res.status(callerCtx.isManufacturer ? 400 : 403).json({ ok: false, error: routingCheck.error });
        return;
      }

      const names = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        callerId,
        targetSupplierUserId,
      ]);
      const mfgInfo = names.get(callerId);
      const mfgBusinessName =
        mfgInfo?.manufacturerName || mfgInfo?.fullName || 'Manufacturer Partner';

      const baseInsert = {
        manufacturer_user_id: callerId,
        manufacturer_business_name: mfgBusinessName,
        supplier_user_id: targetSupplierUserId,
        ingredient_listing_id: listing.id,
        ingredient_name: listing.ingredient_name,
        required_quantity_kg: Math.round(qty * 100) / 100,
        required_quality_grade: requiredQualityGrade || String(listing.quality_grade),
        desired_purchase_date: desiredPurchaseDate,
        desired_delivery_date: desiredDeliveryDate,
        manufacturer_delivery_location: deliveryLocation,
        additional_requirements: additionalRequirements,
        godown_name: String(listing.godown_name),
        supplier_city: String(listing.city),
        supplier_state: String(listing.state),
        status: 'pending',
      };

      const extendedInsert = {
        ...baseInsert,
        manufacturer_profile_id: callerCtx.manufacturerProfileId,
        supplier_profile_id: supplierCtx.supplierProfileId,
      };

      // IMPORTANT: Submitting an enquiry does NOT deduct or reserve supplier stock!
      let insRes = await supabaseAdmin
        .from('new_manufacturer_requirements')
        .insert(extendedInsert)
        .select('*')
        .single();

      if (insRes.error && isHubMissingColumnErr(insRes.error)) {
        insRes = await supabaseAdmin
          .from('new_manufacturer_requirements')
          .insert(baseInsert)
          .select('*')
          .single();
      }

      if (insRes.error || !insRes.data) {
        res.status(400).json({ ok: false, error: insRes.error?.message || 'Unable to submit ingredient requirement.' });
        return;
      }

      // Notify ONLY the selected supplier privately
      await supabaseAdmin.from('notifications').upsert(
        {
          id: `hub-req-${insRes.data.id}`,
          user_id: targetSupplierUserId,
          role: 'supplier',
          icon: 'cart-outline',
          title: `New Ingredient Request: ${listing.ingredient_name}`,
          body: `${mfgBusinessName} requested ${qty} kg from ${listing.godown_name} (${listing.city}, ${listing.state}).`,
          time_label: 'Just now',
          target_route: '/supplier/newSupplierHubDashboard',
          unread: true,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

      res.status(201).json({
        ok: true,
        requirement: mapHubRequirement(insRes.data, names),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to submit ingredient requirement.' });
    }
  }
);

app.post(
  '/api/supplier-hub/requirements/:id/respond',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const reqId = String(req.params.id ?? '').trim();
      const action = String(req.body?.action ?? '').trim().toLowerCase();
      const note = String(req.body?.note ?? '').trim();
      const acceptedQuantityRaw = req.body?.acceptedQuantityKg;
      const proposedDeliveryDateRaw = String(req.body?.proposedDeliveryDate ?? '').trim();

      if (!UUID_RE.test(reqId)) {
        res.status(400).json({ ok: false, error: 'Valid requirement ID is required.' });
        return;
      }
      if (!['confirm', 'reject', 'fulfill', 'cancel', 'in_discussion'].includes(action)) {
        res.status(400).json({ ok: false, error: 'Valid action required.' });
        return;
      }

      const { data: reqRow, error: reqErr } = await supabaseAdmin
        .from('new_manufacturer_requirements')
        .select('*')
        .eq('id', reqId)
        .maybeSingle();

      if (reqErr && isSupabaseMissingTableErr(reqErr)) {
        res.status(503).json(hubMigrationPendingPayload());
        return;
      }
      if (!reqRow) {
        res.status(404).json({ ok: false, error: 'Ingredient requirement not found.' });
        return;
      }

      const isSupplierOwner = String(reqRow.supplier_user_id) === callerId;
      const isMfgOwner = String(reqRow.manufacturer_user_id) === callerId;

      if (action === 'cancel') {
        if (!isMfgOwner) {
          res.status(403).json({ ok: false, error: 'Only the requesting manufacturer can cancel this request.' });
          return;
        }
        if (reqRow.status === 'fulfilled') {
          res.status(400).json({ ok: false, error: 'Fulfilled requirements cannot be cancelled.' });
          return;
        }
        const { data: updated, error: updErr } = await supabaseAdmin
          .from('new_manufacturer_requirements')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('id', reqId)
          .select('*')
          .single();
        if (updErr) {
          res.status(500).json({ ok: false, error: updErr.message });
          return;
        }
        res.json({ ok: true, requirement: mapHubRequirement(updated) });
        return;
      }

      if (!isSupplierOwner) {
        res.status(403).json({
          ok: false,
          error: 'Forbidden: only the selected recipient supplier may respond to this private requirement.',
        });
        return;
      }

      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        String(reqRow.manufacturer_user_id),
        String(reqRow.supplier_user_id),
      ]);
      const supInfo = partyMap.get(String(reqRow.supplier_user_id));
      const supDisplayName = supInfo?.supplierName || supInfo?.fullName || 'Selected Supplier';

      if (action === 'in_discussion') {
        const { data: updated } = await supabaseAdmin
          .from('new_manufacturer_requirements')
          .update({
            status: 'in_discussion',
            supplier_response_note: note || reqRow.supplier_response_note,
            updated_at: new Date().toISOString(),
          })
          .eq('id', reqId)
          .select('*')
          .single();
        res.json({ ok: true, requirement: mapHubRequirement(updated, partyMap) });
        return;
      }

      const acceptedQty =
        acceptedQuantityRaw != null && String(acceptedQuantityRaw).trim() !== ''
          ? Number(acceptedQuantityRaw)
          : Number(reqRow.required_quantity_kg);
      if (!Number.isFinite(acceptedQty) || acceptedQty <= 0) {
        res.status(400).json({ ok: false, error: 'Accepted quantity must be greater than zero.' });
        return;
      }
      const proposedDate = HUB_ISO_DATE_RE.test(proposedDeliveryDateRaw) ? proposedDeliveryDateRaw : null;
      const nowIso = new Date().toISOString();

      // Use atomic RPC via caller's JWT when possible; fallback to guarded conditional update
      let updatedReqRow: any = null;
      let updatedIngRow: any = null;

      if (req.userClient && acceptedQty === Number(reqRow.required_quantity_kg)) {
        const rpcRes = await req.userClient.rpc('new_confirm_requirement_and_reserve_stock', {
          p_requirement_id: reqId,
          p_action: action,
          p_supplier_note: note,
        });
        if (!rpcRes.error && rpcRes.data) {
          const payload = rpcRes.data as any;
          updatedReqRow = payload.requirement ?? null;
          updatedIngRow = payload.ingredient ?? null;
        } else if (
          rpcRes.error &&
          !isSupabaseMissingTableErr(rpcRes.error) &&
          !String(rpcRes.error.message).includes('function')
        ) {
          res.status(400).json({ ok: false, error: rpcRes.error.message });
          return;
        }
      }

      if (!updatedReqRow) {
        const { data: listing } = await supabaseAdmin
          .from('new_supplier_ingredients')
          .select('*')
          .eq('id', reqRow.ingredient_listing_id)
          .maybeSingle();

        if (!listing) {
          res.status(404).json({ ok: false, error: 'Linked ingredient listing not found.' });
          return;
        }

        const reqQty = Math.round(acceptedQty * 100) / 100;
        const prevAvail = Number(listing.available_quantity_kg);
        const prevRes = Number(listing.reserved_quantity_kg);
        const prevSold = Number(listing.sold_quantity_kg ?? 0);

        if (action === 'confirm') {
          if (String(reqRow.status) === 'confirmed') {
            updatedReqRow = reqRow;
            updatedIngRow = listing;
          } else {
            if (prevAvail < reqQty) {
              res.status(409).json({
                ok: false,
                error: `Insufficient available stock (${prevAvail} kg available vs ${reqQty} kg requested).`,
              });
              return;
            }
            const nextAvail = Math.round((prevAvail - reqQty) * 100) / 100;
            const nextRes = Math.round((prevRes + reqQty) * 100) / 100;
            const nextStatus = nextAvail === 0 ? 'Reserved' : 'Available';

            const { data: updIng, error: ingErr } = await supabaseAdmin
              .from('new_supplier_ingredients')
              .update({
                available_quantity_kg: nextAvail,
                reserved_quantity_kg: nextRes,
                stock_status: nextStatus,
                updated_at: nowIso,
              })
              .eq('id', listing.id)
              .gte('available_quantity_kg', reqQty)
              .select('*')
              .single();

            if (ingErr || !updIng) {
              res.status(409).json({
                ok: false,
                error: ingErr?.message || 'Stock reservation failed due to concurrent update.',
              });
              return;
            }
            updatedIngRow = updIng;

            const baseReqPatch = {
              status: 'confirmed',
              supplier_response_note: note,
              stock_reserved_at: nowIso,
              updated_at: nowIso,
            };
            const extReqPatch = {
              ...baseReqPatch,
              accepted_quantity_kg: reqQty,
              proposed_delivery_date: proposedDate,
              responded_by_supplier_id: callerId,
              accepted_at: nowIso,
            };
            let updReqRes = await supabaseAdmin
              .from('new_manufacturer_requirements')
              .update(extReqPatch)
              .eq('id', reqId)
              .select('*')
              .single();
            if (updReqRes.error && isHubMissingColumnErr(updReqRes.error)) {
              updReqRes = await supabaseAdmin
                .from('new_manufacturer_requirements')
                .update(baseReqPatch)
                .eq('id', reqId)
                .select('*')
                .single();
            }
            updatedReqRow = updReqRes.data;

            await supabaseAdmin.from('new_ingredient_stock_logs').insert({
              ingredient_id: listing.id,
              supplier_user_id: callerId,
              actor_user_id: callerId,
              change_type: 'ENQUIRY_CONFIRMED_RESERVED',
              delta_kg: -reqQty,
              previous_available_kg: prevAvail,
              new_available_kg: nextAvail,
              previous_reserved_kg: prevRes,
              new_reserved_kg: nextRes,
              reference_requirement_id: reqId,
              note: note || 'Confirmed manufacturer requirement and reserved stock',
            });
          }
        } else if (action === 'reject') {
          const baseReject = {
            status: 'rejected',
            supplier_response_note: note,
            updated_at: nowIso,
          };
          let updReqRes = await supabaseAdmin
            .from('new_manufacturer_requirements')
            .update({ ...baseReject, responded_by_supplier_id: callerId })
            .eq('id', reqId)
            .select('*')
            .single();
          if (updReqRes.error && isHubMissingColumnErr(updReqRes.error)) {
            updReqRes = await supabaseAdmin
              .from('new_manufacturer_requirements')
              .update(baseReject)
              .eq('id', reqId)
              .select('*')
              .single();
          }
          updatedReqRow = updReqRes.data;
        } else {
          // action === 'fulfill'
          const nextRes = Math.max(0, Math.round((prevRes - reqQty) * 100) / 100);
          const nextSold = Math.round((prevSold + reqQty) * 100) / 100;
          const nextStatus =
            prevAvail === 0 && nextRes === 0 ? 'Sold Out' : prevAvail === 0 ? 'Reserved' : 'Available';

          const { data: updIng } = await supabaseAdmin
            .from('new_supplier_ingredients')
            .update({
              reserved_quantity_kg: nextRes,
              sold_quantity_kg: nextSold,
              stock_status: nextStatus,
              updated_at: nowIso,
            })
            .eq('id', listing.id)
            .select('*')
            .single();
          updatedIngRow = updIng;

          const { data: updReq } = await supabaseAdmin
            .from('new_manufacturer_requirements')
            .update({
              status: 'fulfilled',
              supplier_response_note: note,
              updated_at: nowIso,
            })
            .eq('id', reqId)
            .select('*')
            .single();
          updatedReqRow = updReq;
        }
      } else if (action === 'confirm') {
        // Persist extra acceptance metadata columns when RPC returned base row
        const extMeta: Record<string, any> = {
          accepted_quantity_kg: acceptedQty,
          responded_by_supplier_id: callerId,
          accepted_at: nowIso,
        };
        if (proposedDate) extMeta.proposed_delivery_date = proposedDate;
        const metaRes = await supabaseAdmin
          .from('new_manufacturer_requirements')
          .update(extMeta)
          .eq('id', reqId)
          .select('*')
          .maybeSingle();
        if (!metaRes.error && metaRes.data) {
          updatedReqRow = metaRes.data;
        }
      }

      // If supplier marked fulfilled and a PO exists, synchronize PO dispatch status automatically
      let syncedPo: any = null;
      if (action === 'fulfill' && updatedReqRow) {
        const { data: linkedPo } = await supabaseAdmin
          .from('purchase_orders')
          .select('*')
          .eq('request_id', reqId)
          .not('status', 'in', '("CANCELLED","REJECTED","RECEIVED","COMPLETED")')
          .maybeSingle();
        if (linkedPo && ['ACCEPTED', 'CONFIRMED', 'PREPARING'].includes(String(linkedPo.status).toUpperCase())) {
          const dispRes = await supabaseAdmin
            .from('purchase_orders')
            .update({ status: 'DISPATCHED', updated_at: nowIso })
            .eq('id', linkedPo.id)
            .select('*')
            .maybeSingle();
          syncedPo = dispRes.data ?? linkedPo;
        }
      }

      // Notify ONLY the requesting Manufacturer privately
      if (updatedReqRow) {
        const notifTitle =
          action === 'confirm'
            ? `Supplier Accepted: ${reqRow.ingredient_name}`
            : action === 'reject'
            ? `Supplier Declined: ${reqRow.ingredient_name}`
            : `Order Dispatched: ${reqRow.ingredient_name}`;
        const notifBody =
          action === 'confirm'
            ? `${supDisplayName} accepted ${acceptedQty} kg ${reqRow.ingredient_name}. Review in Purchase Orders or Material Receiving.`
            : action === 'reject'
            ? `${supDisplayName} could not fulfill ${reqRow.ingredient_name}.${note ? ` Note: ${note}` : ''}`
            : `${supDisplayName} marked ${reqRow.ingredient_name} as dispatched/fulfilled.`;
        await supabaseAdmin.from('notifications').upsert(
          {
            id: `hub-resp-${reqId}-${action}`,
            user_id: reqRow.manufacturer_user_id,
            role: 'manufacturer',
            icon: action === 'reject' ? 'close-circle-outline' : 'checkmark-circle-outline',
            title: notifTitle,
            body: notifBody,
            time_label: 'Just now',
            target_route: '/manufacturer/newMaterialReceiving',
            unread: true,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );
      }

      res.json({
        ok: true,
        requirement: updatedReqRow ? mapHubRequirement(updatedReqRow, partyMap) : undefined,
        ingredient: updatedIngRow ? mapHubIngredient(updatedIngRow) : undefined,
        purchaseOrder: syncedPo ? mapPurchaseOrderToClient(syncedPo, partyMap) : undefined,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to process requirement response.' });
    }
  }
);

// ============================================================================
// UNIFIED PROCUREMENT CHAIN APIS:
// PURCHASE ORDERS -> DISPATCH/DELIVERY -> MATERIAL RECEIVING -> RAW MATERIAL
// INVENTORY -> PRODUCTION BATCHES (STRICT MULTI-TENANT ISOLATION)
// ============================================================================

app.get(
  '/api/procurement/purchase-orders',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const role = String(req.query?.role ?? '').trim().toLowerCase();

      let query = supabaseAdmin.from('purchase_orders').select('*').order('created_at', { ascending: false });
      if (role === 'manufacturer') {
        query = query.eq('manufacturer_id', callerId);
      } else if (role === 'supplier') {
        query = query.or(`fpo_id.eq.${callerId},supplier_user_id.eq.${callerId}`);
      } else {
        query = query.or(`manufacturer_id.eq.${callerId},fpo_id.eq.${callerId},supplier_user_id.eq.${callerId}`);
      }

      let poRes = await query;
      if (poRes.error && isHubMissingColumnErr(poRes.error)) {
        let fallback = supabaseAdmin.from('purchase_orders').select('*').order('created_at', { ascending: false });
        if (role === 'manufacturer') fallback = fallback.eq('manufacturer_id', callerId);
        else if (role === 'supplier') fallback = fallback.eq('fpo_id', callerId);
        else fallback = fallback.or(`manufacturer_id.eq.${callerId},fpo_id.eq.${callerId}`);
        poRes = await fallback;
      }

      if (poRes.error) {
        res.status(500).json({ ok: false, error: poRes.error.message });
        return;
      }

      const poRows = poRes.data ?? [];
      const poIds = poRows.map((p: any) => String(p.id));
      const partyIds = poRows.flatMap((p: any) => [
        String(p.manufacturer_id ?? ''),
        String(p.supplier_user_id ?? p.fpo_id ?? ''),
      ]);

      const [partyMap, receiptsRes] = await Promise.all([
        resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, partyIds),
        poIds.length > 0
          ? supabaseAdmin
              .from('new_material_receipts')
              .select('*')
              .in('purchase_order_id', poIds)
              .order('received_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);

      const receiptsByPo = new Map<string, any[]>();
      for (const r of receiptsRes.data ?? []) {
        const pid = String(r.purchase_order_id);
        const list = receiptsByPo.get(pid) ?? [];
        list.push(r);
        receiptsByPo.set(pid, list);
      }

      const orders = poRows.map((p: any) =>
        mapPurchaseOrderToClient(p, partyMap, receiptsByPo.get(String(p.id)) ?? [])
      );

      res.json({ ok: true, orders });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load purchase orders.' });
    }
  }
);

app.get(
  '/api/procurement/receiving-queue',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const [poRes, reqRes] = await Promise.all([
        supabaseAdmin
          .from('purchase_orders')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_manufacturer_requirements')
          .select('*')
          .eq('manufacturer_user_id', callerId)
          .in('status', ['confirmed', 'fulfilled'])
          .order('updated_at', { ascending: false }),
      ]);

      const poRows = poRes.error ? [] : (poRes.data ?? []);
      const acceptedReqs = reqRes.error ? [] : (reqRes.data ?? []);

      const poIds = poRows.map((p: any) => String(p.id));
      const linkedReqIds = new Set<string>();
      for (const p of poRows) {
        if (p.request_id) linkedReqIds.add(String(p.request_id));
        if (p.source_requirement_id) linkedReqIds.add(String(p.source_requirement_id));
      }

      const partyIds = [
        callerId,
        ...poRows.map((p: any) => String(p.supplier_user_id ?? p.fpo_id ?? '')),
        ...acceptedReqs.map((r: any) => String(r.supplier_user_id ?? '')),
      ];

      const [partyMap, receiptsRes] = await Promise.all([
        resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, partyIds),
        poIds.length > 0
          ? supabaseAdmin
              .from('new_material_receipts')
              .select('*')
              .in('purchase_order_id', poIds)
              .order('received_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);

      const receiptsByPo = new Map<string, any[]>();
      for (const r of receiptsRes.data ?? []) {
        const pid = String(r.purchase_order_id);
        const list = receiptsByPo.get(pid) ?? [];
        list.push(r);
        receiptsByPo.set(pid, list);
      }

      const mappedOrders = poRows.map((p: any) =>
        mapPurchaseOrderToClient(p, partyMap, receiptsByPo.get(String(p.id)) ?? [])
      );

      // Include supplier-accepted requirements that do NOT yet have a PO so they
      // are immediately visible in Material Receiving & Inspection!
      const unlinkedAccepted = acceptedReqs
        .filter((r: any) => !linkedReqIds.has(String(r.id)))
        .map((r: any) => {
          const supId = String(r.supplier_user_id);
          const supInfo = partyMap.get(supId);
          const mfgInfo = partyMap.get(callerId);
          const qty = Number(r.accepted_quantity_kg ?? r.required_quantity_kg ?? 0);
          const modeInfo = resolveReceivingActionMode({
            hasPurchaseOrder: false,
            requirementStatus: String(r.status),
          });
          return {
            id: `REQ-${String(r.id).slice(0, 8).toUpperCase()}`,
            manufacturerId: callerId,
            manufacturerProfileId: r.manufacturer_profile_id ? String(r.manufacturer_profile_id) : null,
            manufacturerName:
              String(r.manufacturer_business_name ?? '').trim() ||
              mfgInfo?.manufacturerName ||
              'Manufacturer Partner',
            supplierUserId: supId,
            supplierProfileId: r.supplier_profile_id ? String(r.supplier_profile_id) : null,
            fpoId: supId,
            fpoName: supInfo?.supplierName || supInfo?.fullName || 'Verified Supplier',
            requestId: String(r.id),
            sourceType: 'hub_requirement',
            sourceRequirementId: String(r.id),
            ingredientName: String(r.ingredient_name ?? ''),
            qualityGrade: String(r.required_quality_grade ?? 'Grade A'),
            quantityOrdered: qty,
            acceptedQuantityOrdered: qty,
            quantityReceived: 0,
            quantityAccepted: 0,
            quantityRejected: 0,
            remainingPendingQuantity: qty,
            unit: 'kg',
            agreedPricePerUnit: 0,
            totalValue: 0,
            status: 'ACCEPTED',
            receivingMode: modeInfo.mode,
            receivingStatusLabel: modeInfo.statusLabel,
            canInspectAndReceive: false,
            canConfirmArrival: false,
            canConfirmPo: true,
            hasPurchaseOrder: false,
            dispatchVehicleRef: null,
            dispatchNotes: String(r.supplier_response_note ?? '') || null,
            dispatchedAt: null,
            deliveredAt: null,
            expectedDeliveryDate: String(r.proposed_delivery_date || r.desired_delivery_date || '') || null,
            createdAt: String(r.accepted_at ?? r.updated_at ?? r.created_at ?? ''),
            updatedAt: String(r.updated_at ?? r.created_at ?? ''),
            receipts: [],
          };
        });

      res.json({
        ok: true,
        items: [...unlinkedAccepted, ...mappedOrders],
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load material receiving queue.' });
    }
  }
);

app.post(
  '/api/procurement/purchase-orders/from-requirement',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const requirementId = String(req.body?.requirementId ?? '').trim();

      if (!UUID_RE.test(requirementId)) {
        res.status(400).json({ ok: false, error: 'Valid requirementId UUID is required.' });
        return;
      }

      const { data: reqRow, error: reqErr } = await supabaseAdmin
        .from('new_manufacturer_requirements')
        .select('*')
        .eq('id', requirementId)
        .maybeSingle();

      if (reqErr) {
        res.status(500).json({ ok: false, error: reqErr.message });
        return;
      }
      if (!reqRow) {
        res.status(404).json({ ok: false, error: 'Ingredient requirement not found.' });
        return;
      }

      const result = await createOrGetPurchaseOrderForHubRequirement(
        supabaseAdmin,
        req.userClient,
        callerId,
        reqRow
      );

      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error });
        return;
      }

      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        String(result.purchaseOrder.manufacturer_id),
        String(result.purchaseOrder.supplier_user_id ?? result.purchaseOrder.fpo_id ?? ''),
      ]);

      res.status(result.alreadyExisted ? 200 : 201).json({
        ok: true,
        alreadyExisted: result.alreadyExisted,
        purchaseOrder: mapPurchaseOrderToClient(result.purchaseOrder, partyMap),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to create Purchase Order.' });
    }
  }
);

app.post(
  '/api/procurement/purchase-orders/:id/status',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const poId = String(req.params.id ?? '').trim();
      const nextStatus = String(req.body?.status ?? '').trim().toUpperCase();
      const vehicleRef = String(req.body?.vehicleRef ?? '').trim();
      const notes = String(req.body?.notes ?? '').trim();

      const allowedTargets = ['PREPARING', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];
      if (!poId || !allowedTargets.includes(nextStatus)) {
        res.status(400).json({ ok: false, error: `Invalid target status. Must be one of: ${allowedTargets.join(', ')}.` });
        return;
      }

      const { data: po, error: poErr } = await supabaseAdmin
        .from('purchase_orders')
        .select('*')
        .eq('id', poId)
        .maybeSingle();

      if (poErr) {
        res.status(500).json({ ok: false, error: poErr.message });
        return;
      }
      if (!po) {
        res.status(404).json({ ok: false, error: 'Purchase order not found.' });
        return;
      }

      const isMfg = String(po.manufacturer_id) === callerId;
      const isSup =
        String(po.supplier_user_id ?? '') === callerId || String(po.fpo_id ?? '') === callerId;

      if (!isMfg && !isSup) {
        res.status(403).json({ ok: false, error: 'Forbidden: you are not a participant of this Purchase Order.' });
        return;
      }

      const curStatus = String(po.status ?? '').toUpperCase();
      if (['RECEIVED', 'COMPLETED', 'CANCELLED', 'REJECTED'].includes(curStatus)) {
        res.status(409).json({ ok: false, error: `Purchase order is already in terminal status ${curStatus}.` });
        return;
      }

      if (nextStatus === 'PREPARING' || nextStatus === 'DISPATCHED') {
        if (!isSup) {
          res.status(403).json({ ok: false, error: 'Only the selected Supplier can mark a Purchase Order as dispatched.' });
          return;
        }
        if (!['ACCEPTED', 'CONFIRMED', 'PREPARING'].includes(curStatus)) {
          res.status(409).json({ ok: false, error: `Cannot transition PO from ${curStatus} to ${nextStatus}.` });
          return;
        }
      } else if (nextStatus === 'DELIVERED') {
        if (!['DISPATCHED', 'IN_TRANSIT', 'CONFIRMED', 'PREPARING'].includes(curStatus)) {
          res.status(409).json({ ok: false, error: `Cannot mark PO delivered from status ${curStatus}.` });
          return;
        }
        // Only Supplier may skip directly from CONFIRMED -> DELIVERED; Manufacturer confirms arrival of DISPATCHED/IN_TRANSIT shipments
        if (!isSup && !['DISPATCHED', 'IN_TRANSIT'].includes(curStatus)) {
          res.status(409).json({
            ok: false,
            error: 'Supplier must dispatch the shipment before Manufacturer can confirm physical delivery.',
          });
          return;
        }
      } else if (nextStatus === 'CANCELLED') {
        if (!isMfg) {
          res.status(403).json({ ok: false, error: 'Only the Manufacturer can cancel a Purchase Order.' });
          return;
        }
        if (Number(po.quantity_received ?? 0) > 0) {
          res.status(409).json({ ok: false, error: 'Cannot cancel a Purchase Order after material has been received.' });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const basePatch: Record<string, any> = { status: nextStatus, updated_at: nowIso };
      const extPatch: Record<string, any> = { ...basePatch };
      if (nextStatus === 'DISPATCHED') {
        extPatch.dispatched_at = nowIso;
        if (vehicleRef) extPatch.dispatch_vehicle_ref = vehicleRef;
        if (notes) extPatch.dispatch_notes = notes;
      }
      if (nextStatus === 'DELIVERED') {
        extPatch.delivered_at = nowIso;
        if (notes) extPatch.dispatch_notes = notes;
      }

      let updRes = await supabaseAdmin
        .from('purchase_orders')
        .update(extPatch)
        .eq('id', poId)
        .select('*')
        .single();

      if (updRes.error && isHubMissingColumnErr(updRes.error)) {
        updRes = await supabaseAdmin
          .from('purchase_orders')
          .update(basePatch)
          .eq('id', poId)
          .select('*')
          .single();
      }

      if (updRes.error || !updRes.data) {
        res.status(500).json({ ok: false, error: updRes.error?.message || 'Unable to update PO status.' });
        return;
      }

      // Notify Manufacturer when Supplier dispatches or delivers
      if (isSup && (nextStatus === 'DISPATCHED' || nextStatus === 'DELIVERED')) {
        await supabaseAdmin.from('notifications').upsert(
          {
            id: `po-status-${poId}-${nextStatus}`,
            user_id: po.manufacturer_id,
            role: 'manufacturer',
            icon: nextStatus === 'DELIVERED' ? 'cube-outline' : 'car-outline',
            title:
              nextStatus === 'DELIVERED'
                ? `Shipment Delivered: ${po.ingredient_name}`
                : `Shipment Dispatched: ${po.ingredient_name}`,
            body:
              nextStatus === 'DELIVERED'
                ? `PO ${poId} arrived. Open Material Receiving & Inspection to verify quantity and quality.`
                : `Supplier dispatched PO ${poId}${vehicleRef ? ` (Vehicle ${vehicleRef})` : ''}.`,
            time_label: 'Just now',
            target_route: '/manufacturer/newMaterialReceiving',
            unread: true,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );
      }

      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        String(updRes.data.manufacturer_id),
        String(updRes.data.supplier_user_id ?? updRes.data.fpo_id ?? ''),
      ]);

      // Keep new_delivery_shipments in sync if supplier used the legacy PO dispatch route
      if (isSup && ['PREPARING', 'DISPATCHED', 'DELIVERED'].includes(nextStatus)) {
        try {
          const ensured = await ensureDeliveryShipmentForPurchaseOrder(
            supabaseAdmin,
            req.userClient,
            callerId,
            updRes.data,
            partyMap
          );
          if (ensured.row) {
            const targetStage = normalizeDeliveryStage(nextStatus);
            const curStage = normalizeDeliveryStage(ensured.row.current_status);
            const orderList: DeliveryTrackingRules.DeliveryStage[] = [
              'ORDER_CONFIRMED',
              'PREPARING',
              'READY_FOR_DISPATCH',
              'IN_TRANSIT',
              'DELIVERED',
            ];
            let stepIdx = orderList.indexOf(curStage);
            const targetIdx = orderList.indexOf(targetStage);
            while (stepIdx >= 0 && stepIdx < targetIdx) {
              const prevSt = orderList[stepIdx];
              const nextSt = orderList[stepIdx + 1];
              const stDef = getStageDefinition(nextSt);
              const patch: Record<string, any> = {
                current_status: nextSt,
                [stDef.dbTimestampColumn]: nowIso,
                updated_at: nowIso,
              };
              if (vehicleRef) patch.vehicle_details = vehicleRef;
              if (notes) patch.notes = notes;
              await supabaseAdmin
                .from('new_delivery_shipments')
                .update(patch)
                .eq('id', String(ensured.row.id))
                .eq('supplier_user_id', callerId);
              await supabaseAdmin.from('new_delivery_status_history').insert({
                shipment_id: String(ensured.row.id),
                previous_status: prevSt,
                new_status: nextSt,
                updated_by: callerId,
                updated_by_name: String(updRes.data.fpo_name ?? 'Supplier'),
                notes: notes || `${stDef.label} synced from Purchase Order dispatch.`,
                vehicle_details: vehicleRef || ensured.row.vehicle_details || null,
                updated_at: nowIso,
              });
              stepIdx += 1;
            }
          }
        } catch {
          // Best-effort sync
        }
      }

      res.json({
        ok: true,
        purchaseOrder: mapPurchaseOrderToClient(updRes.data, partyMap),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update purchase order status.' });
    }
  }
);

app.post(
  '/api/procurement/purchase-orders/:id/receive',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const poId = String(req.params.id ?? '').trim();
      const body = req.body ?? {};

      const deliveredQty = Number(body.receivedQuantity ?? body.deliveredQuantity);
      const acceptedQty = Number(body.acceptedQuantity);
      const rejectedQty = Number(body.rejectedQuantity ?? 0);
      const rejectionReason = String(body.rejectionReason ?? '').trim();
      const inspectionNotes = String(body.inspectionNotes ?? '').trim();
      const inspectorName = String(body.inspectorName ?? 'Quality Inspector').trim() || 'Quality Inspector';
      const rawIdempotencyKey = String(body.idempotencyKey ?? '').trim();

      if (!poId) {
        res.status(400).json({ ok: false, error: 'Purchase order ID is required.' });
        return;
      }

      // 1. Load PO and enforce strict Manufacturer ownership
      const { data: po, error: poErr } = await supabaseAdmin
        .from('purchase_orders')
        .select('*')
        .eq('id', poId)
        .maybeSingle();

      if (poErr) {
        res.status(500).json({ ok: false, error: poErr.message });
        return;
      }
      if (!po) {
        res.status(404).json({ ok: false, error: 'Purchase order not found.' });
        return;
      }
      if (String(po.manufacturer_id) !== callerId) {
        res.status(403).json({ ok: false, error: 'Forbidden: only the owning Manufacturer can receive this order.' });
        return;
      }

      const idempotencyKey =
        rawIdempotencyKey ||
        buildReceiptIdempotencyKey({
          purchaseOrderId: poId,
          alreadyReceivedQuantity: Number(po.quantity_received ?? 0),
          deliveredNowQuantity: deliveredQty,
          acceptedNowQuantity: acceptedQty,
          rejectedNowQuantity: rejectedQty,
        });

      // Deterministic receipt ID from idempotencyKey guarantees duplicate-safe retries even pre-migration!
      const keyHash = crypto.createHash('sha256').update(`${callerId}:${idempotencyKey}`).digest('hex').slice(0, 12).toUpperCase();
      const deterministicReceiptId = `RCP-${keyHash}`;
      const deterministicLotId = `INV-${keyHash}`;
      const deterministicLedgerId = `LEDG-${keyHash}`;

      // 2. Check idempotency replay FIRST (both by deterministic ID and idempotency_key column)
      const { data: existingReceiptById } = await supabaseAdmin
        .from('new_material_receipts')
        .select('*')
        .eq('id', deterministicReceiptId)
        .maybeSingle();

      if (existingReceiptById) {
        const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
          callerId,
          String(po.supplier_user_id ?? po.fpo_id ?? ''),
        ]);
        res.json({
          ok: true,
          idempotentReplay: true,
          receipt: existingReceiptById,
          purchaseOrder: mapPurchaseOrderToClient(po, partyMap),
          addedInventoryQty: 0,
        });
        return;
      }

      // 3. Validate receiving math & status gating via pure rules (handles both Variant A & B PO columns)
      const poOrderedQty = Number(po.accepted_quantity_ordered ?? po.quantity_ordered ?? po.quantity ?? 0);
      const poReceivedQty = Number(po.quantity_received ?? po.received_quantity ?? 0);
      const poAcceptedQty = Number(po.quantity_accepted ?? po.accepted_quantity ?? 0);
      const poRejectedQty = Number(po.quantity_rejected ?? po.rejected_quantity ?? 0);
      const poIngredientName = String(po.ingredient_name ?? po.raw_material ?? 'Raw Material');
      const poUnitPrice = Number(po.agreed_price_per_unit ?? po.price_per_unit ?? 0);
      const storageLocation = String(body.storageLocation ?? po.storage_location ?? 'Main Raw Material Store').trim() || 'Main Raw Material Store';

      const calc = calculateMaterialReceiptUpdate({
        orderedQuantity: poOrderedQty,
        alreadyReceivedQuantity: poReceivedQty,
        alreadyAcceptedQuantity: poAcceptedQty,
        alreadyRejectedQuantity: poRejectedQty,
        deliveredNowQuantity: deliveredQty,
        acceptedNowQuantity: acceptedQty,
        rejectedNowQuantity: rejectedQty,
        currentPoStatus: String(po.status ?? ''),
      });

      if (!calc.ok) {
        res.status(400).json({ ok: false, error: calc.error });
        return;
      }

      // 4. Try atomic PostgreSQL RPC if migration has been executed
      if (req.userClient) {
        const rpcRes = await req.userClient.rpc('new_record_material_receipt_atomic', {
          p_purchase_order_id: poId,
          p_received_quantity: deliveredQty,
          p_accepted_quantity: acceptedQty,
          p_rejected_quantity: rejectedQty,
          p_rejection_reason: rejectionReason || null,
          p_inspection_notes: inspectionNotes,
          p_idempotency_key: idempotencyKey,
          p_inspector_name: inspectorName,
        });
        if (!rpcRes.error && rpcRes.data) {
          const payload = rpcRes.data as any;
          const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
            callerId,
            String(po.supplier_user_id ?? po.fpo_id ?? ''),
          ]);
          res.status(payload.idempotent_replay ? 200 : 201).json({
            ok: true,
            idempotentReplay: Boolean(payload.idempotent_replay),
            receipt: payload.receipt,
            purchaseOrder: payload.purchase_order
              ? mapPurchaseOrderToClient(payload.purchase_order, partyMap)
              : undefined,
            lotId: payload.lot_id ?? null,
            lotCode: payload.lot_code ?? null,
            addedInventoryQty: Number(payload.added_inventory_qty ?? 0),
            remainingPendingQty: Number(payload.remaining_pending_qty ?? 0),
          });
          return;
        }
        if (
          rpcRes.error &&
          !isSupabaseMissingTableErr(rpcRes.error) &&
          !String(rpcRes.error.message || '').includes('function')
        ) {
          res.status(400).json({ ok: false, error: rpcRes.error.message });
          return;
        }
      }

      // 5. Guarded, duplicate-safe server-side fallback (works cleanly across Variant A & B schemas!)
      const nowIso = new Date().toISOString();
      const todayIso = nowIso.slice(0, 10);
      const supplierId = String(po.supplier_user_id ?? po.fpo_id ?? '') || null;
      const qualityInspectionLabel =
        calc.data.inspectionStatus === 'ACCEPTED'
          ? 'Accepted'
          : calc.data.inspectionStatus === 'REJECTED'
          ? 'Rejected'
          : 'Partially Accepted';

      const receiptVariantB = {
        id: deterministicReceiptId,
        purchase_order_id: poId,
        manufacturer_id: callerId,
        ingredient_name: poIngredientName,
        received_quantity: deliveredQty,
        accepted_quantity: acceptedQty,
        rejected_quantity: rejectedQty,
        unit: String(po.unit ?? 'kg'),
        inspector_name: inspectorName,
        inspection_status: calc.data.inspectionStatus,
        rejection_reason: rejectionReason || null,
        received_at: nowIso,
      };
      const receiptVariantA = {
        id: deterministicReceiptId,
        purchase_order_id: poId,
        manufacturer_id: callerId,
        supplier_id: supplierId,
        supplier_name: String(po.fpo_name ?? 'Verified Supplier'),
        ingredient_name: poIngredientName,
        received_quantity: deliveredQty,
        accepted_quantity: acceptedQty,
        rejected_quantity: rejectedQty,
        unit: String(po.unit ?? 'kg'),
        purchase_price: poUnitPrice,
        receipt_date: todayIso,
        quality_inspection_status: qualityInspectionLabel,
        storage_location: storageLocation,
        received_by: inspectorName,
      };
      const extReceipt = {
        ...receiptVariantB,
        supplier_id: supplierId,
        source_request_id: po.request_id ? String(po.request_id) : null,
        remaining_pending_quantity: calc.data.remainingPendingQuantity,
        inspection_notes: inspectionNotes,
        idempotency_key: idempotencyKey,
      };

      let recIns = await supabaseAdmin.from('new_material_receipts').insert(extReceipt).select('*').single();
      if (recIns.error && isHubMissingColumnErr(recIns.error)) {
        recIns = await supabaseAdmin.from('new_material_receipts').insert(receiptVariantA).select('*').single();
      }
      if (recIns.error && isHubMissingColumnErr(recIns.error)) {
        recIns = await supabaseAdmin.from('new_material_receipts').insert(receiptVariantB).select('*').single();
      }
      if (recIns.error) {
        if (String(recIns.error.code || '') === '23505') {
          const { data: replayRec } = await supabaseAdmin
            .from('new_material_receipts')
            .select('*')
            .eq('id', deterministicReceiptId)
            .maybeSingle();
          const { data: latestPo } = await supabaseAdmin
            .from('purchase_orders')
            .select('*')
            .eq('id', poId)
            .maybeSingle();
          res.json({
            ok: true,
            idempotentReplay: true,
            receipt: replayRec,
            purchaseOrder: latestPo ? mapPurchaseOrderToClient(latestPo) : undefined,
            addedInventoryQty: 0,
          });
          return;
        }
        res.status(500).json({ ok: false, error: recIns.error.message });
        return;
      }

      const poUpdateUnified = {
        quantity_received: calc.data.newTotalReceived,
        quantity_accepted: calc.data.newTotalAccepted,
        quantity_rejected: calc.data.newTotalRejected,
        received_quantity: calc.data.newTotalReceived,
        accepted_quantity: calc.data.newTotalAccepted,
        rejected_quantity: calc.data.newTotalRejected,
        material_receiving_status: qualityInspectionLabel,
        storage_location: storageLocation,
        status: calc.data.nextPoStatus,
        updated_at: nowIso,
      };
      const poUpdateA = {
        received_quantity: calc.data.newTotalReceived,
        accepted_quantity: calc.data.newTotalAccepted,
        rejected_quantity: calc.data.newTotalRejected,
        material_receiving_status: qualityInspectionLabel,
        storage_location: storageLocation,
        received_by: inspectorName,
        status: calc.data.nextPoStatus,
        updated_at: nowIso,
      };
      const poUpdateB = {
        quantity_received: calc.data.newTotalReceived,
        quantity_accepted: calc.data.newTotalAccepted,
        quantity_rejected: calc.data.newTotalRejected,
        status: calc.data.nextPoStatus,
        updated_at: nowIso,
      };

      let updPoRes = await supabaseAdmin
        .from('purchase_orders')
        .update(poUpdateUnified)
        .eq('id', poId)
        .select('*')
        .single();
      if (updPoRes.error && isHubMissingColumnErr(updPoRes.error)) {
        updPoRes = await supabaseAdmin
          .from('purchase_orders')
          .update(poUpdateA)
          .eq('id', poId)
          .select('*')
          .single();
      }
      if (updPoRes.error && isHubMissingColumnErr(updPoRes.error)) {
        updPoRes = await supabaseAdmin
          .from('purchase_orders')
          .update(poUpdateB)
          .eq('id', poId)
          .select('*')
          .single();
      }

      const updatedPo = updPoRes.data;
      if (updPoRes.error || !updatedPo) {
        res.status(500).json({ ok: false, error: updPoRes.error?.message || 'Unable to update purchase order totals.' });
        return;
      }

      let lotCode: string | null = null;
      if (calc.data.inventoryDeltaToAdd > 0) {
        const { data: currentLots } = await supabaseAdmin
          .from('manufacturer_inventory_lots')
          .select('available_qty')
          .eq('owner_id', callerId)
          .ilike('material_name', poIngredientName);

        const prevBalance = (currentLots ?? []).reduce((s: number, l: any) => s + Number(l.available_qty ?? 0), 0);
        const newBalance = Math.round((prevBalance + calc.data.inventoryDeltaToAdd) * 1000) / 1000;

        lotCode = `LOT-${poIngredientName
          .replace(/[^A-Za-z0-9]/g, '')
          .slice(0, 4)
          .toUpperCase()}-${todayIso.replace(/-/g, '').slice(2)}-${keyHash.slice(0, 4)}`;

        const baseLot = {
          id: deterministicLotId,
          owner_id: callerId,
          material_name: poIngredientName,
          supplier_name: String(po.fpo_name ?? 'Verified Supplier'),
          lot_id: lotCode,
          available_qty: calc.data.inventoryDeltaToAdd,
          reserved_qty: 0,
          unit: String(po.unit ?? 'kg'),
          received_date: todayIso,
          inspection_date: todayIso,
          acceptance_date: todayIso,
          quality_status: 'Accepted',
          storage_location: storageLocation,
        };
        const extLot = {
          ...baseLot,
          purchase_order_id: poId,
          supplier_id: supplierId,
          material_receipt_id: deterministicReceiptId,
          source_request_id: po.request_id ? String(po.request_id) : null,
        };

        let lotRes = await supabaseAdmin
          .from('manufacturer_inventory_lots')
          .upsert(extLot, { onConflict: 'id', ignoreDuplicates: true });
        if (lotRes.error && isHubMissingColumnErr(lotRes.error)) {
          lotRes = await supabaseAdmin
            .from('manufacturer_inventory_lots')
            .upsert(baseLot, { onConflict: 'id', ignoreDuplicates: true });
        }

        const baseLedger = {
          id: deterministicLedgerId,
          manufacturer_id: callerId,
          ingredient_name: poIngredientName,
          transaction_type: 'Receipt',
          quantity: calc.data.inventoryDeltaToAdd,
          unit: String(po.unit ?? 'kg'),
          reference_id: deterministicReceiptId,
          previous_balance: prevBalance,
          new_balance: newBalance,
          user_id: callerId,
        };
        const extLedger = {
          ...baseLedger,
          purchase_order_id: poId,
          supplier_id: supplierId,
          material_receipt_id: deterministicReceiptId,
          idempotency_key: `LEDG:${idempotencyKey}`,
        };

        let ledgRes = await supabaseAdmin
          .from('new_raw_material_ledger')
          .upsert(extLedger, { onConflict: 'id', ignoreDuplicates: true });
        if (ledgRes.error && isHubMissingColumnErr(ledgRes.error)) {
          await supabaseAdmin
            .from('new_raw_material_ledger')
            .upsert(baseLedger, { onConflict: 'id', ignoreDuplicates: true });
        }
      }

      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        callerId,
        supplierId || '',
      ]);

      res.status(201).json({
        ok: true,
        idempotentReplay: false,
        receipt: recIns.data,
        purchaseOrder: mapPurchaseOrderToClient(updatedPo, partyMap),
        lotId: calc.data.inventoryDeltaToAdd > 0 ? deterministicLotId : null,
        lotCode,
        addedInventoryQty: calc.data.inventoryDeltaToAdd,
        remainingPendingQty: calc.data.remainingPendingQuantity,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to record material receipt.' });
    }
  }
);

app.get(
  '/api/procurement/inventory',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const [lotsRes, ledgerRes] = await Promise.all([
        supabaseAdmin
          .from('manufacturer_inventory_lots')
          .select('*')
          .eq('owner_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_raw_material_ledger')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      res.json({
        ok: true,
        lots: lotsRes.error ? [] : (lotsRes.data ?? []),
        ledger: ledgerRes.error ? [] : (ledgerRes.data ?? []),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load raw material inventory.' });
    }
  }
);

app.post(
  '/api/procurement/production/batches',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const body = req.body ?? {};

      const productName = String(body.productName ?? '').trim();
      const productId = String(body.productId ?? '').trim();
      const recipeId = String(body.recipeId ?? '').trim();
      const recipeVersion = String(body.recipeVersion ?? '1.0').trim();
      const targetKg = Number(body.targetKg);
      const operator = String(body.operator ?? 'Plant Supervisor').trim() || 'Plant Supervisor';
      const batchType = String(body.batchType ?? 'Regular').trim() || 'Regular';
      const allocations: Array<{ materialName: string; requiredQty: number; unit?: string }> = Array.isArray(
        body.allocations
      )
        ? body.allocations
        : [];

      if (!productName || !Number.isFinite(targetKg) || targetKg <= 0) {
        res.status(400).json({ ok: false, error: 'Product name and positive target batch kg are required.' });
        return;
      }

      // Load ONLY caller's raw material lots
      const { data: ownLots } = await supabaseAdmin
        .from('manufacturer_inventory_lots')
        .select('*')
        .eq('owner_id', callerId)
        .gt('available_qty', 0)
        .order('created_at', { ascending: true });

      const lots = (ownLots ?? []).map((l: any) => ({ ...l, available_qty: Number(l.available_qty ?? 0), reserved_qty: Number(l.reserved_qty ?? 0) }));
      const batchId = `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;

      const deductions: Array<{ lotId: string; lotCode: string; materialName: string; deductedQty: number; prevBalance: number; newBalance: number }> = [];
      const enrichedAllocations: any[] = [];

      for (const alloc of allocations) {
        const reqQty = Math.max(0, Number(alloc.requiredQty) || 0);
        const targetNorm = String(alloc.materialName || '').toLowerCase();
        const matchingLots = lots.filter((l: any) => {
          const mat = String(l.material_name || '').toLowerCase();
          return mat === targetNorm || mat.includes(targetNorm) || targetNorm.includes(mat);
        });
        const totalAvail = matchingLots.reduce((s: number, l: any) => s + l.available_qty, 0);

        let remainingToReserve = Math.min(reqQty, totalAvail);
        const usedLots: string[] = [];

        for (const lot of matchingLots) {
          if (remainingToReserve <= 0.0001) break;
          const take = Math.min(lot.available_qty, remainingToReserve);
          if (take <= 0) continue;
          const prevAvail = lot.available_qty;
          lot.available_qty = Math.round((lot.available_qty - take) * 1000) / 1000;
          lot.reserved_qty = Math.round((lot.reserved_qty + take) * 1000) / 1000;
          remainingToReserve = Math.round((remainingToReserve - take) * 1000) / 1000;
          usedLots.push(String(lot.lot_id));
          deductions.push({
            lotId: String(lot.id),
            lotCode: String(lot.lot_id),
            materialName: String(lot.material_name),
            deductedQty: take,
            prevBalance: prevAvail,
            newBalance: lot.available_qty,
          });
        }

        enrichedAllocations.push({
          materialName: alloc.materialName,
          requiredQty: reqQty,
          availableQty: Math.round(totalAvail * 1000) / 1000,
          reservedQty: Math.round((Math.min(reqQty, totalAvail)) * 1000) / 1000,
          shortage: Math.max(0, Math.round((reqQty - totalAvail) * 1000) / 1000),
          lotIds: usedLots,
        });
      }

      // Persist stock reservations & ledger entries
      const nowIso = new Date().toISOString();
      for (const d of deductions) {
        const lotObj = lots.find((l: any) => String(l.id) === d.lotId);
        if (!lotObj) continue;
        await supabaseAdmin
          .from('manufacturer_inventory_lots')
          .update({
            available_qty: lotObj.available_qty,
            reserved_qty: lotObj.reserved_qty,
            updated_at: nowIso,
          })
          .eq('id', d.lotId)
          .eq('owner_id', callerId);

        await supabaseAdmin.from('new_raw_material_ledger').insert({
          id: `LEDG-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
          manufacturer_id: callerId,
          ingredient_name: d.materialName,
          transaction_type: 'Production Reservation',
          quantity: -d.deductedQty,
          unit: 'kg',
          reference_id: batchId,
          previous_balance: d.prevBalance,
          new_balance: d.newBalance,
          user_id: callerId,
        });
      }

      const { data: createdBatch, error: batchErr } = await supabaseAdmin
        .from('production_batches')
        .insert({
          id: batchId,
          owner_id: callerId,
          manufacturer_id: callerId,
          product_name: productName,
          product_id: productId || null,
          recipe_id: recipeId || null,
          recipe_version: recipeVersion,
          target_kg: targetKg,
          actual_kg: 0,
          operator,
          status: 'In Production',
          is_draft: false,
          batch_type: batchType,
          allocations: enrichedAllocations,
          validations: [],
          timeline_events: [
            {
              step: 'Batch Initiated',
              timestamp: nowIso,
              note: `Verified stock and reserved ${deductions.length} raw material lot(s).`,
            },
          ],
          started_at: nowIso,
        })
        .select('*')
        .single();

      if (batchErr || !createdBatch) {
        res.status(500).json({ ok: false, error: batchErr?.message || 'Unable to create production batch.' });
        return;
      }

      res.status(201).json({
        ok: true,
        batch: createdBatch,
        deductions,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to initiate production batch.' });
    }
  }
);

app.get(
  '/api/procurement/workflow/overview',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const [batchesRes, presRes, finishedRes] = await Promise.all([
        supabaseAdmin
          .from('production_batches')
          .select('*')
          .or(`owner_id.eq.${callerId},manufacturer_id.eq.${callerId}`)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_preservation_records')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('finished_inventory_lots')
          .select('*')
          .eq('owner_id', callerId)
          .order('created_at', { ascending: false }),
      ]);

      res.json({
        ok: true,
        batches: batchesRes.error ? [] : (batchesRes.data ?? []),
        preservationRecords: presRes.error ? [] : (presRes.data ?? []),
        finishedLots: finishedRes.error ? [] : (finishedRes.data ?? []),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load workflow overview.' });
    }
  }
);

app.get(
  '/api/manufacturer/analytics-dashboard',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      // Enforce Manufacturer (or Super Admin) authorization strictly from database roles
      const actor = await resolveProcurementActorContext(supabaseAdmin, callerId);
      if (!actor.isManufacturer) {
        res.status(403).json({
          ok: false,
          error: 'Manufacturer authorization is required to view production and inventory analytics.',
        });
        return;
      }

      const rawPreset = String(req.query?.range ?? 'all').trim().toLowerCase();
      const validPresets = new Set(['today', '7d', '30d', '3m', '6m', 'all', 'custom']);
      const preset = (validPresets.has(rawPreset) ? rawPreset : 'all') as ManufacturerAnalyticsEngine.AnalyticsDatePreset;
      const customFrom = typeof req.query?.from === 'string' ? req.query.from.trim() : null;
      const customTo = typeof req.query?.to === 'string' ? req.query.to.trim() : null;

      const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
      if (preset === 'custom') {
        if ((customFrom && !isoDateRe.test(customFrom)) || (customTo && !isoDateRe.test(customTo))) {
          res.status(400).json({ ok: false, error: 'Custom dates must use YYYY-MM-DD format.' });
          return;
        }
        if (customFrom && customTo && customFrom > customTo) {
          res.status(400).json({ ok: false, error: 'Start date cannot be after end date.' });
          return;
        }
      }

      const dateRange = resolveDateRange(preset, customFrom, customTo, new Date());

      // Query all authoritative tables strictly scoped to the authenticated Manufacturer
      const [
        reqRes,
        poRes,
        receiptsRes,
        invLotsRes,
        ledgerRes,
        batchesInitialRes,
        presRes,
        qcRes,
        finLotsRes,
        productsRes,
        recipesRes,
      ] = await Promise.all([
        supabaseAdmin
          .from('new_manufacturer_requirements')
          .select('*')
          .eq('manufacturer_user_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('purchase_orders')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_material_receipts')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('received_at', { ascending: false }),
        supabaseAdmin
          .from('manufacturer_inventory_lots')
          .select('*')
          .eq('owner_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_raw_material_ledger')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('production_batches')
          .select('*')
          .or(`owner_id.eq.${callerId},manufacturer_id.eq.${callerId}`)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_preservation_records')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('batch_quality_checks')
          .select('*')
          .eq('owner_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('finished_inventory_lots')
          .select('*')
          .eq('owner_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('customer_products')
          .select('id, name, category, weight_label, price, is_available, manual_out_of_stock, out_of_stock_reason')
          .order('name', { ascending: true }),
        supabaseAdmin
          .from('pickle_recipes')
          .select('id, product_id, product_name, recipe_name, version, default_curing_days'),
      ]);

      // Handle legacy schema variant where production_batches only has owner_id
      let batchesRes = batchesInitialRes;
      if (batchesRes.error && isHubMissingColumnErr(batchesRes.error)) {
        batchesRes = await supabaseAdmin
          .from('production_batches')
          .select('*')
          .eq('owner_id', callerId)
          .order('created_at', { ascending: false });
      }

      // Never fabricate zeros on database connection / permission errors for core tables
      const isMissingTableErr = (err: any) =>
        Boolean(err?.code === '42P01' || /does not exist|relation .* not found/i.test(String(err?.message ?? '')));

      const criticalErrors = [
        { name: 'purchase_orders', err: poRes.error },
        { name: 'manufacturer_inventory_lots', err: invLotsRes.error },
        { name: 'production_batches', err: batchesRes.error },
        { name: 'finished_inventory_lots', err: finLotsRes.error },
        { name: 'customer_products', err: productsRes.error },
      ].filter((item) => item.err && !isMissingTableErr(item.err));

      if (criticalErrors.length > 0) {
        res.status(502).json({
          ok: false,
          error: `Unable to load live Supabase analytics (${criticalErrors
            .map((e) => `${e.name}: ${e.err?.message}`)
            .join('; ')})`,
        });
        return;
      }

      const requirementsRaw = reqRes.error ? [] : (reqRes.data ?? []);
      const poRaw = poRes.error ? [] : (poRes.data ?? []);

      // Resolve real supplier display names for both requirements & purchase orders
      const partyIds = [
        ...requirementsRaw.map((r: any) => String(r.supplier_user_id ?? '')),
        ...poRaw.map((p: any) => String(p.supplier_user_id ?? p.fpo_id ?? '')),
      ].filter(Boolean);

      const partyMap =
        partyIds.length > 0
          ? await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, partyIds)
          : new Map<string, string>();

      const requirements = requirementsRaw.map((r: any) => {
        const supId = String(r.supplier_user_id ?? '');
        const resolvedName = partyMap.get(supId);
        return {
          ...r,
          supplier_name: resolvedName || r.supplier_name || r.godown_name || 'Selected Supplier',
        };
      });

      const purchaseOrders = poRaw.map((p: any) => {
        const supId = String(p.supplier_user_id ?? p.fpo_id ?? '');
        const resolvedName = partyMap.get(supId);
        return {
          ...p,
          fpo_name: p.fpo_name || resolvedName || 'Verified Supplier',
        };
      });

      const recipes = (recipesRes.error ? [] : (recipesRes.data ?? [])).map((rec: any) => ({
        id: rec.id ? String(rec.id) : undefined,
        productId: rec.product_id ? String(rec.product_id) : undefined,
        productName: rec.product_name ? String(rec.product_name) : undefined,
        recipeName: rec.recipe_name ? String(rec.recipe_name) : undefined,
        version: rec.version ? String(rec.version) : undefined,
        defaultCuringDays: Number(rec.default_curing_days ?? 0) || undefined,
      }));

      const dashboard = computeManufacturerAnalytics(
        {
          requirements,
          purchaseOrders,
          materialReceipts: receiptsRes.error ? [] : (receiptsRes.data ?? []),
          inventoryLots: invLotsRes.error ? [] : (invLotsRes.data ?? []),
          rawLedger: ledgerRes.error ? [] : (ledgerRes.data ?? []),
          productionBatches: batchesRes.error ? [] : (batchesRes.data ?? []),
          preservationRecords: presRes.error ? [] : (presRes.data ?? []),
          qualityChecks: qcRes.error ? [] : (qcRes.data ?? []),
          finishedLots: finLotsRes.error ? [] : (finLotsRes.data ?? []),
          customerProducts: productsRes.error ? [] : (productsRes.data ?? []),
          recipes,
          now: new Date(),
        },
        dateRange
      );

      res.json({ ok: true, dashboard });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        error: err?.message || 'Unable to compute Manufacturer Analytics Dashboard.',
      });
    }
  }
);

// ============================================================================
// CUSTOMER–MANUFACTURER ORDER MANAGEMENT, DISPATCH, TRACKING & INVOICE SYSTEM
// ============================================================================

interface ResolvedManufacturerInfo {
  userId: string;
  profileId: string | null;
  businessName: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  gstin: string;
  fssai: string;
}

function isOrderSchemaMissingColumnOrTableError(err: any): boolean {
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? '');
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    /column .* does not exist|schema cache|relation .* does not exist|could not find the table/i.test(msg)
  );
}

async function loadApprovedManufacturerDirectory(
  supabaseAdmin: SupabaseClient
): Promise<{
  byUserId: Map<string, ResolvedManufacturerInfo>;
  primary: ResolvedManufacturerInfo | null;
}> {
  const byUserId = new Map<string, ResolvedManufacturerInfo>();
  let primary: ResolvedManufacturerInfo | null = null;

  const { data: profiles } = await supabaseAdmin
    .from('manufacturer_profiles')
    .select('*')
    .order('created_at', { ascending: true });

  const { data: userProfiles } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, phone, role')
    .eq('role', 'manufacturer');

  const userPhoneMap = new Map<string, { fullName?: string; phone?: string }>();
  for (const up of userProfiles ?? []) {
    if (up?.id) {
      userPhoneMap.set(String(up.id), {
        fullName: up.full_name ? String(up.full_name) : undefined,
        phone: up.phone ? String(up.phone) : undefined,
      });
    }
  }

  for (const row of profiles ?? []) {
    const uid = String(row.user_id ?? '');
    if (!uid) continue;
    const up = userPhoneMap.get(uid);
    const addrParts = [row.address, row.city, row.state, row.pincode]
      .map((p) => String(p ?? '').trim())
      .filter(Boolean);
    const info: ResolvedManufacturerInfo = {
      userId: uid,
      profileId: row.id ? String(row.id) : null,
      businessName: String(row.company_name || up?.fullName || 'MA INTI PACHALLU Partner'),
      address: addrParts.join(', ') || 'Authorized PicklePro Manufacturing Unit',
      contactPhone: String(row.phone || row.mobile || up?.phone || ''),
      contactEmail: String(row.email || ''),
      gstin: String(row.gst_number || row.gstin || ''),
      fssai: String(row.fssai_number || ''),
    };
    byUserId.set(uid, info);
    if (!primary && String(row.status ?? '').toLowerCase() === 'approved') {
      primary = info;
    }
  }

  if (!primary && byUserId.size > 0) {
    primary = Array.from(byUserId.values())[0];
  }

  // Fallback to any user with role = 'manufacturer' in profiles if manufacturer_profiles is empty
  if (!primary && userProfiles && userProfiles.length > 0) {
    const first = userProfiles[0];
    const info: ResolvedManufacturerInfo = {
      userId: String(first.id),
      profileId: null,
      businessName: String(first.full_name || 'MA INTI PACHALLU Partner'),
      address: 'Authorized PicklePro Manufacturing Unit',
      contactPhone: String(first.phone || ''),
      contactEmail: '',
      gstin: '',
      fssai: '',
    };
    byUserId.set(info.userId, info);
    primary = info;
  }

  return { byUserId, primary };
}

async function resolveProductManufacturerAssignments(
  supabaseAdmin: SupabaseClient,
  productIds: string[]
): Promise<{
  productToMfg: Map<string, ResolvedManufacturerInfo>;
  directory: Map<string, ResolvedManufacturerInfo>;
  primaryMfg: ResolvedManufacturerInfo | null;
}> {
  const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
  const productToMfg = new Map<string, ResolvedManufacturerInfo>();

  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { productToMfg, directory: byUserId, primaryMfg: primary };
  }

  // 1. Check customer_products.manufacturer_id and maker metadata
  let prodRows: any[] = [];
  const prodRes = await supabaseAdmin
    .from('customer_products')
    .select('id, name, maker, manufacturer_id')
    .in('id', uniqueIds);
  if (!prodRes.error && prodRes.data) {
    prodRows = prodRes.data;
  } else {
    const fallbackProd = await supabaseAdmin
      .from('customer_products')
      .select('id, name, maker')
      .in('id', uniqueIds);
    prodRows = fallbackProd.data ?? [];
  }

  // 2. Check active finished_inventory_lots ownership by product_id
  const lotOwnerByProduct = new Map<string, string>();
  const lotRes = await supabaseAdmin
    .from('finished_inventory_lots')
    .select('product_id, owner_id, available_jars')
    .in('product_id', uniqueIds)
    .gt('available_jars', 0)
    .order('created_at', { ascending: false });
  if (!lotRes.error && lotRes.data) {
    for (const lot of lotRes.data) {
      const pid = String(lot.product_id ?? '');
      const oid = String(lot.owner_id ?? '');
      if (pid && oid && !lotOwnerByProduct.has(pid)) {
        lotOwnerByProduct.set(pid, oid);
      }
    }
  }

  for (const pid of uniqueIds) {
    const row = prodRows.find((r) => String(r.id) === pid);
    const explicitMfgId = row?.manufacturer_id ? String(row.manufacturer_id) : '';
    if (explicitMfgId && byUserId.has(explicitMfgId)) {
      productToMfg.set(pid, byUserId.get(explicitMfgId)!);
      continue;
    }

    const lotOwnerId = lotOwnerByProduct.get(pid);
    if (lotOwnerId && byUserId.has(lotOwnerId)) {
      productToMfg.set(pid, byUserId.get(lotOwnerId)!);
      continue;
    }

    const makerName = String(row?.maker ?? '').trim().toLowerCase();
    if (makerName) {
      const matched = Array.from(byUserId.values()).find(
        (m) =>
          m.businessName.toLowerCase().includes(makerName) ||
          makerName.includes(m.businessName.toLowerCase())
      );
      if (matched) {
        productToMfg.set(pid, matched);
        continue;
      }
    }

    if (primary) {
      productToMfg.set(pid, primary);
    }
  }

  return { productToMfg, directory: byUserId, primaryMfg: primary };
}

async function resolveCustomerProfileSnapshot(
  supabaseAdmin: SupabaseClient,
  callerUser: User,
  overrides?: { customerName?: string; customerPhone?: string; customerEmail?: string }
): Promise<{ name: string; phone: string; email: string }> {
  const { data: prof } = await supabaseAdmin
    .from('profiles')
    .select('full_name, phone')
    .eq('id', callerUser.id)
    .maybeSingle();

  const meta = (callerUser.user_metadata ?? {}) as Record<string, any>;
  const name =
    String(
      overrides?.customerName ||
        prof?.full_name ||
        meta.full_name ||
        meta.name ||
        callerUser.email?.split('@')[0] ||
        'Customer'
    ).trim();
  const phone = String(overrides?.customerPhone || prof?.phone || meta.phone || callerUser.phone || '').trim();
  const email = String(overrides?.customerEmail || callerUser.email || '').trim();

  return { name, phone, email };
}

async function upsertOrderNotification(
  supabaseAdmin: SupabaseClient,
  payload: {
    userId: string;
    role: 'customer' | 'manufacturer';
    icon: string;
    title: string;
    body: string;
    targetRoute: string;
    eventKey: string;
  }
): Promise<void> {
  if (!payload.userId) return;
  const nowLabel = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const notifId = `N-${crypto.createHash('sha1').update(payload.eventKey).digest('hex').slice(0, 14)}`;

  const fullRow = {
    id: notifId,
    user_id: payload.userId,
    role: payload.role,
    icon: payload.icon,
    title: payload.title,
    body: payload.body,
    time_label: nowLabel,
    target_route: payload.targetRoute,
    unread: true,
    event_key: payload.eventKey,
  };

  const { error } = await supabaseAdmin
    .from('notifications')
    .upsert(fullRow, { onConflict: 'id', ignoreDuplicates: true });

  if (error && isOrderSchemaMissingColumnOrTableError(error)) {
    const { event_key: _omitted, ...legacyRow } = fullRow;
    await supabaseAdmin
      .from('notifications')
      .upsert(legacyRow, { onConflict: 'id', ignoreDuplicates: true });
  }
}

async function reserveOrderStockAtomic(
  supabaseAdmin: SupabaseClient,
  orderId: string,
  items: CustomerOrderRules.OrderItemSnapshot[]
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { data, error } = await supabaseAdmin.rpc('new_reserve_order_stock_fefo', {
      p_order_id: orderId,
      p_items: items.map((i) => ({
        product_id: i.productId,
        quantity: i.quantity,
      })),
    });
    if (!error) {
      if (data && typeof data === 'object' && (data as any).ok === false) {
        return { ok: false, error: String((data as any).error || 'Insufficient finished stock.') };
      }
      return { ok: true };
    }
    // If RPC is not deployed yet, fall back safely without blocking placement
    if (error.code === '42883' || /could not find the function|does not exist/i.test(String(error.message))) {
      return { ok: true };
    }
    return { ok: false, error: error.message };
  } catch (err: any) {
    return { ok: true, error: err?.message };
  }
}

async function finalizeOrderStockAtomic(supabaseAdmin: SupabaseClient, orderId: string): Promise<void> {
  try {
    await supabaseAdmin.rpc('new_finalize_order_stock', { p_order_id: orderId });
  } catch {
    // RPC may not be deployed yet — safe no-op
  }
}

async function releaseOrderStockAtomic(supabaseAdmin: SupabaseClient, orderId: string): Promise<void> {
  try {
    await supabaseAdmin.rpc('new_release_order_stock', { p_order_id: orderId });
  } catch {
    // RPC may not be deployed yet — safe no-op
  }
}

const fifoAllocationMutex = new FifoAllocationMutex();
let fallbackBatchSequenceCounter = 0;

function isMissingFifoSchemaError(err: any): boolean {
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? '');
  return (
    code === '42883' ||
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    /could not find the (function|table)|does not exist|schema cache/i.test(msg)
  );
}

function mapPreservationDbRowToRecord(row: any): FifoBatchRules.PreservationBatchRecord {
  const startIso = normalizeIsoDate(row.preservation_start_date ?? row.created_at ?? new Date());
  const configuredDuration = Number(row.preservation_duration_days ?? 0);
  const expectedIso = row.expected_completion_date
    ? normalizeIsoDate(row.expected_completion_date)
    : computeExpectedReleaseDate(startIso, configuredDuration > 0 ? configuredDuration : 14);
  const originalKg = roundKg(Math.max(0, Number(row.original_quantity_kg ?? row.actual_quantity_kg ?? 0)));
  const allocatedKg = roundKg(Math.max(0, Number(row.allocated_quantity_kg ?? 0)));
  const hasExplicitAvail = row.available_quantity_kg !== null && row.available_quantity_kg !== undefined;
  const availableKg = roundKg(
    Math.max(0, hasExplicitAvail ? Number(row.available_quantity_kg) : Math.max(0, originalKg - allocatedKg))
  );
  const fifoStatus = normalizeFifoStatus(
    row.fifo_status,
    row.maturation_status,
    availableKg,
    allocatedKg
  );
  const seqNum = Math.max(1, Number(row.batch_sequence ?? 1));
  const productName = String(row.product_name ?? 'Pickle Batch');
  const batchCode =
    row.preservation_batch_code && String(row.preservation_batch_code).trim()
      ? String(row.preservation_batch_code).trim()
      : formatPreservationBatchCode(productName, startIso, seqNum);
  const actualReleaseDate = row.actual_release_date
    ? normalizeIsoDate(row.actual_release_date)
    : fifoStatus === 'RELEASED' || fifoStatus === 'EXHAUSTED'
    ? normalizeIsoDate(row.released_at ?? row.updated_at ?? startIso)
    : null;

  return {
    id: String(row.id),
    batchCode,
    batchSequence: seqNum,
    manufacturerId: String(row.manufacturer_id ?? ''),
    productionBatchId: row.batch_id ? String(row.batch_id) : null,
    productId: String(row.product_id ?? ''),
    productName,
    recipeVersion: String(row.recipe_version ?? '1.0'),
    storageLocation: String(row.storage_location ?? 'Traditional Oil Seal Vat #3'),
    processDetails: String(row.process_details ?? 'Ceramic Barni Oil Immersion Curing'),
    remarks: String(row.remarks ?? ''),
    preservationStartDate: startIso,
    expectedReleaseDate: expectedIso,
    actualReleaseDate,
    releasedAt: row.released_at ? String(row.released_at) : null,
    preservationDurationDays:
      Number.isFinite(configuredDuration) && configuredDuration > 0
        ? Math.round(configuredDuration)
        : calculatePreservationDuration({
            preservationStartDate: startIso,
            expectedReleaseDate: expectedIso,
            actualReleaseDate,
            fifoStatus,
          }).totalPreservationDays,
    originalQuantityKg: originalKg,
    allocatedQuantityKg: allocatedKg,
    availableQuantityKg: availableKg,
    unitLabel: String(row.unit_label ?? 'kg'),
    fifoStatus,
    maturationStatus: String(row.maturation_status ?? mapFifoStatusToLegacyMaturationStatus(fifoStatus)),
    holdOrCancelReason: String(row.hold_or_cancel_reason ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapBatchAllocationDbRow(row: any): CustomerOrderRules.OrderBatchAllocationSummary {
  const statusRaw = String(row.allocation_status ?? 'ALLOCATED').toUpperCase();
  const allocationStatus = (
    ['ALLOCATED', 'DISPATCHED', 'RESTORED', 'CANCELLED'].includes(statusRaw)
      ? statusRaw
      : 'ALLOCATED'
  ) as CustomerOrderRules.OrderBatchAllocationSummary['allocationStatus'];

  return {
    id: String(row.id),
    orderId: String(row.order_id),
    orderNumber: String(row.order_number || row.order_id),
    preservationRecordId: String(row.preservation_record_id),
    batchCode: String(row.preservation_batch_code || row.preservation_record_id),
    productionBatchId: row.production_batch_id ? String(row.production_batch_id) : null,
    productId: String(row.product_id ?? ''),
    productName: String(row.product_name ?? 'Pickle'),
    preservationStartDate: normalizeIsoDate(row.preservation_start_date ?? row.allocated_at),
    allocatedQuantityKg: roundKg(Number(row.allocated_quantity_kg ?? 0)),
    unit: String(row.unit ?? 'kg'),
    allocationStatus,
    dispatchReference: String(row.dispatch_reference ?? ''),
    allocatedAt: String(row.allocated_at ?? new Date().toISOString()),
    dispatchedAt: row.dispatched_at ? String(row.dispatched_at) : null,
    restoredAt: row.restored_at ? String(row.restored_at) : null,
  };
}

async function generateNextUniqueBatchCode(
  supabaseAdmin: SupabaseClient,
  productName: string,
  startDateIso: string
): Promise<{ batchCode: string; batchSequence: number }> {
  // Primary path: atomic PostgreSQL sequence RPC (safe under multi-instance concurrency)
  const rpcRes = await supabaseAdmin.rpc('new_generate_preservation_batch_code', {
    p_product_name: productName,
    p_start_date: startDateIso,
  });
  if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
    const code = String((rpcRes.data as any).batch_code ?? '').trim();
    const seq = Number((rpcRes.data as any).batch_sequence ?? 0);
    if (code && Number.isFinite(seq) && seq > 0) {
      return { batchCode: code, batchSequence: seq };
    }
  }

  // Serialized fallback when SQL migration has not yet been applied
  return fifoAllocationMutex.runExclusive(async () => {
    const { data: maxRow } = await supabaseAdmin
      .from('new_preservation_records')
      .select('batch_sequence')
      .order('batch_sequence', { ascending: false })
      .limit(1)
      .maybeSingle();

    const dbMax = Number(maxRow?.batch_sequence ?? 0);
    fallbackBatchSequenceCounter = Math.max(fallbackBatchSequenceCounter, Number.isFinite(dbMax) ? dbMax : 0) + 1;
    const seq = fallbackBatchSequenceCounter;
    return {
      batchCode: formatPreservationBatchCode(productName, startDateIso, seq),
      batchSequence: seq,
    };
  });
}

async function allocateOrderFifoBatchesAtomic(
  supabaseAdmin: SupabaseClient,
  params: {
    orderId: string;
    orderNumber: string;
    manufacturerId: string | null;
    items: CustomerOrderRules.OrderItemSnapshot[];
  }
): Promise<{ ok: boolean; allocations: CustomerOrderRules.OrderBatchAllocationSummary[]; error?: string }> {
  const fifoItems = params.items
    .map((item) => ({
      productId: item.productId,
      productName: item.name,
      requestedKg: roundKg((item.weightGrams * item.quantity) / 1000),
    }))
    .filter((i) => i.requestedKg > 0);

  if (fifoItems.length === 0) {
    return { ok: true, allocations: [] };
  }

  // 1. Primary path: atomic PostgreSQL RPC with SELECT ... FOR UPDATE locking
  try {
    const { data, error } = await supabaseAdmin.rpc('new_allocate_fifo_preservation_batches', {
      p_order_id: params.orderId,
      p_order_number: params.orderNumber,
      p_manufacturer_id: params.manufacturerId,
      p_items: fifoItems,
    });

    if (!error) {
      const rawAllocs = Array.isArray((data as any)?.allocations) ? (data as any).allocations : [];
      return {
        ok: true,
        allocations: rawAllocs.map((a: any) => ({
          id: String(a.id ?? `${params.orderId}-${a.batchCode}`),
          orderId: String(a.orderId ?? params.orderId),
          orderNumber: String(a.orderNumber ?? params.orderNumber),
          preservationRecordId: String(a.preservationRecordId ?? ''),
          batchCode: String(a.batchCode ?? ''),
          productionBatchId: a.productionBatchId ? String(a.productionBatchId) : null,
          productId: String(a.productId ?? ''),
          productName: String(a.productName ?? ''),
          preservationStartDate: normalizeIsoDate(a.preservationStartDate),
          allocatedQuantityKg: roundKg(Number(a.allocatedQuantityKg ?? 0)),
          unit: 'kg',
          allocationStatus: (a.allocationStatus || 'ALLOCATED') as CustomerOrderRules.OrderBatchAllocationSummary['allocationStatus'],
          dispatchReference: '',
          allocatedAt: String(a.allocatedAt ?? new Date().toISOString()),
          dispatchedAt: null,
          restoredAt: null,
        })),
      };
    }

    if (/INSUFFICIENT_FIFO_STOCK/i.test(String(error.message ?? ''))) {
      return {
        ok: false,
        allocations: [],
        error: String(error.message).replace(/^.*INSUFFICIENT_FIFO_STOCK:\s*/i, ''),
      };
    }

    if (!isMissingFifoSchemaError(error)) {
      return { ok: false, allocations: [], error: error.message };
    }
  } catch (err: any) {
    if (/INSUFFICIENT_FIFO_STOCK/i.test(String(err?.message ?? ''))) {
      return {
        ok: false,
        allocations: [],
        error: String(err.message).replace(/^.*INSUFFICIENT_FIFO_STOCK:\s*/i, ''),
      };
    }
  }

  // 2. Serialized mutex fallback if SQL RPC is not yet applied on the Supabase project
  return fifoAllocationMutex.runExclusive(async () => {
    let query = supabaseAdmin.from('new_preservation_records').select('*');
    if (params.manufacturerId) {
      query = query.eq('manufacturer_id', params.manufacturerId);
    }
    const { data: rows, error: rowsErr } = await query;
    if (rowsErr) {
      return { ok: true, allocations: [] };
    }

    const mappedBatches = (rows ?? []).map(mapPreservationDbRowToRecord);
    const plan = planFifoBatchAllocation(mappedBatches, fifoItems, { requireTrackedBatches: false });

    if (!plan.ok) {
      return { ok: false, allocations: [], error: plan.error };
    }
    if (plan.allocations.length === 0) {
      return { ok: true, allocations: [] };
    }

    const nowIso = new Date().toISOString();
    const updatedRollback: Array<{
      id: string;
      prevAlloc: number;
      prevAvail: number;
      prevStatus: string;
    }> = [];
    const createdAllocs: CustomerOrderRules.OrderBatchAllocationSummary[] = [];

    for (const step of plan.allocations) {
      const target = mappedBatches.find((b) => b.id === step.preservationRecordId);
      if (!target) continue;

      const { data: updRows, error: updErr } = await supabaseAdmin
        .from('new_preservation_records')
        .update({
          allocated_quantity_kg: step.nextAllocatedKg,
          available_quantity_kg: step.remainingAvailableKg,
          fifo_status: step.nextFifoStatus,
          maturation_status: mapFifoStatusToLegacyMaturationStatus(step.nextFifoStatus),
          updated_at: nowIso,
        })
        .eq('id', step.preservationRecordId)
        .eq('available_quantity_kg', step.previousAvailableKg)
        .select('id');

      if (updErr || !Array.isArray(updRows) || updRows.length === 0) {
        // Roll back previously mutated rows so partial commits never occur
        for (const rb of updatedRollback) {
          await supabaseAdmin
            .from('new_preservation_records')
            .update({
              allocated_quantity_kg: rb.prevAlloc,
              available_quantity_kg: rb.prevAvail,
              fifo_status: rb.prevStatus,
              updated_at: nowIso,
            })
            .eq('id', rb.id);
        }
        if (updErr && isMissingFifoSchemaError(updErr)) {
          return { ok: true, allocations: [] };
        }
        return { ok: false, allocations: [], error: 'Concurrent FIFO stock update detected. Please retry.' };
      }

      updatedRollback.push({
        id: step.preservationRecordId,
        prevAlloc: target.allocatedQuantityKg,
        prevAvail: step.previousAvailableKg,
        prevStatus: target.fifoStatus,
      });

      const { data: allocRow } = await supabaseAdmin
        .from('new_batch_allocations')
        .upsert(
          {
            order_id: params.orderId,
            order_number: params.orderNumber,
            manufacturer_id: target.manufacturerId || params.manufacturerId,
            preservation_record_id: step.preservationRecordId,
            preservation_batch_code: step.batchCode,
            production_batch_id: step.productionBatchId,
            product_id: step.productId,
            product_name: step.productName,
            preservation_start_date: step.preservationStartDate,
            allocated_quantity_kg: step.allocatedQuantityKg,
            unit: target.unitLabel || 'kg',
            allocation_status: 'ALLOCATED',
            allocated_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'order_id,preservation_record_id,product_id' }
        )
        .select('*')
        .maybeSingle();

      if (allocRow) {
        createdAllocs.push(mapBatchAllocationDbRow(allocRow));
      }
    }

    return { ok: true, allocations: createdAllocs };
  });
}

async function markOrderFifoAllocationsDispatchedAtomic(
  supabaseAdmin: SupabaseClient,
  orderId: string,
  dispatchRef = ''
): Promise<void> {
  try {
    const { error } = await supabaseAdmin.rpc('new_mark_fifo_allocations_dispatched', {
      p_order_id: orderId,
      p_dispatch_ref: dispatchRef,
    });
    if (!error) return;
    if (!isMissingFifoSchemaError(error)) {
      console.warn('[fifo] mark dispatched warning:', error.message);
      return;
    }
    await supabaseAdmin
      .from('new_batch_allocations')
      .update({
        allocation_status: 'DISPATCHED',
        dispatch_reference: dispatchRef || '',
        dispatched_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('order_id', orderId)
      .eq('allocation_status', 'ALLOCATED');
  } catch {
    // non-fatal pre-migration
  }
}

async function restoreOrderFifoAllocationsAtomic(
  supabaseAdmin: SupabaseClient,
  orderId: string
): Promise<void> {
  try {
    const { error } = await supabaseAdmin.rpc('new_restore_fifo_allocations_on_cancel', {
      p_order_id: orderId,
    });
    if (!error) return;
    if (!isMissingFifoSchemaError(error)) {
      console.warn('[fifo] restore on cancel warning:', error.message);
      return;
    }

    await fifoAllocationMutex.runExclusive(async () => {
      const { data: allocs } = await supabaseAdmin
        .from('new_batch_allocations')
        .select('*')
        .eq('order_id', orderId)
        .eq('allocation_status', 'ALLOCATED');

      const nowIso = new Date().toISOString();
      for (const alloc of allocs ?? []) {
        const qty = roundKg(Number(alloc.allocated_quantity_kg ?? 0));
        if (qty <= 0) continue;
        const { data: batch } = await supabaseAdmin
          .from('new_preservation_records')
          .select('*')
          .eq('id', alloc.preservation_record_id)
          .maybeSingle();

        if (batch) {
          const orig = roundKg(Number(batch.original_quantity_kg ?? batch.actual_quantity_kg ?? 0));
          const nextAlloc = roundKg(Math.max(0, Number(batch.allocated_quantity_kg ?? 0) - qty));
          const nextAvail = roundKg(Math.min(orig || Number(batch.available_quantity_kg ?? 0) + qty, Number(batch.available_quantity_kg ?? 0) + qty));
          const nextStatus =
            String(batch.fifo_status) === 'EXHAUSTED' && nextAvail > 0
              ? 'RELEASED'
              : batch.fifo_status;
          await supabaseAdmin
            .from('new_preservation_records')
            .update({
              allocated_quantity_kg: nextAlloc,
              available_quantity_kg: nextAvail,
              fifo_status: nextStatus,
              updated_at: nowIso,
            })
            .eq('id', batch.id);
        }

        await supabaseAdmin
          .from('new_batch_allocations')
          .update({
            allocation_status: 'RESTORED',
            restored_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', alloc.id);
      }
    });
  } catch {
    // non-fatal pre-migration
  }
}

async function loadBatchAllocationsForOrders(
  supabaseAdmin: SupabaseClient,
  orderIds: string[]
): Promise<Map<string, CustomerOrderRules.OrderBatchAllocationSummary[]>> {
  const map = new Map<string, CustomerOrderRules.OrderBatchAllocationSummary[]>();
  const cleanIds = Array.from(new Set(orderIds.filter(Boolean)));
  if (cleanIds.length === 0) return map;

  const { data, error } = await supabaseAdmin
    .from('new_batch_allocations')
    .select('*')
    .in('order_id', cleanIds)
    .order('preservation_start_date', { ascending: true })
    .order('allocated_at', { ascending: true });

  if (error || !Array.isArray(data)) return map;
  for (const row of data) {
    const mapped = mapBatchAllocationDbRow(row);
    const list = map.get(mapped.orderId) ?? [];
    list.push(mapped);
    map.set(mapped.orderId, list);
  }
  return map;
}

async function persistAuthoritativeInvoiceRow(
  supabaseAdmin: SupabaseClient,
  orderRow: {
    orderId: string;
    orderNumber: string;
    customerId: string;
    manufacturerId: string | null;
    invoiceNumber: string;
  },
  snapshot: CustomerOrderRules.AuthoritativeInvoiceSnapshot
): Promise<void> {
  const { error } = await supabaseAdmin.from('new_order_invoices').upsert(
    {
      order_id: orderRow.orderId,
      invoice_number: orderRow.invoiceNumber,
      customer_id: orderRow.customerId,
      manufacturer_id: orderRow.manufacturerId,
      invoice_snapshot: snapshot,
      subtotal: snapshot.subtotal,
      tax_amount: snapshot.taxAmount,
      delivery_charge: snapshot.deliveryCharge,
      discount_amount: snapshot.discountAmount,
      grand_total: snapshot.grandTotal,
      amount_paid: snapshot.amountPaid,
      amount_due: snapshot.amountDue,
      payment_method: snapshot.paymentMethod,
      payment_status: snapshot.paymentStatus,
      transaction_ref: snapshot.transactionRef || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'order_id' }
  );
  if (error && !isOrderSchemaMissingColumnOrTableError(error)) {
    console.warn('[orders] Unable to persist new_order_invoices row:', error.message);
  }
}

function hydrateManagedOrderRow(
  row: any,
  mfgDirectory: Map<string, ResolvedManufacturerInfo>,
  fallbackMfg?: ResolvedManufacturerInfo | null
): CustomerOrderRules.ManagedCustomerOrder {
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const items: CustomerOrderRules.OrderItemSnapshot[] = rawItems.map((it: any) => {
    const qty = Math.max(1, Math.floor(Number(it.quantity ?? 1)));
    const unitPrice = Math.max(0, Math.round(Number(it.unitPrice ?? it.unit_price ?? 0)));
    const sizeLabel = String(it.sizeLabel ?? it.size_label ?? '500 g');
    const weightGrams = Number(it.weightGrams ?? it.weight_grams ?? parseSizeWeightGrams(sizeLabel));
    return {
      productId: String(it.productId ?? it.product_id ?? ''),
      name: String(it.name ?? it.product_name ?? 'Pickle'),
      maker: String(it.maker ?? 'MA INTI PACHALLU'),
      sizeLabel,
      weightGrams,
      unitPrice,
      quantity: qty,
      lineTotal: Number(it.lineTotal ?? it.item_subtotal ?? unitPrice * qty),
      image: String(it.image ?? ''),
      manufacturerId: it.manufacturerId ?? it.manufacturer_id ?? row.manufacturer_id ?? null,
    };
  });

  const totalWeightGrams = items.reduce((sum, it) => sum + it.weightGrams * it.quantity, 0);
  const status = normalizeOrderStatus(row.status);
  const mfgId = row.manufacturer_id ? String(row.manufacturer_id) : fallbackMfg?.userId ?? null;
  const mfgInfo = (mfgId && mfgDirectory.get(mfgId)) || fallbackMfg || null;
  const orderNumber = String(row.order_number || row.id || 'PP-ORDER');
  const invoiceNumber = String(row.invoice_number || generateInvoiceNumber(orderNumber));
  const createdAt = String(row.created_at || new Date().toISOString());

  const timeline = buildOrderTrackingTimeline({
    status,
    createdAt,
    confirmedAt: row.confirmed_at ?? null,
    preparingAt: row.preparing_at ?? null,
    readyForDispatchAt: row.ready_for_dispatch_at ?? null,
    dispatchedAt: row.dispatched_at ?? null,
    outForDeliveryAt: row.out_for_delivery_at ?? null,
    deliveredAt: row.delivered_at ?? null,
    cancelledAt: row.cancelled_at ?? null,
    rejectedAt: row.rejected_at ?? null,
    returnedAt: row.returned_at ?? null,
    courierPartner: row.courier_partner ?? null,
    trackingId: row.tracking_id ?? null,
    deliveryConfirmationSource: row.delivery_confirmation_source ?? null,
    deliveryProofNote: row.delivery_proof_note ?? null,
  });

  return {
    id: String(row.id),
    orderNumber,
    checkoutGroupId: row.checkout_group_id ? String(row.checkout_group_id) : null,
    customerId: String(row.user_id ?? ''),
    customerProfileId: row.customer_profile_id ? String(row.customer_profile_id) : String(row.user_id ?? ''),
    customerName: String(row.customer_name || 'Customer'),
    customerPhone: String(row.customer_phone || ''),
    customerEmail: String(row.customer_email || ''),
    manufacturerId: mfgId,
    manufacturerProfileId: row.manufacturer_profile_id
      ? String(row.manufacturer_profile_id)
      : mfgInfo?.profileId ?? null,
    manufacturerName: mfgInfo?.businessName || items[0]?.maker || 'MA INTI PACHALLU Partner',
    status,
    statusLabel: getOrderStatusLabel(status),
    paymentMethod: String(row.payment_method || 'Cash on Delivery'),
    paymentStatus: String(row.payment_status || (row.paid_at ? 'SUCCESS' : 'PENDING')),
    transactionRef: String(row.razorpay_payment_id || row.razorpay_order_id || ''),
    deliveryAddress: String(row.address || ''),
    dateLabel: String(row.date_label || createdAt.slice(0, 10)),
    expectedDate: String(row.expected_date || ''),
    items,
    subtotal: Number(row.subtotal ?? 0),
    deliveryCharge: Number(row.delivery_charge ?? 0),
    discount: Number(row.discount ?? 0),
    tax: Number(row.tax ?? 0),
    total: Number(row.total ?? 0),
    totalWeightGrams,
    totalWeightLabel: formatWeightFromGrams(totalWeightGrams),
    invoiceNumber,
    courierPartner: String(row.courier_partner || ''),
    trackingId: String(row.tracking_id || ''),
    dispatchNotes: String(row.dispatch_notes || ''),
    deliveryConfirmationSource: String(row.delivery_confirmation_source || ''),
    deliveryProofNote: String(row.delivery_proof_note || ''),
    createdAt,
    confirmedAt: row.confirmed_at ?? null,
    preparingAt: row.preparing_at ?? null,
    readyForDispatchAt: row.ready_for_dispatch_at ?? null,
    dispatchedAt: row.dispatched_at ?? null,
    outForDeliveryAt: row.out_for_delivery_at ?? null,
    deliveredAt: row.delivered_at ?? null,
    cancelledAt: row.cancelled_at ?? null,
    rejectedAt: row.rejected_at ?? null,
    returnedAt: row.returned_at ?? null,
    timeline,
  };
}

// Customer Razorpay post-verification enrichment is handled inside supabase/functions/verify-payment & check-payment-status.

// 1. POST /api/customer-orders/place — Authoritative COD / direct Customer Order Placement
app.post(
  '/api/customer-orders/place',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerUser = req.callerUser!;
      const callerId = callerUser.id;

      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      const address = String(req.body?.address ?? '').trim();
      const paymentMethod = String(req.body?.paymentMethod ?? 'Cash on Delivery').trim() || 'Cash on Delivery';
      const promoCode = String(req.body?.promoCode ?? '').trim();
      const deliveryCharge = Math.max(0, Math.round(Number(req.body?.deliveryCharge ?? 0)));

      if (!address || address.length < 5) {
        res.status(400).json({ ok: false, error: 'Please provide a complete delivery address.' });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ ok: false, error: 'Your cart is empty. Please add at least one pickle.' });
        return;
      }

      // Fetch authoritative prices & ownership from Supabase customer_products
      const requestedProductIds: string[] = Array.from(
        new Set<string>(rawItems.map((it: any) => String(it?.productId ?? '')).filter(Boolean))
      );
      const { data: catalogRows } = await supabaseAdmin
        .from('customer_products')
        .select('id, name, maker, weight_label, price, image_url')
        .in('id', requestedProductIds);

      const catalogMap = new Map<string, any>();
      for (const row of catalogRows ?? []) {
        catalogMap.set(String(row.id), row);
      }

      const { productToMfg, directory, primaryMfg } = await resolveProductManufacturerAssignments(
        supabaseAdmin,
        requestedProductIds
      );

      // Build authoritative line items (never blindly trust client-tampered prices when catalog price exists)
      const enrichedInputItems = rawItems.map((it: any) => {
        const pid = String(it?.productId ?? '').trim();
        const cat = catalogMap.get(pid);
        const assignedMfg = productToMfg.get(pid) || primaryMfg;
        const sizeLabel = String(it?.sizeLabel || cat?.weight_label || '500 g');
        // Compute authoritative price scaled cleanly by weight if size differs from base catalog pack
        let authoritativeUnitPrice = Math.round(Number(it?.unitPrice ?? 0));
        if (cat && Number(cat.price) > 0) {
          const baseGrams = parseSizeWeightGrams(cat.weight_label || '500 g');
          const reqGrams = parseSizeWeightGrams(sizeLabel);
          if (baseGrams > 0 && reqGrams > 0 && reqGrams !== baseGrams) {
            authoritativeUnitPrice = Math.max(1, Math.round((Number(cat.price) * reqGrams) / baseGrams));
          } else {
            authoritativeUnitPrice = Math.round(Number(cat.price));
          }
        }

        return {
          productId: pid,
          name: String(cat?.name || it?.name || 'Pickle'),
          maker: String(assignedMfg?.businessName || cat?.maker || it?.maker || 'MA INTI PACHALLU'),
          sizeLabel,
          unitPrice: authoritativeUnitPrice,
          quantity: Math.floor(Number(it?.quantity ?? 0)),
          image: String(it?.image || cat?.image_url || ''),
          manufacturerId: assignedMfg?.userId ?? null,
        };
      });

      // Calculate authoritative totals (no invented GST — taxRate = 0 unless explicitly configured)
      let totals: CustomerOrderRules.AuthoritativeTotalsResult;
      try {
        totals = calculateAuthoritativeOrderTotals({
          items: enrichedInputItems,
          promoCode,
          deliveryCharge,
          taxRate: 0,
        });
      } catch (calcErr: any) {
        res.status(400).json({ ok: false, error: calcErr?.message || 'Invalid order items.' });
        return;
      }

      // Live Out-of-Stock & Finished Stock guard
      try {
        const liveProducts = await fetchLiveProductStockMetrics(supabaseAdmin);
        const stockValidation = validateCartAvailability(
          totals.items.map((i) => ({
            productId: i.productId,
            name: i.name,
            sizeLabel: i.sizeLabel,
            quantity: i.quantity,
          })),
          liveProducts.map((p: any) => ({
            id: p.id,
            name: p.name,
            isAvailable: p.isAvailable,
            manualOutOfStock: p.manualOutOfStock,
            activeBatchStockJars: p.hasTrackedFinishedLots ? p.saleableFinishedJars : undefined,
          }))
        );
        if (!stockValidation.valid) {
          res.status(409).json({
            ok: false,
            code: 'PRODUCT_OUT_OF_STOCK',
            error:
              stockValidation.summaryMessage ||
              'One or more pickles in your cart are currently Out of Stock or exceed available stock.',
            unavailableItems: stockValidation.unavailableItems,
          });
          return;
        }
      } catch (availErr: any) {
        console.warn('[customer-orders/place] Live availability check warning:', availErr?.message);
      }

      const customerSnap = await resolveCustomerProfileSnapshot(supabaseAdmin, callerUser, {
        customerName: typeof req.body?.customerName === 'string' ? req.body.customerName : undefined,
        customerPhone: typeof req.body?.customerPhone === 'string' ? req.body.customerPhone : undefined,
        customerEmail: typeof req.body?.customerEmail === 'string' ? req.body.customerEmail : undefined,
      });

      // Multi-manufacturer safe split without double-charging
      const buckets = groupCheckoutItemsByManufacturer(totals, primaryMfg?.userId ?? 'UNASSIGNED');
      const checkoutGroupId = buckets.length > 1 ? `GRP-${Date.now()}-${Math.floor(100 + Math.random() * 899)}` : null;
      const nowIso = new Date().toISOString();
      const dateLabel = nowIso.slice(0, 10);
      const expectedDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

      const createdOrders: CustomerOrderRules.ManagedCustomerOrder[] = [];

      for (const bucket of buckets) {
        const orderNumber = generateOrderNumber();
        const orderId = orderNumber;
        const invoiceNumber = generateInvoiceNumber(orderNumber);
        const mfgInfo =
          bucket.manufacturerId !== 'UNASSIGNED'
            ? directory.get(bucket.manufacturerId) || primaryMfg
            : primaryMfg;

        // Atomic stock reservation via FEFO RPC before inserting order
        const reserveRes = await reserveOrderStockAtomic(supabaseAdmin, orderId, bucket.items);
        if (!reserveRes.ok) {
          // Roll back any earlier bucket reservations if multi-manufacturer checkout fails mid-way
          for (const prev of createdOrders) {
            await releaseOrderStockAtomic(supabaseAdmin, prev.id);
          }
          res.status(409).json({
            ok: false,
            code: 'INSUFFICIENT_STOCK',
            error: reserveRes.error || 'Requested pickle quantity exceeds live available stock.',
          });
          return;
        }

        const initialTimeline = buildOrderTrackingTimeline({
          status: 'NEW_ORDER',
          createdAt: nowIso,
        });

        const fullOrderPayload: Record<string, any> = {
          id: orderId,
          order_number: orderNumber,
          checkout_group_id: checkoutGroupId,
          user_id: callerId,
          customer_profile_id: callerId,
          customer_name: customerSnap.name,
          customer_phone: customerSnap.phone,
          customer_email: customerSnap.email,
          manufacturer_id: mfgInfo?.userId ?? null,
          manufacturer_profile_id: mfgInfo?.profileId ?? null,
          date_label: dateLabel,
          status: 'NEW_ORDER',
          expected_date: expectedDate,
          items: bucket.items,
          subtotal: bucket.subtotal,
          delivery_charge: bucket.deliveryCharge,
          discount: bucket.discount,
          tax: bucket.tax,
          total: bucket.total,
          address,
          payment_method: paymentMethod,
          payment_status: 'PENDING',
          invoice_number: invoiceNumber,
          timeline: initialTimeline,
        };

        let insertedRow: any = null;
        const primaryInsert = await supabaseAdmin
          .from('customer_orders')
          .insert(fullOrderPayload)
          .select('*')
          .maybeSingle();

        if (!primaryInsert.error && primaryInsert.data) {
          insertedRow = primaryInsert.data;
        } else if (
          primaryInsert.error &&
          (isOrderSchemaMissingColumnOrTableError(primaryInsert.error) ||
            isCustomerOrdersCheckConstraintError(primaryInsert.error.message))
        ) {
          // Pre-migration fallback using original customer_orders columns (status='PENDING' maps cleanly to NEW_ORDER)
          const fallbackInsert = await supabaseAdmin
            .from('customer_orders')
            .insert({
              id: orderId,
              user_id: callerId,
              date_label: dateLabel,
              status: 'PENDING',
              expected_date: expectedDate,
              items: bucket.items,
              subtotal: bucket.subtotal,
              discount: bucket.discount,
              tax: bucket.tax,
              total: bucket.total,
              address,
              payment_method: paymentMethod,
              timeline: initialTimeline,
            })
            .select('*')
            .maybeSingle();
          if (fallbackInsert.error) {
            await releaseOrderStockAtomic(supabaseAdmin, orderId);
            res.status(500).json({ ok: false, error: fallbackInsert.error.message });
            return;
          }
          insertedRow = {
            ...fallbackInsert.data,
            order_number: orderNumber,
            manufacturer_id: mfgInfo?.userId ?? null,
            customer_name: customerSnap.name,
            customer_phone: customerSnap.phone,
            customer_email: customerSnap.email,
            invoice_number: invoiceNumber,
            delivery_charge: bucket.deliveryCharge,
          };
        } else if (primaryInsert.error) {
          await releaseOrderStockAtomic(supabaseAdmin, orderId);
          res.status(500).json({ ok: false, error: primaryInsert.error.message });
          return;
        }

        // Atomic FIFO preservation batch allocation (oldest RELEASED batch first; multi-batch split; all-or-nothing)
        const fifoRes = await allocateOrderFifoBatchesAtomic(supabaseAdmin, {
          orderId,
          orderNumber,
          manufacturerId: mfgInfo?.userId ?? null,
          items: bucket.items,
        });
        if (!fifoRes.ok) {
          // Roll back this order and any earlier bucket orders cleanly so no partial unallocated order commits
          await supabaseAdmin.from('customer_orders').delete().eq('id', orderId);
          await releaseOrderStockAtomic(supabaseAdmin, orderId);
          for (const prev of createdOrders) {
            await restoreOrderFifoAllocationsAtomic(supabaseAdmin, prev.id);
            await releaseOrderStockAtomic(supabaseAdmin, prev.id);
            await supabaseAdmin.from('customer_orders').delete().eq('id', prev.id);
          }
          res.status(409).json({
            ok: false,
            code: 'INSUFFICIENT_STOCK',
            error: fifoRes.error || 'Insufficient released FIFO preservation batch stock for this order.',
          });
          return;
        }

        // Insert immutable order_items snapshot rows
        for (const item of bucket.items) {
          const itemPayload: Record<string, any> = {
            order_id: orderId,
            product_id: item.productId,
            product_name: item.name,
            maker: item.maker,
            size_label: item.sizeLabel,
            unit_price: item.unitPrice,
            quantity: item.quantity,
            image: item.image,
            manufacturer_id: mfgInfo?.userId ?? null,
            item_subtotal: item.lineTotal,
            weight_grams: item.weightGrams,
          };
          const { error: itemErr } = await supabaseAdmin
            .from('order_items')
            .upsert(itemPayload, { onConflict: 'order_id,product_id,size_label' });
          if (itemErr && isOrderSchemaMissingColumnOrTableError(itemErr)) {
            await supabaseAdmin.from('order_items').upsert(
              {
                order_id: orderId,
                product_id: item.productId,
                product_name: item.name,
                maker: item.maker,
                size_label: item.sizeLabel,
                unit_price: item.unitPrice,
                quantity: item.quantity,
                image: item.image,
              },
              { onConflict: 'order_id,product_id,size_label' }
            );
          }
        }

        // Persist authoritative shared invoice snapshot
        const invoiceSnapshot = buildAuthoritativeInvoiceSnapshot({
          invoiceNumber,
          orderId,
          orderNumber,
          invoiceDate: nowIso,
          manufacturer: mfgInfo ?? {},
          customer: {
            name: customerSnap.name,
            phone: customerSnap.phone,
            email: customerSnap.email,
            deliveryAddress: address,
          },
          items: bucket.items,
          subtotal: bucket.subtotal,
          taxAmount: bucket.tax,
          deliveryCharge: bucket.deliveryCharge,
          discountAmount: bucket.discount,
          grandTotal: bucket.total,
          paymentMethod,
          paymentStatus: 'PENDING',
        });

        await persistAuthoritativeInvoiceRow(
          supabaseAdmin,
          {
            orderId,
            orderNumber,
            customerId: callerId,
            manufacturerId: mfgInfo?.userId ?? null,
            invoiceNumber,
          },
          invoiceSnapshot
        );

        // Deduplicated real notifications for Customer + assigned Manufacturer
        const itemSummary = bucket.items.map((i) => `${i.name} (${i.quantity}x${i.sizeLabel})`).join(', ');
        await upsertOrderNotification(supabaseAdmin, {
          userId: callerId,
          role: 'customer',
          icon: 'bag-check-outline',
          title: `Order ${orderNumber} Placed`,
          body: `Your order for ${itemSummary} (Rs. ${bucket.total}) has been sent to ${mfgInfo?.businessName || 'your manufacturer'}.`,
          targetRoute: `/customer/order/${orderId}`,
          eventKey: `order:${orderId}:customer:NEW_ORDER`,
        });

        if (mfgInfo?.userId) {
          await upsertOrderNotification(supabaseAdmin, {
            userId: mfgInfo.userId,
            role: 'manufacturer',
            icon: 'receipt-outline',
            title: `New Customer Order ${orderNumber}`,
            body: `${customerSnap.name} ordered ${itemSummary} · Total Rs. ${bucket.total} (${paymentMethod}).`,
            targetRoute: `/manufacturer/newCustomerOrderDetails?orderId=${encodeURIComponent(orderId)}`,
            eventKey: `order:${orderId}:manufacturer:NEW_ORDER`,
          });
        }

        createdOrders.push(hydrateManagedOrderRow(insertedRow, directory, mfgInfo));
      }

      // Clear customer's cart after successful order creation
      await supabaseAdmin.from('customer_cart_items').delete().eq('user_id', callerId);

      res.status(201).json({
        ok: true,
        order: createdOrders[0],
        orders: createdOrders,
        checkoutGroupId,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to place customer order.' });
    }
  }
);

// 2. GET /api/customer-orders/my-orders — Customer's own live order history
app.get(
  '/api/customer-orders/my-orders',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);

      const { data: rows, error } = await supabaseAdmin
        .from('customer_orders')
        .select('*')
        .eq('user_id', callerId)
        .order('created_at', { ascending: false });

      if (error) {
        res.status(500).json({ ok: false, error: error.message });
        return;
      }

      const orders = (rows ?? []).map((row) => hydrateManagedOrderRow(row, byUserId, primary));
      res.json({ ok: true, orders });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load your orders.' });
    }
  }
);

// 3. GET /api/manufacturer/customer-orders — Manufacturer's strictly scoped Customer Orders
//    Supports status filter, Sort by Pickle (?pickle=), and Sort by Customer (?customer=)
app.get(
  '/api/manufacturer/customer-orders',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const actor = await resolveProcurementActorContext(supabaseAdmin, callerId);

      if (!actor.isManufacturer && !actor.isAdmin) {
        res.status(403).json({
          ok: false,
          error: 'Only approved Manufacturer accounts can access Customer Orders.',
        });
        return;
      }

      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const isPrimaryMfg = primary?.userId === callerId;

      let rows: any[] = [];
      if (actor.isAdmin) {
        const { data, error } = await supabaseAdmin
          .from('customer_orders')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) {
          res.status(500).json({ ok: false, error: error.message });
          return;
        }
        rows = data ?? [];
      } else {
        // Strictly scope to this Manufacturer's orders (plus legacy pre-migration null-manufacturer_id rows ONLY for the primary manufacturer)
        const query = isPrimaryMfg
          ? supabaseAdmin
              .from('customer_orders')
              .select('*')
              .or(`manufacturer_id.eq.${callerId},manufacturer_id.is.null`)
              .order('created_at', { ascending: false })
          : supabaseAdmin
              .from('customer_orders')
              .select('*')
              .eq('manufacturer_id', callerId)
              .order('created_at', { ascending: false });

        const { data, error } = await query;
        if (!error) {
          rows = data ?? [];
        } else if (isOrderSchemaMissingColumnOrTableError(error)) {
          // Legacy pre-migration table without manufacturer_id column
          const legacyRes = isPrimaryMfg
            ? await supabaseAdmin.from('customer_orders').select('*').order('created_at', { ascending: false })
            : { data: [], error: null };
          rows = legacyRes.data ?? [];
        } else {
          res.status(500).json({ ok: false, error: error.message });
          return;
        }
      }

      // Enrich missing customer_name/phone from profiles table for older pre-migration orders
      const customerIds = Array.from(new Set(rows.map((r) => String(r.user_id ?? '')).filter(Boolean)));
      const customerProfMap = new Map<string, { full_name?: string; phone?: string }>();
      if (customerIds.length > 0) {
        const { data: profs } = await supabaseAdmin
          .from('profiles')
          .select('id, full_name, phone')
          .in('id', customerIds);
        for (const p of profs ?? []) {
          customerProfMap.set(String(p.id), { full_name: p.full_name, phone: p.phone });
        }
      }

      const allHydrated = rows.map((row) => {
        const prof = customerProfMap.get(String(row.user_id ?? ''));
        const patchedRow = {
          ...row,
          customer_name: row.customer_name || prof?.full_name || 'Customer',
          customer_phone: row.customer_phone || prof?.phone || '',
        };
        return hydrateManagedOrderRow(patchedRow, byUserId, byUserId.get(callerId) || primary);
      });

      const statusParam = typeof req.query?.status === 'string' ? req.query.status.trim().toUpperCase() : 'ALL';
      const pickleParam = typeof req.query?.pickle === 'string' ? req.query.pickle.trim() : '';
      const customerParam = typeof req.query?.customer === 'string' ? req.query.customer.trim() : '';

      const filteredOrders = filterManufacturerCustomerOrders(allHydrated, {
        status: statusParam === 'ALL' ? 'ALL' : normalizeOrderStatus(statusParam),
        pickleFilter: pickleParam,
        customerFilter: customerParam,
      });

      // Build dynamic Sort by Pickle options (all 56 catalog pickles + any ordered pickles)
      const { data: allCatalogPickles } = await supabaseAdmin
        .from('customer_products')
        .select('id, name')
        .order('name', { ascending: true });

      const pickleOptionMap = new Map<string, { productId: string; name: string; orderCount: number }>();
      for (const p of allCatalogPickles ?? []) {
        pickleOptionMap.set(String(p.name).toLowerCase(), {
          productId: String(p.id),
          name: String(p.name),
          orderCount: 0,
        });
      }
      for (const ord of allHydrated) {
        const seenInOrder = new Set<string>();
        for (const item of ord.items) {
          const key = item.name.toLowerCase();
          if (seenInOrder.has(key)) continue;
          seenInOrder.add(key);
          const existing = pickleOptionMap.get(key);
          if (existing) {
            existing.orderCount += 1;
          } else {
            pickleOptionMap.set(key, { productId: item.productId, name: item.name, orderCount: 1 });
          }
        }
      }

      const pickleOptions = Array.from(pickleOptionMap.values()).sort((a, b) => {
        if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount;
        return a.name.localeCompare(b.name);
      });

      // Build dynamic Sort by Customer options (unique customers who ordered)
      const customerOptionMap = new Map<string, { customerId: string; name: string; phone: string; orderCount: number }>();
      for (const ord of allHydrated) {
        const key = ord.customerId || ord.customerName.toLowerCase();
        const existing = customerOptionMap.get(key);
        if (existing) {
          existing.orderCount += 1;
        } else {
          customerOptionMap.set(key, {
            customerId: ord.customerId,
            name: ord.customerName,
            phone: ord.customerPhone,
            orderCount: 1,
          });
        }
      }
      const customerOptions = Array.from(customerOptionMap.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );

      const summary = {
        totalOrders: allHydrated.length,
        newOrders: allHydrated.filter((o) => o.status === 'NEW_ORDER').length,
        inProgress: allHydrated.filter((o) =>
          ['CONFIRMED', 'PREPARING', 'READY_FOR_DISPATCH'].includes(o.status)
        ).length,
        inTransit: allHydrated.filter((o) => ['DISPATCHED', 'OUT_FOR_DELIVERY'].includes(o.status)).length,
        delivered: allHydrated.filter((o) => o.status === 'DELIVERED').length,
      };

      // Attach FIFO batch allocation traceability for Manufacturer visibility
      const allocMap = await loadBatchAllocationsForOrders(
        supabaseAdmin,
        filteredOrders.map((o) => o.id)
      );
      const enrichedOrders = filteredOrders.map((o) => ({
        ...o,
        batchAllocations: allocMap.get(o.id) ?? [],
      }));

      res.json({
        ok: true,
        orders: enrichedOrders,
        pickleOptions,
        customerOptions,
        summary,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load Manufacturer Customer Orders.' });
    }
  }
);

// 4. PATCH /api/manufacturer/customer-orders/:id/status — Validated 7-stage lifecycle progression
app.patch(
  '/api/manufacturer/customer-orders/:id/status',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const orderId = String(req.params.id ?? '').trim();

      if (!orderId) {
        res.status(400).json({ ok: false, error: 'Order ID is required.' });
        return;
      }

      const actor = await resolveProcurementActorContext(supabaseAdmin, callerId);
      if (!actor.isManufacturer && !actor.isAdmin) {
        res.status(403).json({ ok: false, error: 'Only Manufacturers can update order fulfillment status.' });
        return;
      }

      const { data: existingRow, error: fetchErr } = await supabaseAdmin
        .from('customer_orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();

      if (fetchErr || !existingRow) {
        res.status(404).json({ ok: false, error: 'Customer order not found.' });
        return;
      }

      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const isPrimaryMfg = primary?.userId === callerId;
      const rowMfgId = existingRow.manufacturer_id ? String(existingRow.manufacturer_id) : null;

      // Strict tenant ownership check
      if (!actor.isAdmin && rowMfgId && rowMfgId !== callerId) {
        res.status(403).json({ ok: false, error: 'You are not authorized to manage another manufacturer’s order.' });
        return;
      }
      if (!actor.isAdmin && !rowMfgId && !isPrimaryMfg) {
        res.status(403).json({ ok: false, error: 'This order is not assigned to your manufacturing account.' });
        return;
      }

      const fromStatus = normalizeOrderStatus(existingRow.status);
      const toStatus = normalizeOrderStatus(req.body?.status);
      const courierPartner = typeof req.body?.courierPartner === 'string' ? req.body.courierPartner.trim() : '';
      const trackingId = typeof req.body?.trackingId === 'string' ? req.body.trackingId.trim() : '';
      const dispatchNotes = typeof req.body?.dispatchNotes === 'string' ? req.body.dispatchNotes.trim() : '';
      const deliveryConfirmationSource =
        typeof req.body?.deliveryConfirmationSource === 'string'
          ? req.body.deliveryConfirmationSource.trim().toUpperCase()
          : '';
      const deliveryProofNote =
        typeof req.body?.deliveryProofNote === 'string' ? req.body.deliveryProofNote.trim() : '';

      const validation = validateOrderStatusTransition({
        fromStatus,
        toStatus,
        actorRole: actor.isAdmin ? 'admin' : 'manufacturer',
        deliveryConfirmationSource,
      });

      if (!validation.allowed) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      const nowIso = new Date().toISOString();
      const stageTimestampCol: Record<string, string> = {
        CONFIRMED: 'confirmed_at',
        PREPARING: 'preparing_at',
        READY_FOR_DISPATCH: 'ready_for_dispatch_at',
        DISPATCHED: 'dispatched_at',
        OUT_FOR_DELIVERY: 'out_for_delivery_at',
        DELIVERED: 'delivered_at',
        CANCELLED: 'cancelled_at',
        REJECTED: 'rejected_at',
        RETURNED: 'returned_at',
      };

      const updatedFields: Record<string, any> = {
        status: toStatus,
        manufacturer_id: rowMfgId || callerId,
      };
      const tsCol = stageTimestampCol[toStatus];
      if (tsCol) {
        updatedFields[tsCol] = nowIso;
      }
      if (courierPartner) updatedFields.courier_partner = courierPartner;
      if (trackingId) updatedFields.tracking_id = trackingId;
      if (dispatchNotes) updatedFields.dispatch_notes = dispatchNotes;
      if (deliveryConfirmationSource) updatedFields.delivery_confirmation_source = deliveryConfirmationSource;
      if (deliveryProofNote) updatedFields.delivery_proof_note = deliveryProofNote;

      // Mark Cash on Delivery as collected/SUCCESS upon verified delivery
      const isCod = /cash|cod/i.test(String(existingRow.payment_method ?? ''));
      if (toStatus === 'DELIVERED' && isCod && String(existingRow.payment_status ?? '').toUpperCase() !== 'SUCCESS') {
        updatedFields.payment_status = 'SUCCESS';
        updatedFields.paid_at = nowIso;
      }

      const mergedPreview = { ...existingRow, ...updatedFields };
      updatedFields.timeline = buildOrderTrackingTimeline({
        status: toStatus,
        createdAt: mergedPreview.created_at,
        confirmedAt: mergedPreview.confirmed_at,
        preparingAt: mergedPreview.preparing_at,
        readyForDispatchAt: mergedPreview.ready_for_dispatch_at,
        dispatchedAt: mergedPreview.dispatched_at,
        outForDeliveryAt: mergedPreview.out_for_delivery_at,
        deliveredAt: mergedPreview.delivered_at,
        cancelledAt: mergedPreview.cancelled_at,
        rejectedAt: mergedPreview.rejected_at,
        returnedAt: mergedPreview.returned_at,
        courierPartner: mergedPreview.courier_partner,
        trackingId: mergedPreview.tracking_id,
        deliveryConfirmationSource: mergedPreview.delivery_confirmation_source,
        deliveryProofNote: mergedPreview.delivery_proof_note,
      });

      let savedRow: any = null;
      const updateRes = await supabaseAdmin
        .from('customer_orders')
        .update(updatedFields)
        .eq('id', orderId)
        .select('*')
        .maybeSingle();

      if (!updateRes.error && updateRes.data) {
        savedRow = updateRes.data;
      } else if (
        updateRes.error &&
        (isOrderSchemaMissingColumnOrTableError(updateRes.error) ||
          isCustomerOrdersCheckConstraintError(updateRes.error.message))
      ) {
        // Legacy pre-migration fallback mapping to original 6-status CHECK constraint
        const legacyStatusMap: Record<string, string> = {
          NEW_ORDER: 'PENDING',
          CONFIRMED: 'CONFIRMED',
          PREPARING: 'PACKING',
          READY_FOR_DISPATCH: 'PACKING',
          DISPATCHED: 'SHIPPED',
          OUT_FOR_DELIVERY: 'IN_TRANSIT',
          DELIVERED: 'DELIVERED',
          CANCELLED: 'CANCELLED',
          REJECTED: 'CANCELLED',
          RETURNED: 'CANCELLED',
        };
        const fallbackUpdate = await supabaseAdmin
          .from('customer_orders')
          .update({
            status: legacyStatusMap[toStatus] || 'CONFIRMED',
            timeline: updatedFields.timeline,
          })
          .eq('id', orderId)
          .select('*')
          .maybeSingle();
        if (fallbackUpdate.error) {
          res.status(500).json({ ok: false, error: fallbackUpdate.error.message });
          return;
        }
        savedRow = { ...fallbackUpdate.data, ...updatedFields };
      } else if (updateRes.error) {
        res.status(500).json({ ok: false, error: updateRes.error.message });
        return;
      }

      // Atomic stock finalization or release (including FIFO preservation batch ledger)
      if (validation.shouldFinalizeStock) {
        await finalizeOrderStockAtomic(supabaseAdmin, orderId);
        await markOrderFifoAllocationsDispatchedAtomic(
          supabaseAdmin,
          orderId,
          [courierPartner, trackingId].filter(Boolean).join(' · ')
        );
      } else if (validation.shouldReleaseStock) {
        await releaseOrderStockAtomic(supabaseAdmin, orderId);
        await restoreOrderFifoAllocationsAtomic(supabaseAdmin, orderId);
      }

      const hydrated = hydrateManagedOrderRow(savedRow, byUserId, byUserId.get(callerId) || primary);
      const orderAllocs = await loadBatchAllocationsForOrders(supabaseAdmin, [hydrated.id]);
      hydrated.batchAllocations = orderAllocs.get(hydrated.id) ?? [];

      // Update persisted invoice payment status if COD was collected on delivery
      if (toStatus === 'DELIVERED' && isCod) {
        const mfgInfo = byUserId.get(hydrated.manufacturerId || callerId) || primary;
        const updatedInvoice = buildAuthoritativeInvoiceSnapshot({
          invoiceNumber: hydrated.invoiceNumber,
          orderId: hydrated.id,
          orderNumber: hydrated.orderNumber,
          invoiceDate: hydrated.createdAt,
          manufacturer: mfgInfo ?? {},
          customer: {
            name: hydrated.customerName,
            phone: hydrated.customerPhone,
            email: hydrated.customerEmail,
            deliveryAddress: hydrated.deliveryAddress,
          },
          items: hydrated.items,
          subtotal: hydrated.subtotal,
          taxAmount: hydrated.tax,
          deliveryCharge: hydrated.deliveryCharge,
          discountAmount: hydrated.discount,
          grandTotal: hydrated.total,
          paymentMethod: hydrated.paymentMethod,
          paymentStatus: 'SUCCESS',
          transactionRef: hydrated.transactionRef || 'COD Collected on Delivery',
        });
        await persistAuthoritativeInvoiceRow(
          supabaseAdmin,
          {
            orderId: hydrated.id,
            orderNumber: hydrated.orderNumber,
            customerId: hydrated.customerId,
            manufacturerId: hydrated.manufacturerId ?? null,
            invoiceNumber: hydrated.invoiceNumber,
          },
          updatedInvoice
        );
      }

      // Deduplicated Customer Notification for every lifecycle milestone
      const notifCopy: Record<string, { title: string; body: string; icon: string }> = {
        CONFIRMED: {
          title: `Order ${hydrated.orderNumber} Confirmed`,
          body: `${hydrated.manufacturerName} confirmed your order and queued it for preparation.`,
          icon: 'checkmark-circle-outline',
        },
        PREPARING: {
          title: `Order ${hydrated.orderNumber} Being Prepared`,
          body: `Your pickles are freshly packed by ${hydrated.manufacturerName}.`,
          icon: 'cube-outline',
        },
        READY_FOR_DISPATCH: {
          title: `Order ${hydrated.orderNumber} Ready for Dispatch`,
          body: `Your pickle jars are sealed and ready for handover to delivery.`,
          icon: 'archive-outline',
        },
        DISPATCHED: {
          title: `Order ${hydrated.orderNumber} Dispatched`,
          body: [
            `Dispatched by ${hydrated.manufacturerName}.`,
            hydrated.courierPartner ? `Courier: ${hydrated.courierPartner}` : '',
            hydrated.trackingId ? `Tracking: ${hydrated.trackingId}` : '',
          ]
            .filter(Boolean)
            .join(' '),
          icon: 'car-outline',
        },
        OUT_FOR_DELIVERY: {
          title: `Order ${hydrated.orderNumber} Out for Delivery`,
          body: `Your pickles are out for delivery to ${hydrated.deliveryAddress}.`,
          icon: 'bicycle-outline',
        },
        DELIVERED: {
          title: `Order ${hydrated.orderNumber} Delivered`,
          body: `Delivered successfully! Open your order to view or download your PicklePro invoice.`,
          icon: 'gift-outline',
        },
        CANCELLED: {
          title: `Order ${hydrated.orderNumber} Cancelled`,
          body: `Your order has been cancelled and reserved stock released.`,
          icon: 'close-circle-outline',
        },
        REJECTED: {
          title: `Order ${hydrated.orderNumber} Rejected`,
          body: `${hydrated.manufacturerName} could not fulfill this order.`,
          icon: 'alert-circle-outline',
        },
      };

      const copy = notifCopy[toStatus] || {
        title: `Order ${hydrated.orderNumber} Updated`,
        body: `Status changed to ${getOrderStatusLabel(toStatus)}.`,
        icon: 'notifications-outline',
      };

      await upsertOrderNotification(supabaseAdmin, {
        userId: hydrated.customerId,
        role: 'customer',
        icon: copy.icon,
        title: copy.title,
        body: copy.body,
        targetRoute: `/customer/order/${hydrated.id}`,
        eventKey: `order:${hydrated.id}:customer:${toStatus}`,
      });

      res.json({ ok: true, order: hydrated });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update order status.' });
    }
  }
);

// 5. POST /api/customer-orders/:id/cancel — Customer cancellation before Preparing
app.post(
  '/api/customer-orders/:id/cancel',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const orderId = String(req.params.id ?? '').trim();

      const { data: existingRow, error: fetchErr } = await supabaseAdmin
        .from('customer_orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();

      if (fetchErr || !existingRow) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }
      if (String(existingRow.user_id) !== callerId) {
        res.status(403).json({ ok: false, error: 'You can only cancel your own orders.' });
        return;
      }

      const fromStatus = normalizeOrderStatus(existingRow.status);
      const validation = validateOrderStatusTransition({
        fromStatus,
        toStatus: 'CANCELLED',
        actorRole: 'customer',
      });
      if (!validation.allowed) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      const nowIso = new Date().toISOString();
      const updatedTimeline = buildOrderTrackingTimeline({
        status: 'CANCELLED',
        createdAt: existingRow.created_at,
        confirmedAt: existingRow.confirmed_at,
        cancelledAt: nowIso,
      });

      const updateRes = await supabaseAdmin
        .from('customer_orders')
        .update({ status: 'CANCELLED', cancelled_at: nowIso, timeline: updatedTimeline })
        .eq('id', orderId)
        .select('*')
        .maybeSingle();

      let savedRow = updateRes.data;
      if (updateRes.error && isOrderSchemaMissingColumnOrTableError(updateRes.error)) {
        const fb = await supabaseAdmin
          .from('customer_orders')
          .update({ status: 'CANCELLED', timeline: updatedTimeline })
          .eq('id', orderId)
          .select('*')
          .maybeSingle();
        savedRow = fb.data;
      } else if (updateRes.error) {
        res.status(500).json({ ok: false, error: updateRes.error.message });
        return;
      }

      await releaseOrderStockAtomic(supabaseAdmin, orderId);
      await restoreOrderFifoAllocationsAtomic(supabaseAdmin, orderId);

      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const hydrated = hydrateManagedOrderRow(savedRow || existingRow, byUserId, primary);

      if (hydrated.manufacturerId) {
        await upsertOrderNotification(supabaseAdmin, {
          userId: hydrated.manufacturerId,
          role: 'manufacturer',
          icon: 'close-circle-outline',
          title: `Order ${hydrated.orderNumber} Cancelled by Customer`,
          body: `${hydrated.customerName} cancelled order ${hydrated.orderNumber}. Reserved stock has been released.`,
          targetRoute: `/manufacturer/newCustomerOrderDetails?orderId=${encodeURIComponent(hydrated.id)}`,
          eventKey: `order:${hydrated.id}:manufacturer:CANCELLED`,
        });
      }

      res.json({ ok: true, order: hydrated });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to cancel order.' });
    }
  }
);

// Helper: Authoritative single-order access check & invoice loader shared by JSON + PDF endpoints
async function loadAuthorizedOrderAndInvoice(
  supabaseAdmin: SupabaseClient,
  callerId: string,
  orderId: string
): Promise<
  | { ok: true; order: CustomerOrderRules.ManagedCustomerOrder; invoice: CustomerOrderRules.AuthoritativeInvoiceSnapshot }
  | { ok: false; status: number; error: string }
> {
  const { data: row, error } = await supabaseAdmin
    .from('customer_orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (error || !row) {
    return { ok: false, status: 404, error: 'Order not found.' };
  }

  const actor = await resolveProcurementActorContext(supabaseAdmin, callerId);
  const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
  const isOwnerCustomer = String(row.user_id) === callerId;
  const isAssignedMfg =
    (row.manufacturer_id && String(row.manufacturer_id) === callerId) ||
    (!row.manufacturer_id && actor.isManufacturer && primary?.userId === callerId);

  if (!isOwnerCustomer && !isAssignedMfg && !actor.isAdmin) {
    return { ok: false, status: 403, error: 'You are not authorized to access this order or invoice.' };
  }

  // Enrich customer profile if missing on older order rows
  let patchedRow = row;
  if (!row.customer_name && row.user_id) {
    const { data: prof } = await supabaseAdmin
      .from('profiles')
      .select('full_name, phone')
      .eq('id', row.user_id)
      .maybeSingle();
    if (prof) {
      patchedRow = { ...row, customer_name: prof.full_name || 'Customer', customer_phone: prof.phone || '' };
    }
  }

  const order = hydrateManagedOrderRow(patchedRow, byUserId, primary);

  // Attach internal FIFO batch allocation traceability strictly for Manufacturer & Admin viewers
  if (isAssignedMfg || actor.isAdmin) {
    const allocMap = await loadBatchAllocationsForOrders(supabaseAdmin, [order.id]);
    order.batchAllocations = allocMap.get(order.id) ?? [];
  }

  // Check single persisted authoritative invoice snapshot first
  const { data: invRow, error: invErr } = await supabaseAdmin
    .from('new_order_invoices')
    .select('invoice_snapshot')
    .eq('order_id', orderId)
    .maybeSingle();

  if (!invErr && invRow?.invoice_snapshot && typeof invRow.invoice_snapshot === 'object') {
    return {
      ok: true,
      order,
      invoice: invRow.invoice_snapshot as CustomerOrderRules.AuthoritativeInvoiceSnapshot,
    };
  }

  // Deterministically construct & persist snapshot if order pre-dated new_order_invoices
  const mfgInfo = (order.manufacturerId && byUserId.get(order.manufacturerId)) || primary;
  const snapshot = buildAuthoritativeInvoiceSnapshot({
    invoiceNumber: order.invoiceNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    invoiceDate: order.createdAt,
    manufacturer: mfgInfo ?? {},
    customer: {
      name: order.customerName,
      phone: order.customerPhone,
      email: order.customerEmail,
      deliveryAddress: order.deliveryAddress,
    },
    items: order.items,
    subtotal: order.subtotal,
    taxAmount: order.tax,
    deliveryCharge: order.deliveryCharge,
    discountAmount: order.discount,
    grandTotal: order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    transactionRef: order.transactionRef,
  });

  await persistAuthoritativeInvoiceRow(
    supabaseAdmin,
    {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      manufacturerId: order.manufacturerId ?? null,
      invoiceNumber: order.invoiceNumber,
    },
    snapshot
  );

  return { ok: true, order, invoice: snapshot };
}

// 6. GET /api/customer-orders/:id/invoice — Shared authoritative invoice JSON
app.get(
  '/api/customer-orders/:id/invoice',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await loadAuthorizedOrderAndInvoice(
        req.supabaseAdmin!,
        req.callerUser!.id,
        String(req.params.id ?? '').trim()
      );
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, invoice: result.invoice, order: result.order });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load order invoice.' });
    }
  }
);

// 7. GET /api/customer-orders/:id/invoice.pdf — Shared downloadable PDF invoice
app.get(
  '/api/customer-orders/:id/invoice.pdf',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await loadAuthorizedOrderAndInvoice(
        req.supabaseAdmin!,
        req.callerUser!.id,
        String(req.params.id ?? '').trim()
      );
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error });
        return;
      }

      const pdfBytes = await generateOrderInvoicePdfBytes(result.invoice);
      const safeFileName = `PicklePro-Invoice-${result.invoice.invoiceNumber.replace(/[^A-Za-z0-9-_]/g, '')}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(Buffer.from(pdfBytes));
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to generate PDF invoice.' });
    }
  }
);

// 8. GET /api/customer-orders/:id — Single order detail (Customer or assigned Manufacturer)
app.get(
  '/api/customer-orders/:id',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await loadAuthorizedOrderAndInvoice(
        req.supabaseAdmin!,
        req.callerUser!.id,
        String(req.params.id ?? '').trim()
      );
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, order: result.order, invoice: result.invoice });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load order details.' });
    }
  }
);

// 9. GET /api/notifications/inbox & PATCH /api/notifications/:id/read
app.get(
  '/api/notifications/inbox',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const roleFilter = typeof req.query?.role === 'string' ? req.query.role.trim().toLowerCase() : '';

      let query = supabaseAdmin
        .from('notifications')
        .select('*')
        .eq('user_id', callerId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (roleFilter === 'customer' || roleFilter === 'manufacturer' || roleFilter === 'supplier') {
        query = query.eq('role', roleFilter);
      }

      const { data, error } = await query;
      if (error) {
        res.status(500).json({ ok: false, error: error.message });
        return;
      }

      res.json({
        ok: true,
        notifications: (data ?? []).map((n: any) => ({
          id: String(n.id),
          role: n.role,
          icon: String(n.icon || 'notifications-outline'),
          title: String(n.title || ''),
          body: String(n.body || ''),
          time: String(n.time_label || ''),
          targetRoute: n.target_route ? String(n.target_route) : undefined,
          unread: Boolean(n.unread),
          createdAt: n.created_at,
        })),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load notifications.' });
    }
  }
);

app.patch(
  '/api/notifications/:id/read',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const notifId = String(req.params.id ?? '').trim();

      const { error } = await supabaseAdmin
        .from('notifications')
        .update({ unread: false })
        .eq('id', notifId)
        .eq('user_id', callerId);

      if (error) {
        res.status(500).json({ ok: false, error: error.message });
        return;
      }
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update notification.' });
    }
  }
);

// ============================================================================
// CUSTOMER ORDER-BASED RETURN & REFUND TICKETS
// Reuses existing public.customer_returns table with strict ownership &
// delivered-eligibility enforcement.
// ============================================================================

app.get(
  '/api/customer-returns',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const { data, error } = await supabaseAdmin
        .from('customer_returns')
        .select('*')
        .eq('user_id', callerId)
        .order('created_at', { ascending: false });

      if (error) {
        res.status(500).json({ ok: false, error: error.message });
        return;
      }

      res.json({
        ok: true,
        returns: (data ?? []).map((row: any) => ({
          id: String(row.id),
          orderId: String(row.order_id),
          productName: String(row.product_name),
          reason: String(row.reason),
          notes: String(row.notes),
          status: row.status,
          image: row.image ?? undefined,
          createdAt: String(row.created_at_label || row.created_at || ''),
        })),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load return requests.' });
    }
  }
);

app.post(
  '/api/customer-returns',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const rawOrderId = String(body.orderId ?? '').trim();
      const productName = String(body.productName ?? '').trim();
      const reason = String(body.reason ?? '').trim();
      const notes = String(body.notes ?? '').trim();
      const image = typeof body.image === 'string' && body.image.trim() ? body.image.trim() : null;

      if (!rawOrderId) {
        res.status(400).json({ ok: false, error: 'Please select a valid order for your return request.' });
        return;
      }
      if (!productName) {
        res.status(400).json({ ok: false, error: 'Please select the item from your order.' });
        return;
      }
      if (!reason) {
        res.status(400).json({ ok: false, error: 'Please select a return reason.' });
        return;
      }
      if (!notes) {
        res.status(400).json({ ok: false, error: 'Please add brief details about the issue.' });
        return;
      }

      // Strictly verify the order exists and belongs to the authenticated customer
      const { data: ownedOrders, error: orderErr } = await supabaseAdmin
        .from('customer_orders')
        .select('id, user_id, order_number, status')
        .eq('user_id', callerId);

      if (orderErr) {
        res.status(500).json({ ok: false, error: orderErr.message });
        return;
      }

      const matchedOrder = (ownedOrders ?? []).find((row: any) => {
        const idVal = String(row.id ?? '').trim().toLowerCase();
        const numVal = String(row.order_number ?? '').trim().toLowerCase();
        const target = rawOrderId.toLowerCase();
        return idVal === target || (Boolean(numVal) && numVal === target);
      });

      if (!matchedOrder) {
        res.status(403).json({
          ok: false,
          error: 'Order not found in your account. You can only raise return tickets for your own orders.',
        });
        return;
      }

      const normalizedStatus = normalizeOrderStatus(matchedOrder.status);
      if (normalizedStatus !== 'DELIVERED') {
        res.status(400).json({
          ok: false,
          error: `Return & refund tickets can only be raised for delivered orders (current status: ${getOrderStatusLabel(normalizedStatus)}).`,
        });
        return;
      }

      const canonicalOrderId = String(matchedOrder.id);
      const canonicalOrderNumber = String(matchedOrder.order_number || matchedOrder.id);

      // Prevent duplicate return submissions for the same order & item
      const { data: existingReturns, error: existingErr } = await supabaseAdmin
        .from('customer_returns')
        .select('id, order_id, product_name, status')
        .eq('user_id', callerId);

      if (!existingErr && Array.isArray(existingReturns)) {
        const duplicate = existingReturns.find((r: any) => {
          const ref = String(r.order_id ?? '').trim().toLowerCase();
          const sameOrder =
            ref === canonicalOrderId.toLowerCase() || ref === canonicalOrderNumber.toLowerCase();
          const sameProduct =
            String(r.product_name ?? '').trim().toLowerCase() === productName.toLowerCase();
          return sameOrder && sameProduct;
        });

        if (duplicate) {
          res.status(409).json({
            ok: false,
            duplicate: true,
            error: `A return ticket (${duplicate.id}) has already been raised for this item in Order #${canonicalOrderNumber}.`,
          });
          return;
        }
      }

      const now = new Date();
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const createdAtLabel = `${String(now.getDate()).padStart(2, '0')} ${months[now.getMonth()]} ${now.getFullYear()}`;
      const returnId = `RET-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from('customer_returns')
        .insert({
          id: returnId,
          user_id: callerId,
          order_id: canonicalOrderNumber,
          product_name: productName,
          reason,
          notes,
          status: 'UNDER REVIEW',
          image,
          created_at_label: createdAtLabel,
        })
        .select('*')
        .single();

      if (insertErr) {
        res.status(500).json({ ok: false, error: insertErr.message });
        return;
      }

      res.status(201).json({
        ok: true,
        returnRequest: {
          id: String(inserted.id),
          orderId: String(inserted.order_id),
          productName: String(inserted.product_name),
          reason: String(inserted.reason),
          notes: String(inserted.notes),
          status: inserted.status,
          image: inserted.image ?? undefined,
          createdAt: String(inserted.created_at_label || createdAtLabel),
        },
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to submit return request.' });
    }
  }
);

// ============================================================================
// SUPPLIER <-> MANUFACTURER LIVE DELIVERY TRACKING SYSTEM
// Strict multi-manufacturer isolation, 5-stage sequential validation,
// audit history, Purchase Order status sync, and targeted notifications.
// ============================================================================

const DELIVERY_STAGE_MARKER_RE = /\[DELIVERY_STAGE:(ORDER_CONFIRMED|PREPARING|READY_FOR_DISPATCH|IN_TRANSIT|DELIVERED)\]/;

function mapDeliveryHistoryRow(row: any) {
  return {
    id: String(row.id),
    shipmentId: String(row.shipment_id),
    previousStatus: row.previous_status ? normalizeDeliveryStage(row.previous_status) : null,
    newStatus: normalizeDeliveryStage(row.new_status),
    updatedBy: String(row.updated_by),
    updatedByName: row.updated_by_name ? String(row.updated_by_name) : null,
    notes: row.notes ? String(row.notes) : null,
    vehicleDetails: row.vehicle_details ? String(row.vehicle_details) : null,
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapDeliveryShipmentRow(
  row: any,
  partyMap?: Map<string, any>,
  history?: any[]
) {
  const supId = String(row.supplier_user_id ?? '');
  const mfgId = String(row.manufacturer_user_id ?? '');
  const supInfo = partyMap?.get(supId);
  const mfgInfo = partyMap?.get(mfgId);

  return {
    id: String(row.id),
    purchaseOrderId: String(row.purchase_order_id),
    purchaseOrderItemId: row.purchase_order_item_id ? String(row.purchase_order_item_id) : null,
    supplierUserId: supId,
    manufacturerUserId: mfgId,
    supplierBusinessName:
      String(row.supplier_business_name ?? '').trim() ||
      supInfo?.supplierName ||
      supInfo?.fullName ||
      'Verified Supplier',
    manufacturerBusinessName:
      String(row.manufacturer_business_name ?? '').trim() ||
      mfgInfo?.manufacturerName ||
      mfgInfo?.fullName ||
      'Manufacturer Partner',
    productId: row.product_id ? String(row.product_id) : null,
    productName: String(row.product_name ?? 'Raw Material'),
    qualityGrade: row.quality_grade ? String(row.quality_grade) : 'Grade A',
    orderedQuantity: Number(row.ordered_quantity ?? 0),
    unit: String(row.unit ?? 'kg'),
    currentStatus: normalizeDeliveryStage(row.current_status),
    vehicleDetails: row.vehicle_details ? String(row.vehicle_details) : null,
    transporterName: row.transporter_name ? String(row.transporter_name) : null,
    driverContact: row.driver_contact ? String(row.driver_contact) : null,
    packagesInfo: row.packages_info ? String(row.packages_info) : null,
    originAddress: row.origin_address ? String(row.origin_address) : null,
    deliveryAddress: row.delivery_address ? String(row.delivery_address) : null,
    orderDate: row.order_date ? String(row.order_date) : null,
    expectedDeliveryDate: row.expected_delivery_date ? String(row.expected_delivery_date) : null,
    notes: row.notes ? String(row.notes) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    confirmedAt: row.confirmed_at ? String(row.confirmed_at) : String(row.created_at ?? ''),
    preparingAt: row.preparing_at ? String(row.preparing_at) : null,
    readyForDispatchAt: row.ready_for_dispatch_at ? String(row.ready_for_dispatch_at) : null,
    inTransitAt: row.in_transit_at ? String(row.in_transit_at) : null,
    deliveredAt: row.delivered_at ? String(row.delivered_at) : null,
    history: Array.isArray(history) ? history.map(mapDeliveryHistoryRow) : undefined,
    isFallbackMode: false,
  };
}

function mapPurchaseOrderToFallbackShipment(po: any, partyMap?: Map<string, any>) {
  const supId = String(po.supplier_user_id ?? po.fpo_id ?? '');
  const mfgId = String(po.manufacturer_id ?? '');
  const supInfo = partyMap?.get(supId);
  const mfgInfo = partyMap?.get(mfgId);
  const notesRaw = String(po.dispatch_notes ?? '');
  const markerMatch = notesRaw.match(DELIVERY_STAGE_MARKER_RE);
  const stage = markerMatch
    ? normalizeDeliveryStage(markerMatch[1])
    : mapPurchaseOrderStatusToInitialDeliveryStage(po.status);
  const cleanNotes = notesRaw.replace(DELIVERY_STAGE_MARKER_RE, '').trim() || null;
  const createdIso = String(po.created_at ?? new Date().toISOString());
  const updatedIso = String(po.updated_at ?? createdIso);
  const stageIdx = ['ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_DISPATCH', 'IN_TRANSIT', 'DELIVERED'].indexOf(stage);

  return {
    id: buildShipmentIdFromPo(String(po.id)),
    purchaseOrderId: String(po.id),
    purchaseOrderItemId: null,
    supplierUserId: supId,
    manufacturerUserId: mfgId,
    supplierBusinessName:
      String(po.fpo_name ?? '').trim() ||
      supInfo?.supplierName ||
      supInfo?.fullName ||
      'Verified Supplier',
    manufacturerBusinessName:
      String(po.manufacturer_name ?? '').trim() ||
      mfgInfo?.manufacturerName ||
      mfgInfo?.fullName ||
      'Manufacturer Partner',
    productId: po.ingredient_id ? String(po.ingredient_id) : null,
    productName: String(po.ingredient_name ?? po.raw_material ?? 'Raw Material'),
    qualityGrade: String(po.quality_grade ?? 'Grade A'),
    orderedQuantity: Number(po.quantity_ordered ?? po.quantity ?? 0),
    unit: String(po.unit ?? 'kg'),
    currentStatus: stage,
    vehicleDetails: po.dispatch_vehicle_ref ? String(po.dispatch_vehicle_ref) : null,
    transporterName: null,
    driverContact: null,
    packagesInfo: null,
    originAddress: supInfo?.location || 'Supplier Dispatch Warehouse',
    deliveryAddress: String(po.delivery_address ?? '').trim() || 'Manufacturer Plant Warehouse',
    orderDate: createdIso.slice(0, 10),
    expectedDeliveryDate: String(po.expected_delivery_date ?? po.delivery_by ?? '') || null,
    notes: cleanNotes,
    createdAt: createdIso,
    updatedAt: updatedIso,
    confirmedAt: createdIso,
    preparingAt: stageIdx >= 1 ? updatedIso : null,
    readyForDispatchAt: stageIdx >= 2 ? updatedIso : null,
    inTransitAt: stageIdx >= 3 ? String(po.dispatched_at ?? updatedIso) : null,
    deliveredAt: stageIdx >= 4 ? String(po.delivered_at ?? updatedIso) : null,
    history: [
      {
        id: `fallback-${po.id}-${stage}`,
        shipmentId: buildShipmentIdFromPo(String(po.id)),
        previousStatus: null,
        newStatus: stage,
        updatedBy: supId || mfgId,
        updatedByName: String(po.fpo_name ?? supInfo?.supplierName ?? 'Supplier'),
        notes: cleanNotes || `Synced from Purchase Order ${po.id}`,
        vehicleDetails: po.dispatch_vehicle_ref ? String(po.dispatch_vehicle_ref) : null,
        updatedAt: updatedIso,
      },
    ],
    isFallbackMode: true,
  };
}

async function sendTargetedDeliveryNotification(
  supabaseAdmin: SupabaseClient,
  shipment: ReturnType<typeof mapDeliveryShipmentRow>,
  stage: DeliveryTrackingRules.DeliveryStage
): Promise<void> {
  const notif = buildDeliveryStageNotification(shipment, stage);
  try {
    await supabaseAdmin.from('notifications').upsert(
      {
        id: `delivery-${shipment.id}-${stage}`,
        user_id: notif.recipientUserId,
        role: notif.recipientRole,
        icon: notif.icon,
        title: notif.title,
        body: notif.body,
        time_label: 'Just now',
        target_route: notif.targetRoute,
        unread: true,
      },
      { onConflict: 'id' }
    );
  } catch {
    // Non-blocking notification insert
  }
  try {
    await supabaseAdmin.from('procurement_notifications').insert({
      recipient_user_id: notif.recipientUserId,
      recipient_role: notif.recipientRole,
      event_type: notif.eventType,
      title: notif.title,
      body: notif.body,
      target_route: notif.targetRoute,
      reference_id: notif.referenceId,
    });
  } catch {
    // Table may not exist in older schemas
  }
}

async function ensureDeliveryShipmentForPurchaseOrder(
  supabaseAdmin: SupabaseClient,
  _userClient: SupabaseClient | null | undefined,
  actorId: string,
  po: any,
  partyMap?: Map<string, any>
): Promise<{ row: any | null; tableMissing: boolean }> {
  const supId = String(po.supplier_user_id ?? po.fpo_id ?? '').trim();
  const mfgId = String(po.manufacturer_id ?? '').trim();
  if (!UUID_RE.test(supId) || !UUID_RE.test(mfgId)) {
    return { row: null, tableMissing: false };
  }
  const poStatusUpper = String(po.status ?? '').toUpperCase();
  if (['CANCELLED', 'REJECTED'].includes(poStatusUpper)) {
    return { row: null, tableMissing: false };
  }

  const existingRes = await supabaseAdmin
    .from('new_delivery_shipments')
    .select('*')
    .eq('purchase_order_id', String(po.id))
    .is('purchase_order_item_id', null)
    .maybeSingle();

  if (existingRes.error) {
    if (isSupabaseMissingTableErr(existingRes.error)) {
      return { row: null, tableMissing: true };
    }
    return { row: null, tableMissing: false };
  }
  if (existingRes.data) {
    return { row: existingRes.data, tableMissing: false };
  }

  const supInfo = partyMap?.get(supId);
  const mfgInfo = partyMap?.get(mfgId);
  const initialStage = mapPurchaseOrderStatusToInitialDeliveryStage(po.status);
  const nowIso = new Date().toISOString();
  const createdIso = String(po.created_at ?? nowIso);
  const stageIdx = ['ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_DISPATCH', 'IN_TRANSIT', 'DELIVERED'].indexOf(initialStage);
  const shipmentId = buildShipmentIdFromPo(String(po.id));

  const payload = {
    id: shipmentId,
    purchase_order_id: String(po.id),
    purchase_order_item_id: null,
    supplier_user_id: supId,
    manufacturer_user_id: mfgId,
    supplier_business_name:
      String(po.fpo_name ?? '').trim() ||
      supInfo?.supplierName ||
      supInfo?.fullName ||
      'Verified Supplier',
    manufacturer_business_name:
      String(po.manufacturer_name ?? '').trim() ||
      mfgInfo?.manufacturerName ||
      mfgInfo?.fullName ||
      'Manufacturer Partner',
    product_id: po.ingredient_id ? String(po.ingredient_id) : null,
    product_name: String(po.ingredient_name ?? po.raw_material ?? 'Raw Material'),
    quality_grade: String(po.quality_grade ?? 'Grade A'),
    ordered_quantity: Math.max(Number(po.quantity_ordered ?? po.quantity ?? 1), 0.001),
    unit: String(po.unit ?? 'kg'),
    current_status: initialStage,
    vehicle_details: po.dispatch_vehicle_ref ? String(po.dispatch_vehicle_ref) : null,
    origin_address: supInfo?.location || 'Supplier Warehouse',
    delivery_address: String(po.delivery_address ?? '').trim() || 'Manufacturer Plant Warehouse',
    order_date: createdIso.slice(0, 10),
    expected_delivery_date:
      po.expected_delivery_date && /^\d{4}-\d{2}-\d{2}/.test(String(po.expected_delivery_date))
        ? String(po.expected_delivery_date).slice(0, 10)
        : null,
    notes: po.dispatch_notes ? String(po.dispatch_notes).replace(DELIVERY_STAGE_MARKER_RE, '').trim() : null,
    created_at: createdIso,
    updated_at: String(po.updated_at ?? createdIso),
    confirmed_at: createdIso,
    preparing_at: stageIdx >= 1 ? String(po.updated_at ?? nowIso) : null,
    ready_for_dispatch_at: stageIdx >= 2 ? String(po.dispatched_at ?? po.updated_at ?? nowIso) : null,
    in_transit_at: stageIdx >= 3 ? String(po.dispatched_at ?? po.updated_at ?? nowIso) : null,
    delivered_at: stageIdx >= 4 ? String(po.delivered_at ?? po.updated_at ?? nowIso) : null,
  };

  let insRes = await supabaseAdmin
    .from('new_delivery_shipments')
    .insert(payload)
    .select('*')
    .maybeSingle();

  // Handle possible shipment ID collision with unique suffix
  if (insRes.error && String(insRes.error.code ?? '') === '23505') {
    const retryExisting = await supabaseAdmin
      .from('new_delivery_shipments')
      .select('*')
      .eq('purchase_order_id', String(po.id))
      .is('purchase_order_item_id', null)
      .maybeSingle();
    if (retryExisting.data) {
      return { row: retryExisting.data, tableMissing: false };
    }
    const uniqueId = `${shipmentId}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    insRes = await supabaseAdmin
      .from('new_delivery_shipments')
      .insert({ ...payload, id: uniqueId })
      .select('*')
      .maybeSingle();
  }

  if (insRes.error) {
    if (isSupabaseMissingTableErr(insRes.error)) {
      return { row: null, tableMissing: true };
    }
    return { row: null, tableMissing: false };
  }

  if (insRes.data) {
    await supabaseAdmin.from('new_delivery_status_history').insert({
      shipment_id: String(insRes.data.id),
      previous_status: null,
      new_status: initialStage,
      updated_by: UUID_RE.test(actorId) ? actorId : supId,
      updated_by_name: payload.supplier_business_name,
      notes: `Purchase Order ${po.id} confirmed for delivery tracking.`,
      vehicle_details: payload.vehicle_details,
      updated_at: createdIso,
    });
  }

  return { row: insRes.data ?? null, tableMissing: false };
}

app.get(
  '/api/deliveries',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const role = String(req.query?.role ?? '').trim().toLowerCase();

      if (role !== 'supplier' && role !== 'manufacturer') {
        res.status(400).json({ ok: false, error: 'Query parameter role must be "supplier" or "manufacturer".' });
        return;
      }

      // 1. Load caller's real Purchase Orders so any newly confirmed PO is automatically provisioned
      let poQuery = supabaseAdmin
        .from('purchase_orders')
        .select('*')
        .order('created_at', { ascending: false });
      if (role === 'supplier') {
        poQuery = poQuery.or(`supplier_user_id.eq.${callerId},fpo_id.eq.${callerId}`);
      } else {
        poQuery = poQuery.eq('manufacturer_id', callerId);
      }

      let poRes = await poQuery;
      if (poRes.error && isHubMissingColumnErr(poRes.error)) {
        let fallbackPoQuery = supabaseAdmin
          .from('purchase_orders')
          .select('*')
          .order('created_at', { ascending: false });
        fallbackPoQuery =
          role === 'supplier'
            ? fallbackPoQuery.eq('fpo_id', callerId)
            : fallbackPoQuery.eq('manufacturer_id', callerId);
        poRes = await fallbackPoQuery;
      }

      const poRows = poRes.error ? [] : (poRes.data ?? []);
      const partyIds = poRows.flatMap((p: any) => [
        String(p.manufacturer_id ?? ''),
        String(p.supplier_user_id ?? p.fpo_id ?? ''),
      ]);
      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, partyIds);

      // 2. Query strictly scoped new_delivery_shipments for this role + user
      const shipRes = await supabaseAdmin
        .from('new_delivery_shipments')
        .select('*')
        .eq(role === 'supplier' ? 'supplier_user_id' : 'manufacturer_user_id', callerId)
        .order('updated_at', { ascending: false });

      if (shipRes.error && isSupabaseMissingTableErr(shipRes.error)) {
        // Migration not applied yet: serve live PO-backed records without any mock data
        const fallbackShipments = poRows
          .filter((p: any) => !['CANCELLED', 'REJECTED'].includes(String(p.status ?? '').toUpperCase()))
          .map((p: any) => mapPurchaseOrderToFallbackShipment(p, partyMap));

        res.json({
          ok: true,
          migrationPending: true,
          shipments: fallbackShipments,
        });
        return;
      }

      if (shipRes.error) {
        res.status(500).json({ ok: false, error: shipRes.error.message });
        return;
      }

      const existingRows = shipRes.data ?? [];
      const existingPoIds = new Set(existingRows.map((r: any) => String(r.purchase_order_id)));

      // Provision missing shipments for active POs that do not have a delivery record yet
      const provisionedRows: any[] = [];
      for (const po of poRows) {
        const pid = String(po.id);
        if (existingPoIds.has(pid)) continue;
        const created = await ensureDeliveryShipmentForPurchaseOrder(
          supabaseAdmin,
          req.userClient,
          callerId,
          po,
          partyMap
        );
        if (created.row) {
          provisionedRows.push(created.row);
        }
      }

      const allRows = [...provisionedRows, ...existingRows].sort(
        (a, b) =>
          new Date(String(b.updated_at ?? b.created_at ?? 0)).getTime() -
          new Date(String(a.updated_at ?? a.created_at ?? 0)).getTime()
      );

      // Resolve any party names missing from the PO list
      const allPartyIds = allRows.flatMap((r: any) => [
        String(r.supplier_user_id ?? ''),
        String(r.manufacturer_user_id ?? ''),
      ]);
      const fullPartyMap = await resolvePartyDisplayNames(
        supabaseAdmin,
        req.userClient,
        callerId,
        allPartyIds
      );

      const shipments = allRows.map((row: any) => mapDeliveryShipmentRow(row, fullPartyMap));

      res.json({
        ok: true,
        migrationPending: false,
        shipments,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load deliveries.' });
    }
  }
);

app.get(
  '/api/deliveries/:shipmentId',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const shipmentId = String(req.params.shipmentId ?? '').trim();

      if (!shipmentId) {
        res.status(400).json({ ok: false, error: 'Shipment ID is required.' });
        return;
      }

      // Try primary table by shipment id OR purchase_order_id
      let shipRes = await supabaseAdmin
        .from('new_delivery_shipments')
        .select('*')
        .or(`id.eq.${shipmentId},purchase_order_id.eq.${shipmentId}`)
        .limit(1)
        .maybeSingle();

      if (shipRes.error && isSupabaseMissingTableErr(shipRes.error)) {
        // Fallback lookup against real purchase_orders
        const poListRes = await supabaseAdmin
          .from('purchase_orders')
          .select('*')
          .or(`manufacturer_id.eq.${callerId},supplier_user_id.eq.${callerId},fpo_id.eq.${callerId}`);
        const matchPo = (poListRes.data ?? []).find(
          (p: any) => String(p.id) === shipmentId || buildShipmentIdFromPo(String(p.id)) === shipmentId
        );
        if (!matchPo) {
          res.status(404).json({ ok: false, error: 'Delivery shipment not found.' });
          return;
        }
        const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
          String(matchPo.manufacturer_id ?? ''),
          String(matchPo.supplier_user_id ?? matchPo.fpo_id ?? ''),
        ]);
        const mapped = mapPurchaseOrderToFallbackShipment(matchPo, partyMap);
        res.json({
          ok: true,
          migrationPending: true,
          shipment: mapped,
          history: mapped.history ?? [],
          canAdvance: mapped.supplierUserId === callerId && mapped.currentStatus !== 'DELIVERED',
        });
        return;
      }

      if (shipRes.error) {
        res.status(500).json({ ok: false, error: shipRes.error.message });
        return;
      }

      // If caller passed a purchaseOrderId that hasn't been provisioned yet, provision it on demand
      if (!shipRes.data && shipmentId.startsWith('PO-')) {
        const { data: poRow } = await supabaseAdmin
          .from('purchase_orders')
          .select('*')
          .eq('id', shipmentId)
          .maybeSingle();
        if (poRow) {
          const isParticipant =
            String(poRow.manufacturer_id ?? '') === callerId ||
            String(poRow.supplier_user_id ?? '') === callerId ||
            String(poRow.fpo_id ?? '') === callerId;
          if (!isParticipant) {
            res.status(403).json({ ok: false, error: 'Forbidden: you do not have access to this delivery.' });
            return;
          }
          const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
            String(poRow.manufacturer_id ?? ''),
            String(poRow.supplier_user_id ?? poRow.fpo_id ?? ''),
          ]);
          const created = await ensureDeliveryShipmentForPurchaseOrder(
            supabaseAdmin,
            req.userClient,
            callerId,
            poRow,
            partyMap
          );
          if (created.row) {
            shipRes = { data: created.row, error: null, count: null, status: 200, statusText: 'OK' } as any;
          }
        }
      }

      const row = shipRes.data;
      if (!row) {
        res.status(404).json({ ok: false, error: 'Delivery shipment not found.' });
        return;
      }

      if (
        !canActorViewDelivery({
          actorUserId: callerId,
          supplierUserId: String(row.supplier_user_id),
          manufacturerUserId: String(row.manufacturer_user_id),
        })
      ) {
        res.status(403).json({
          ok: false,
          error: 'Forbidden: you are not authorized to view this delivery shipment.',
        });
        return;
      }

      const [partyMap, histRes] = await Promise.all([
        resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
          String(row.supplier_user_id),
          String(row.manufacturer_user_id),
        ]),
        supabaseAdmin
          .from('new_delivery_status_history')
          .select('*')
          .eq('shipment_id', String(row.id))
          .order('updated_at', { ascending: false }),
      ]);

      const historyRows = histRes.error ? [] : (histRes.data ?? []);
      const mapped = mapDeliveryShipmentRow(row, partyMap, historyRows);

      res.json({
        ok: true,
        migrationPending: false,
        shipment: mapped,
        history: mapped.history ?? [],
        canAdvance: mapped.supplierUserId === callerId && mapped.currentStatus !== 'DELIVERED',
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load delivery details.' });
    }
  }
);

app.post(
  '/api/deliveries',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const body = req.body ?? {};
      const purchaseOrderId = String(body.purchaseOrderId ?? '').trim();
      const purchaseOrderItemId = body.purchaseOrderItemId
        ? String(body.purchaseOrderItemId).trim()
        : null;

      if (!purchaseOrderId) {
        res.status(400).json({ ok: false, error: 'purchaseOrderId is required.' });
        return;
      }

      const { data: po, error: poErr } = await supabaseAdmin
        .from('purchase_orders')
        .select('*')
        .eq('id', purchaseOrderId)
        .maybeSingle();

      if (poErr) {
        res.status(500).json({ ok: false, error: poErr.message });
        return;
      }
      if (!po) {
        res.status(404).json({ ok: false, error: 'Purchase Order not found.' });
        return;
      }

      const supId = String(po.supplier_user_id ?? po.fpo_id ?? '').trim();
      const mfgId = String(po.manufacturer_id ?? '').trim();
      if (callerId !== supId && callerId !== mfgId) {
        res.status(403).json({ ok: false, error: 'Forbidden: you are not a participant of this Purchase Order.' });
        return;
      }

      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        supId,
        mfgId,
      ]);

      if (!purchaseOrderItemId) {
        const ensured = await ensureDeliveryShipmentForPurchaseOrder(
          supabaseAdmin,
          req.userClient,
          callerId,
          po,
          partyMap
        );
        if (ensured.tableMissing) {
          res.status(200).json({
            ok: true,
            migrationPending: true,
            shipment: mapPurchaseOrderToFallbackShipment(po, partyMap),
          });
          return;
        }
        if (!ensured.row) {
          res.status(500).json({ ok: false, error: 'Unable to create delivery shipment for this Purchase Order.' });
          return;
        }
        res.status(201).json({
          ok: true,
          shipment: mapDeliveryShipmentRow(ensured.row, partyMap),
        });
        return;
      }

      // Multi-item Purchase Order: create independent shipment per item
      const shipmentId = buildShipmentIdFromPo(purchaseOrderId, purchaseOrderItemId);
      const nowIso = new Date().toISOString();
      const productName =
        String(body.productName ?? po.ingredient_name ?? po.raw_material ?? 'Raw Material').trim();
      const orderedQuantity = Number(body.orderedQuantity ?? po.quantity_ordered ?? po.quantity ?? 1);
      if (!Number.isFinite(orderedQuantity) || orderedQuantity <= 0) {
        res.status(400).json({ ok: false, error: 'orderedQuantity must be greater than zero.' });
        return;
      }

      const insertPayload = {
        id: shipmentId,
        purchase_order_id: purchaseOrderId,
        purchase_order_item_id: purchaseOrderItemId,
        supplier_user_id: supId,
        manufacturer_user_id: mfgId,
        supplier_business_name:
          String(po.fpo_name ?? '').trim() ||
          partyMap.get(supId)?.supplierName ||
          'Verified Supplier',
        manufacturer_business_name:
          String(po.manufacturer_name ?? '').trim() ||
          partyMap.get(mfgId)?.manufacturerName ||
          'Manufacturer Partner',
        product_id: body.productId ? String(body.productId) : null,
        product_name: productName,
        quality_grade: String(body.qualityGrade ?? po.quality_grade ?? 'Grade A'),
        ordered_quantity: orderedQuantity,
        unit: String(body.unit ?? po.unit ?? 'kg'),
        current_status: 'ORDER_CONFIRMED',
        delivery_address: String(body.deliveryAddress ?? po.delivery_address ?? 'Manufacturer Warehouse'),
        origin_address: String(body.originAddress ?? partyMap.get(supId)?.supplierName ?? 'Supplier Warehouse'),
        order_date: nowIso.slice(0, 10),
        confirmed_at: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
      };

      const { data: created, error: createErr } = await supabaseAdmin
        .from('new_delivery_shipments')
        .insert(insertPayload)
        .select('*')
        .single();

      if (createErr) {
        res.status(409).json({ ok: false, error: createErr.message });
        return;
      }

      await supabaseAdmin.from('new_delivery_status_history').insert({
        shipment_id: created.id,
        previous_status: null,
        new_status: 'ORDER_CONFIRMED',
        updated_by: callerId,
        updated_by_name: insertPayload.supplier_business_name,
        notes: `Item-level shipment created for PO ${purchaseOrderId} (${productName}).`,
        updated_at: nowIso,
      });

      const mapped = mapDeliveryShipmentRow(created, partyMap);
      await sendTargetedDeliveryNotification(supabaseAdmin, mapped, 'ORDER_CONFIRMED');

      res.status(201).json({ ok: true, shipment: mapped });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to create delivery shipment.' });
    }
  }
);

app.post(
  '/api/deliveries/:shipmentId/advance',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const shipmentId = String(req.params.shipmentId ?? '').trim();
      const body = req.body ?? {};

      const expectedNextStatus = body.expectedNextStatus
        ? normalizeDeliveryStage(body.expectedNextStatus)
        : null;
      const vehicleDetails = String(body.vehicleDetails ?? '').trim();
      const transporterName = String(body.transporterName ?? '').trim();
      const driverContact = String(body.driverContact ?? '').trim();
      const packagesInfo = String(body.packagesInfo ?? '').trim();
      const notes = String(body.notes ?? '').trim();

      if (!shipmentId) {
        res.status(400).json({ ok: false, error: 'Shipment ID is required.' });
        return;
      }

      const shipRes = await supabaseAdmin
        .from('new_delivery_shipments')
        .select('*')
        .eq('id', shipmentId)
        .maybeSingle();

      // Fallback mode if migration SQL hasn't been executed yet:
      // still enforces identical strict ownership & 5-stage sequential validation against real purchase_orders
      if (shipRes.error && isSupabaseMissingTableErr(shipRes.error)) {
        const poListRes = await supabaseAdmin
          .from('purchase_orders')
          .select('*')
          .or(`supplier_user_id.eq.${callerId},fpo_id.eq.${callerId},manufacturer_id.eq.${callerId}`);
        const matchPo = (poListRes.data ?? []).find(
          (p: any) => buildShipmentIdFromPo(String(p.id)) === shipmentId || String(p.id) === shipmentId
        );
        if (!matchPo) {
          res.status(404).json({ ok: false, error: 'Delivery shipment not found.' });
          return;
        }

        const supId = String(matchPo.supplier_user_id ?? matchPo.fpo_id ?? '');
        const mfgId = String(matchPo.manufacturer_id ?? '');
        const fallbackMapped = mapPurchaseOrderToFallbackShipment(matchPo);
        const validation = validateDeliveryTransition({
          currentStatus: fallbackMapped.currentStatus,
          targetStatus: expectedNextStatus,
          actorRole: callerId === supId ? 'supplier' : 'manufacturer',
          actorUserId: callerId,
          supplierUserId: supId,
          manufacturerUserId: mfgId,
        });

        if (!validation.ok || !validation.nextStatus) {
          res.status(validation.httpStatus).json({ ok: false, error: validation.error });
          return;
        }

        const nextStage = validation.nextStatus;
        const poNextStatus = mapDeliveryStageToPurchaseOrderStatus(nextStage);
        const nowIso = new Date().toISOString();
        const combinedNotes = `[DELIVERY_STAGE:${nextStage}]${notes ? ` ${notes}` : ''}`.trim();
        const extPatch: Record<string, any> = {
          status: poNextStatus,
          dispatch_notes: combinedNotes,
          updated_at: nowIso,
        };
        if (vehicleDetails) extPatch.dispatch_vehicle_ref = vehicleDetails;
        if (nextStage === 'IN_TRANSIT') extPatch.dispatched_at = nowIso;
        if (nextStage === 'DELIVERED') extPatch.delivered_at = nowIso;

        let updPo = await supabaseAdmin
          .from('purchase_orders')
          .update(extPatch)
          .eq('id', matchPo.id)
          .select('*')
          .single();
        if (updPo.error && isHubMissingColumnErr(updPo.error)) {
          updPo = await supabaseAdmin
            .from('purchase_orders')
            .update({ status: poNextStatus, updated_at: nowIso })
            .eq('id', matchPo.id)
            .select('*')
            .single();
        }
        if (updPo.error || !updPo.data) {
          res.status(500).json({ ok: false, error: updPo.error?.message || 'Unable to advance delivery stage.' });
          return;
        }

        const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
          supId,
          mfgId,
        ]);
        const updatedFallback = mapPurchaseOrderToFallbackShipment(updPo.data, partyMap);
        await sendTargetedDeliveryNotification(supabaseAdmin, updatedFallback, nextStage);

        res.json({
          ok: true,
          migrationPending: true,
          shipment: updatedFallback,
          history: updatedFallback.history ?? [],
        });
        return;
      }

      if (shipRes.error) {
        res.status(500).json({ ok: false, error: shipRes.error.message });
        return;
      }
      if (!shipRes.data) {
        res.status(404).json({ ok: false, error: 'Delivery shipment not found.' });
        return;
      }

      const row = shipRes.data;
      const currentStatus = normalizeDeliveryStage(row.current_status);
      const supplierUserId = String(row.supplier_user_id);
      const manufacturerUserId = String(row.manufacturer_user_id);

      const validation = validateDeliveryTransition({
        currentStatus,
        targetStatus: expectedNextStatus,
        actorRole: callerId === supplierUserId ? 'supplier' : 'manufacturer',
        actorUserId: callerId,
        supplierUserId,
        manufacturerUserId,
      });

      if (!validation.ok || !validation.nextStatus) {
        res.status(validation.httpStatus).json({ ok: false, error: validation.error });
        return;
      }

      const nextStage = validation.nextStatus;
      const stageDef = getStageDefinition(nextStage);
      const nowIso = new Date().toISOString();

      const updatePayload: Record<string, any> = {
        current_status: nextStage,
        [stageDef.dbTimestampColumn]: nowIso,
        updated_at: nowIso,
      };
      if (vehicleDetails) updatePayload.vehicle_details = vehicleDetails;
      if (transporterName) updatePayload.transporter_name = transporterName;
      if (driverContact) updatePayload.driver_contact = driverContact;
      if (packagesInfo) updatePayload.packages_info = packagesInfo;
      if (notes) updatePayload.notes = notes;

      // Update ONLY this single shipment scoped to the owning supplier
      const { data: updatedRow, error: updErr } = await supabaseAdmin
        .from('new_delivery_shipments')
        .update(updatePayload)
        .eq('id', shipmentId)
        .eq('supplier_user_id', callerId)
        .select('*')
        .single();

      if (updErr || !updatedRow) {
        res.status(500).json({ ok: false, error: updErr?.message || 'Failed to update delivery status.' });
        return;
      }

      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        supplierUserId,
        manufacturerUserId,
      ]);
      const actorName =
        partyMap.get(callerId)?.supplierName ||
        partyMap.get(callerId)?.fullName ||
        String(updatedRow.supplier_business_name ?? 'Supplier');

      // Record immutable status transition in delivery_status_history
      await supabaseAdmin.from('new_delivery_status_history').insert({
        shipment_id: shipmentId,
        previous_status: currentStatus,
        new_status: nextStage,
        updated_by: callerId,
        updated_by_name: actorName,
        notes: notes || `${stageDef.label} recorded by supplier.`,
        vehicle_details: updatedRow.vehicle_details ?? null,
        updated_at: nowIso,
      });

      // Sync linked Purchase Order status (never regresses already RECEIVED/COMPLETED POs)
      const { data: linkedPo } = await supabaseAdmin
        .from('purchase_orders')
        .select('id, status')
        .eq('id', String(updatedRow.purchase_order_id))
        .maybeSingle();

      if (
        linkedPo &&
        !['PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED', 'CANCELLED', 'REJECTED'].includes(
          String(linkedPo.status ?? '').toUpperCase()
        )
      ) {
        const poStatusSync = mapDeliveryStageToPurchaseOrderStatus(nextStage);
        const poPatch: Record<string, any> = {
          status: poStatusSync,
          updated_at: nowIso,
        };
        if (updatedRow.vehicle_details) poPatch.dispatch_vehicle_ref = updatedRow.vehicle_details;
        if (notes) poPatch.dispatch_notes = notes;
        if (nextStage === 'IN_TRANSIT') poPatch.dispatched_at = nowIso;
        if (nextStage === 'DELIVERED') poPatch.delivered_at = nowIso;

        const poUpd = await supabaseAdmin
          .from('purchase_orders')
          .update(poPatch)
          .eq('id', String(updatedRow.purchase_order_id));
        if (poUpd.error && isHubMissingColumnErr(poUpd.error)) {
          await supabaseAdmin
            .from('purchase_orders')
            .update({ status: poStatusSync, updated_at: nowIso })
            .eq('id', String(updatedRow.purchase_order_id));
        }
      }

      // Fetch updated history & send targeted Manufacturer notification
      const { data: histRows } = await supabaseAdmin
        .from('new_delivery_status_history')
        .select('*')
        .eq('shipment_id', shipmentId)
        .order('updated_at', { ascending: false });

      const mapped = mapDeliveryShipmentRow(updatedRow, partyMap, histRows ?? []);
      await sendTargetedDeliveryNotification(supabaseAdmin, mapped, nextStage);

      res.json({
        ok: true,
        migrationPending: false,
        shipment: mapped,
        history: mapped.history ?? [],
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to advance delivery status.' });
    }
  }
);

app.patch(
  '/api/deliveries/:shipmentId/details',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const shipmentId = String(req.params.shipmentId ?? '').trim();
      const body = req.body ?? {};

      const { data: row, error: fetchErr } = await supabaseAdmin
        .from('new_delivery_shipments')
        .select('*')
        .eq('id', shipmentId)
        .maybeSingle();

      if (fetchErr && isSupabaseMissingTableErr(fetchErr)) {
        res.status(503).json({
          ok: false,
          error: 'Run supabase/new_live_delivery_tracking_migration.sql to edit extended vehicle details.',
        });
        return;
      }
      if (fetchErr) {
        res.status(500).json({ ok: false, error: fetchErr.message });
        return;
      }
      if (!row) {
        res.status(404).json({ ok: false, error: 'Delivery shipment not found.' });
        return;
      }
      if (String(row.supplier_user_id) !== callerId) {
        res.status(403).json({
          ok: false,
          error: 'Forbidden: only the assigned Supplier can update transport details.',
        });
        return;
      }

      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (body.vehicleDetails !== undefined) patch.vehicle_details = String(body.vehicleDetails).trim() || null;
      if (body.transporterName !== undefined) patch.transporter_name = String(body.transporterName).trim() || null;
      if (body.driverContact !== undefined) patch.driver_contact = String(body.driverContact).trim() || null;
      if (body.packagesInfo !== undefined) patch.packages_info = String(body.packagesInfo).trim() || null;
      if (body.originAddress !== undefined) patch.origin_address = String(body.originAddress).trim() || null;
      if (body.deliveryAddress !== undefined) patch.delivery_address = String(body.deliveryAddress).trim() || null;
      if (body.notes !== undefined) patch.notes = String(body.notes).trim() || null;

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('new_delivery_shipments')
        .update(patch)
        .eq('id', shipmentId)
        .eq('supplier_user_id', callerId)
        .select('*')
        .single();

      if (updErr || !updated) {
        res.status(500).json({ ok: false, error: updErr?.message || 'Unable to update shipment details.' });
        return;
      }

      if (patch.vehicle_details) {
        await supabaseAdmin
          .from('purchase_orders')
          .update({ dispatch_vehicle_ref: patch.vehicle_details, updated_at: patch.updated_at })
          .eq('id', String(updated.purchase_order_id));
      }

      const partyMap = await resolvePartyDisplayNames(supabaseAdmin, req.userClient, callerId, [
        String(updated.supplier_user_id),
        String(updated.manufacturer_user_id),
      ]);

      res.json({
        ok: true,
        shipment: mapDeliveryShipmentRow(updated, partyMap),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update shipment details.' });
    }
  }
);

// ============================================================================
// MANUFACTURER PRESERVATION & MATURATION — FIFO BATCH MANAGEMENT & TRACEABILITY
// ============================================================================

app.get(
  '/api/manufacturer/preservation/batches',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const actor = await resolveProcurementActorContext(supabaseAdmin, callerId);
      if (!actor.isManufacturer && !actor.isAdmin) {
        res.status(403).json({
          ok: false,
          error: 'Only approved Manufacturers and Admins can access Preservation & Maturation batches.',
        });
        return;
      }

      const [presRes, prodBatchRes, allocRes, productsRes] = await Promise.all([
        supabaseAdmin
          .from('new_preservation_records')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('preservation_start_date', { ascending: true })
          .order('created_at', { ascending: true }),
        supabaseAdmin
          .from('production_batches')
          .select('*')
          .eq('owner_id', callerId)
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('new_batch_allocations')
          .select('*')
          .eq('manufacturer_id', callerId)
          .order('allocated_at', { ascending: false })
          .limit(200),
        supabaseAdmin
          .from('customer_products')
          .select('id, name')
          .order('name', { ascending: true }),
      ]);

      const rawPres = presRes.error ? [] : (presRes.data ?? []);
      const records = rawPres.map(mapPreservationDbRowToRecord).sort(compareBatchesFifo);
      const allocations = allocRes.error ? [] : (allocRes.data ?? []).map(mapBatchAllocationDbRow);
      const rankMap = computeFifoQueueRanks(records);

      const allocsByRecordId = new Map<string, CustomerOrderRules.OrderBatchAllocationSummary[]>();
      for (const a of allocations) {
        const list = allocsByRecordId.get(a.preservationRecordId) ?? [];
        list.push(a);
        allocsByRecordId.set(a.preservationRecordId, list);
      }

      const todayIso = normalizeIsoDate(new Date());
      const enrichedBatches = records.map((b) => ({
        ...b,
        duration: calculatePreservationDuration(
          {
            preservationStartDate: b.preservationStartDate,
            expectedReleaseDate: b.expectedReleaseDate,
            actualReleaseDate: b.actualReleaseDate,
            configuredDurationDays: b.preservationDurationDays,
            fifoStatus: b.fifoStatus,
          },
          todayIso
        ),
        fifoQueueRank: rankMap.get(b.id) ?? null,
        allocations: allocsByRecordId.get(b.id) ?? [],
      }));

      const linkedProductionIds = new Set(
        records.map((r) => r.productionBatchId).filter((v): v is string => Boolean(v))
      );
      const pendingProductionBatches = (prodBatchRes.error ? [] : (prodBatchRes.data ?? [])).filter(
        (b: any) => !linkedProductionIds.has(String(b.id))
      );

      res.json({
        ok: true,
        batches: enrichedBatches,
        pendingProductionBatches,
        allocations,
        summary: computePreservationDashboardSummary(records),
        catalogProducts: (productsRes.error ? [] : (productsRes.data ?? [])).map((p: any) => ({
          id: String(p.id),
          name: String(p.name),
        })),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load preservation batches.' });
    }
  }
);

app.post(
  '/api/manufacturer/preservation/batches',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const actor = await resolveProcurementActorContext(supabaseAdmin, callerId);
      if (!actor.isManufacturer && !actor.isAdmin) {
        res.status(403).json({
          ok: false,
          error: 'Only approved Manufacturers and Admins can create preservation batches.',
        });
        return;
      }

      const productionBatchId = req.body?.productionBatchId ? String(req.body.productionBatchId).trim() : null;
      const productIdInput = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
      const productNameInput = typeof req.body?.productName === 'string' ? req.body.productName.trim() : '';
      const recipeVersion = typeof req.body?.recipeVersion === 'string' ? req.body.recipeVersion.trim() || '1.0' : '1.0';
      const quantityKg = roundKg(Number(req.body?.quantityKg ?? 0));
      const durationDays = Math.max(1, Math.min(365, Math.round(Number(req.body?.durationDays ?? 14))));
      const startDateIso = normalizeIsoDate(req.body?.preservationStartDate || new Date());
      const expectedDateIso = computeExpectedReleaseDate(startDateIso, durationDays);
      const storageLocation =
        typeof req.body?.storageLocation === 'string' && req.body.storageLocation.trim()
          ? req.body.storageLocation.trim()
          : 'Traditional Oil Seal Vat #3';
      const processDetails =
        typeof req.body?.processDetails === 'string' && req.body.processDetails.trim()
          ? req.body.processDetails.trim()
          : `Ceramic Barni Oil Immersion Curing (${durationDays} days)`;
      const remarks = typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : '';

      if (!productNameInput) {
        res.status(400).json({ ok: false, error: 'Pickle product name is required.' });
        return;
      }
      if (!Number.isFinite(quantityKg) || quantityKg <= 0) {
        res.status(400).json({ ok: false, error: 'Preservation batch quantity must be greater than 0 kg.' });
        return;
      }

      // Resolve canonical product_id from production_batches or customer_products if omitted
      let resolvedProductId = productIdInput;
      if (productionBatchId) {
        const { data: prodBatch } = await supabaseAdmin
          .from('production_batches')
          .select('id, owner_id, product_id, product_name')
          .eq('id', productionBatchId)
          .maybeSingle();

        if (!prodBatch || (String(prodBatch.owner_id) !== callerId && !actor.isAdmin)) {
          res.status(404).json({ ok: false, error: 'Production batch not found for your account.' });
          return;
        }
        if (!resolvedProductId && prodBatch.product_id) {
          resolvedProductId = String(prodBatch.product_id);
        }
      }

      if (!resolvedProductId) {
        const { data: catMatch } = await supabaseAdmin
          .from('customer_products')
          .select('id')
          .ilike('name', productNameInput)
          .limit(1)
          .maybeSingle();
        if (catMatch?.id) {
          resolvedProductId = String(catMatch.id);
        }
      }

      const { batchCode, batchSequence } = await generateNextUniqueBatchCode(
        supabaseAdmin,
        productNameInput,
        startDateIso
      );
      const recordId = `PRES-${batchSequence}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const nowIso = new Date().toISOString();

      const fullPayload: Record<string, any> = {
        id: recordId,
        manufacturer_id: callerId,
        batch_id: productionBatchId,
        preservation_batch_code: batchCode,
        batch_sequence: batchSequence,
        product_id: resolvedProductId || null,
        product_name: productNameInput,
        recipe_version: recipeVersion,
        actual_quantity_kg: quantityKg,
        original_quantity_kg: quantityKg,
        allocated_quantity_kg: 0,
        available_quantity_kg: quantityKg,
        unit_label: 'kg',
        storage_location: storageLocation,
        process_details: processDetails,
        remarks,
        preservation_start_date: startDateIso,
        expected_completion_date: expectedDateIso,
        preservation_duration_days: durationDays,
        actual_release_date: null,
        released_at: null,
        fifo_status: 'PRESERVING',
        maturation_status: 'In Progress',
        hold_or_cancel_reason: '',
        created_at: nowIso,
        updated_at: nowIso,
      };

      let insertedRow: any = null;
      const primaryIns = await supabaseAdmin
        .from('new_preservation_records')
        .insert(fullPayload)
        .select('*')
        .maybeSingle();

      if (!primaryIns.error && primaryIns.data) {
        insertedRow = primaryIns.data;
      } else if (primaryIns.error && isMissingFifoSchemaError(primaryIns.error)) {
        // Legacy pre-migration fallback if new FIFO columns haven't been migrated yet
        if (!productionBatchId) {
          res.status(400).json({
            ok: false,
            error: 'Please apply supabase/new_fifo_batch_allocation.sql to create standalone preservation batches.',
          });
          return;
        }
        const legacyIns = await supabaseAdmin
          .from('new_preservation_records')
          .insert({
            id: recordId,
            manufacturer_id: callerId,
            batch_id: productionBatchId,
            product_name: productNameInput,
            recipe_version: recipeVersion,
            actual_quantity_kg: quantityKg,
            storage_location: storageLocation,
            process_details: processDetails,
            remarks,
            preservation_start_date: startDateIso,
            expected_completion_date: expectedDateIso,
            maturation_status: 'In Progress',
          })
          .select('*')
          .maybeSingle();
        if (legacyIns.error) {
          res.status(500).json({ ok: false, error: legacyIns.error.message });
          return;
        }
        insertedRow = { ...fullPayload, ...legacyIns.data };
      } else {
        res.status(500).json({ ok: false, error: primaryIns.error?.message || 'Unable to create preservation batch.' });
        return;
      }

      if (productionBatchId) {
        await supabaseAdmin
          .from('production_batches')
          .update({ status: 'PRESERVING', updated_at: nowIso })
          .eq('id', productionBatchId)
          .eq('owner_id', callerId);
      }

      const mapped = mapPreservationDbRowToRecord(insertedRow);
      res.status(201).json({
        ok: true,
        batch: {
          ...mapped,
          duration: calculatePreservationDuration({
            preservationStartDate: mapped.preservationStartDate,
            expectedReleaseDate: mapped.expectedReleaseDate,
            actualReleaseDate: mapped.actualReleaseDate,
            configuredDurationDays: mapped.preservationDurationDays,
            fifoStatus: mapped.fifoStatus,
          }),
          fifoQueueRank: null,
          allocations: [],
        },
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to create preservation batch.' });
    }
  }
);

app.patch(
  '/api/manufacturer/preservation/batches/:id/status',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;
      const recordId = String(req.params.id ?? '').trim();

      const actor = await resolveProcurementActorContext(supabaseAdmin, callerId);
      if (!actor.isManufacturer && !actor.isAdmin) {
        res.status(403).json({
          ok: false,
          error: 'Only approved Manufacturers and Admins can update preservation batch status.',
        });
        return;
      }

      const { data: existing, error: fetchErr } = await supabaseAdmin
        .from('new_preservation_records')
        .select('*')
        .eq('id', recordId)
        .maybeSingle();

      if (fetchErr || !existing) {
        res.status(404).json({ ok: false, error: 'Preservation batch not found.' });
        return;
      }

      if (!actor.isAdmin && String(existing.manufacturer_id) !== callerId) {
        res.status(403).json({ ok: false, error: 'You can only manage your own preservation batches.' });
        return;
      }

      const targetStatus = normalizeFifoStatus(req.body?.fifoStatus);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      const current = mapPreservationDbRowToRecord(existing);

      if (current.fifoStatus === 'CANCELLED' && targetStatus !== 'CANCELLED') {
        res.status(400).json({ ok: false, error: 'A cancelled batch cannot be reactivated or allocated.' });
        return;
      }
      if (targetStatus === 'CANCELLED' && current.allocatedQuantityKg > 0) {
        res.status(400).json({
          ok: false,
          error: 'Cannot cancel a batch that already has allocated orders. Put it On Hold instead.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const todayIso = normalizeIsoDate(nowIso);
      const nextLegacyStatus = mapFifoStatusToLegacyMaturationStatus(targetStatus);
      const patch: Record<string, any> = {
        fifo_status: targetStatus,
        maturation_status: nextLegacyStatus,
        updated_at: nowIso,
      };
      if (reason) {
        patch.hold_or_cancel_reason = reason;
      }

      if (targetStatus === 'RELEASED') {
        const approvedKg =
          req.body?.approvedQuantityKg !== undefined && Number(req.body.approvedQuantityKg) > 0
            ? roundKg(Number(req.body.approvedQuantityKg))
            : current.originalQuantityKg;
        if (approvedKg < current.allocatedQuantityKg) {
          res.status(400).json({
            ok: false,
            error: 'Approved quantity cannot be less than already allocated quantity.',
          });
          return;
        }
        const availKg = roundKg(Math.max(0, approvedKg - current.allocatedQuantityKg));
        patch.original_quantity_kg = approvedKg;
        patch.available_quantity_kg = availKg;
        patch.actual_release_date = current.actualReleaseDate ?? todayIso;
        patch.released_at = current.releasedAt ?? nowIso;
        patch.fifo_status = availKg <= 0 ? 'EXHAUSTED' : 'RELEASED';
      } else if (targetStatus === 'CANCELLED') {
        patch.available_quantity_kg = 0;
      }

      let updatedRow: any = null;
      const updRes = await supabaseAdmin
        .from('new_preservation_records')
        .update(patch)
        .eq('id', recordId)
        .select('*')
        .maybeSingle();

      if (!updRes.error && updRes.data) {
        updatedRow = updRes.data;
      } else if (updRes.error && isMissingFifoSchemaError(updRes.error)) {
        const legacyUpd = await supabaseAdmin
          .from('new_preservation_records')
          .update({ maturation_status: nextLegacyStatus, updated_at: nowIso })
          .eq('id', recordId)
          .select('*')
          .maybeSingle();
        if (legacyUpd.error) {
          res.status(500).json({ ok: false, error: legacyUpd.error.message });
          return;
        }
        updatedRow = { ...existing, ...patch, ...legacyUpd.data };
      } else {
        res.status(500).json({ ok: false, error: updRes.error?.message || 'Unable to update preservation batch.' });
        return;
      }

      // Sync linked production_batches status & finished stock availability seamlessly
      if (current.productionBatchId) {
        if (targetStatus === 'READY_FOR_RELEASE') {
          await supabaseAdmin
            .from('production_batches')
            .update({ status: 'READY_FOR_QA', updated_at: nowIso })
            .eq('id', current.productionBatchId)
            .eq('owner_id', callerId);
        } else if (targetStatus === 'RELEASED') {
          await supabaseAdmin
            .from('production_batches')
            .update({
              status: 'RELEASED',
              approved_quantity: patch.original_quantity_kg ?? current.originalQuantityKg,
              qa_approved_at: nowIso,
              updated_at: nowIso,
            })
            .eq('id', current.productionBatchId)
            .eq('owner_id', callerId);
        }
      }

      // Ensure product availability stays synced when releasing a batch
      if (targetStatus === 'RELEASED' && current.productId) {
        await supabaseAdmin
          .from('customer_products')
          .update({ is_available: true })
          .eq('id', current.productId);
      }

      const mapped = mapPreservationDbRowToRecord(updatedRow);
      res.json({
        ok: true,
        batch: {
          ...mapped,
          duration: calculatePreservationDuration({
            preservationStartDate: mapped.preservationStartDate,
            expectedReleaseDate: mapped.expectedReleaseDate,
            actualReleaseDate: mapped.actualReleaseDate,
            configuredDurationDays: mapped.preservationDurationDays,
            fifoStatus: mapped.fifoStatus,
          }),
          fifoQueueRank: null,
          allocations: [],
        },
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to update preservation status.' });
    }
  }
);

app.get(
  '/api/manufacturer/preservation/allocations',
  requireAuthenticatedSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const supabaseAdmin = req.supabaseAdmin!;
      const callerId = req.callerUser!.id;

      const actor = await resolveProcurementActorContext(supabaseAdmin, callerId);
      if (!actor.isManufacturer && !actor.isAdmin) {
        res.status(403).json({
          ok: false,
          error: 'Only approved Manufacturers and Admins can inspect batch allocation history.',
        });
        return;
      }

      const orderIdFilter = typeof req.query?.orderId === 'string' ? req.query.orderId.trim() : '';
      const batchCodeFilter = typeof req.query?.batchCode === 'string' ? req.query.batchCode.trim() : '';

      let query = supabaseAdmin
        .from('new_batch_allocations')
        .select('*')
        .order('allocated_at', { ascending: false })
        .limit(200);

      if (!actor.isAdmin) {
        query = query.eq('manufacturer_id', callerId);
      }
      if (orderIdFilter) {
        query = query.eq('order_id', orderIdFilter);
      }
      if (batchCodeFilter) {
        query = query.eq('preservation_batch_code', batchCodeFilter);
      }

      const { data, error } = await query;
      if (error) {
        if (isMissingFifoSchemaError(error)) {
          res.json({ ok: true, allocations: [] });
          return;
        }
        res.status(500).json({ ok: false, error: error.message });
        return;
      }

      res.json({
        ok: true,
        allocations: (data ?? []).map(mapBatchAllocationDbRow),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Unable to load batch allocation history.' });
    }
  }
);

let expoChild: ChildProcess | null = null;
let expoReady = false;

function startExpoDevServer(): void {
  const expoCliPath = require.resolve('expo/bin/cli');
  expoChild = spawn(
    process.execPath,
    [expoCliPath, 'start', '--web', '--port', String(EXPO_PORT)],
    {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        PORT: String(EXPO_PORT),
        BROWSER: 'none',
        CI: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    }
  );

  expoChild.stdout?.on('data', (chunk: Buffer) => {
    const text = chunk.toString();
    process.stdout.write(text);
    if (text.includes('Web is waiting on') || text.includes(`:${EXPO_PORT}`)) {
      expoReady = true;
    }
  });

  expoChild.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(chunk.toString());
  });

  expoChild.on('exit', (code) => {
    expoReady = false;
    if (code !== 0 && code !== null) {
      console.error(`Expo dev server exited with code ${code}`);
    }
  });
}

app.use('/api', (req: Request, res: Response) => {
  res.status(404).json({
    error: `API route ${req.method} ${req.originalUrl} not found.`,
  });
});

const publicDir = path.join(ROOT_DIR, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}

app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path.includes('/expo-router/assets/error')) {
    const errorPng = path.join(ROOT_DIR, 'node_modules/expo-router/assets/error.png');
    res.sendFile(errorPng);
    return;
  }
  next();
});

if (IS_PRODUCTION) {
  const distDir = path.join(ROOT_DIR, 'dist');
  app.use(express.static(distDir));
  app.use((_req: Request, res: Response) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  startExpoDevServer();

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (
      req.path.startsWith('/assets/aistudio/') ||
      req.path.startsWith('/assets/picklepro/')
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  const expoProxy = createProxyMiddleware({
    target: `http://127.0.0.1:${EXPO_PORT}`,
    changeOrigin: true,
    ws: false,
    on: {
      error: (_err, _req, res) => {
        if ('writeHead' in res && typeof res.writeHead === 'function' && !res.headersSent) {
          res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            '<!doctype html><html><head><meta http-equiv="refresh" content="2"><title>Starting PicklePro</title></head><body style="font-family:sans-serif;background:#FAF8F2;color:#173E29;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;"><p>Starting PicklePro web bundle...</p></body></html>'
          );
        }
      },
    },
  });

  app.use(async (_req: Request, _res: Response, next: NextFunction) => {
    if (expoReady) {
      next();
      return;
    }
    try {
      const probe = await fetch(`http://127.0.0.1:${EXPO_PORT}/`);
      if (probe.ok) {
        expoReady = true;
      }
    } catch {
      // Metro still booting; proxy error handler returns clean retry page
    }
    next();
  });

  app.use(expoProxy);
}

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`PicklePro server listening on http://0.0.0.0:${PORT}`);
});

function shutdown(): void {
  if (expoChild && !expoChild.killed) {
    expoChild.kill('SIGTERM');
  }
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
