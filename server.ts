import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { GoogleGenAI, Type } from '@google/genai';

const require = createRequire(import.meta.url);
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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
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
      if (supabaseAdmin && token) {
        const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
        if (userErr || !userData.user) {
          res.status(401).json({ error: 'Invalid or expired authentication session.' });
          return;
        }
        const isAdmin = await isCallerSuperAdmin(supabaseAdmin, userData.user.id);
        if (!isAdmin) {
          const { data: prof } = await supabaseAdmin
            .from('customer_profiles')
            .select('role')
            .eq('id', userData.user.id)
            .maybeSingle();
          if (prof?.role && prof.role !== 'manufacturer' && prof.role !== 'admin') {
            res.status(403).json({ error: 'Manufacturer or Admin permissions required.' });
            return;
          }
        }
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.',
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
      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Gemini returned an unreadable OCR payload. Please retry.' });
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
        res.status(403).json({
          error:
            'Gemini API permission denied or invalid key. Please verify GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Gemini OCR rate limit reached. Please wait a few seconds and try again.',
        });
        return;
      }
      if (status === 503 || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
        res.status(503).json({
          error: 'Gemini Vision AI is temporarily busy. Please click Run AI OCR again in a moment.',
        });
        return;
      }
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
  }
);

app.use('/api', express.json({ limit: '64kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  const supabaseAdmin = getSupabaseAdminClient();
  res.json({
    ok: true,
    inviteServiceConfigured: Boolean(supabaseAdmin),
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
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
    const [profileRes, mfgRes] = await Promise.all([
      supabaseAdmin.from('customer_profiles').select('role').eq('id', userId).maybeSingle(),
      supabaseAdmin.from('manufacturer_profiles').select('status').eq('id', userId).maybeSingle(),
    ]);
    const role = profileRes.data?.role;
    const mfgStatus = mfgRes.data?.status;
    if (role !== 'manufacturer' && mfgStatus !== 'Approved') {
      res.status(403).json({ error: 'Approved Manufacturer account required.' });
      return;
    }
    if (mfgRes.data && mfgStatus !== 'Approved') {
      res.status(403).json({ error: `Manufacturer account status (${mfgStatus}) cannot release stock.` });
      return;
    }
  }

  req.callerUser = userData.user;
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
