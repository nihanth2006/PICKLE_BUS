import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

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

app.use('/api', express.json({ limit: '64kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  const supabaseAdmin = getSupabaseAdminClient();
  res.json({
    ok: true,
    inviteServiceConfigured: Boolean(supabaseAdmin),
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

if (IS_PRODUCTION) {
  const distDir = path.join(ROOT_DIR, 'dist');
  app.use(express.static(distDir));
  app.use((_req: Request, res: Response) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  startExpoDevServer();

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

const server = app.listen(PORT, () => {
  console.log(`PicklePro server listening on http://127.0.0.1:${PORT}`);
});

function shutdown(): void {
  if (expoChild && !expoChild.killed) {
    expoChild.kill('SIGTERM');
  }
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
