import {
  EMAIL_REGEX,
  handleCors,
  isCallerSuperAdmin,
  jsonResponse,
  parseJsonBody,
  requireSuperAdmin,
  UUID_REGEX,
} from "../_shared/newSupabaseAuth.ts";

const VERIFICATION_ROLE_IDS = ["verification_admin", "manufacturer_verification_admin"];

async function listAllAuthUsersMap(supabaseAdmin: any): Promise<Map<string, any>> {
  const map = new Map<string, any>();
  let page = 1;
  while (page <= 10) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !Array.isArray(data?.users) || data.users.length === 0) break;
    for (const u of data.users) {
      map.set(u.id, u);
    }
    if (data.users.length < 200) break;
    page += 1;
  }
  return map;
}

async function findAuthUserByEmail(supabaseAdmin: any, email: string): Promise<any | null> {
  const target = email.toLowerCase();
  const map = await listAllAuthUsersMap(supabaseAdmin);
  for (const u of map.values()) {
    if (String(u.email ?? "").toLowerCase() === target) return u;
  }
  return null;
}

async function recordAdminActionAudit(
  supabaseAdmin: any,
  params: {
    actorUserId: string;
    targetUserId: string;
    action: string;
    detail: string;
  }
) {
  try {
    await supabaseAdmin.from("notifications").insert({
      id: `adm-audit-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      user_id: params.actorUserId,
      role: "admin",
      icon: "shield-checkmark-outline",
      title: `Admin Audit: ${params.action}`,
      body: params.detail.slice(0, 400),
      time_label: "Just now",
      target_route: "/manufacturer/admin-approvals",
      unread: false,
    });
  } catch {
    // Non-blocking audit trail
  }
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireSuperAdmin(req);
  if (!auth.ok) return auth.response;

  const { supabaseAdmin, user: caller } = auth;
  const body = await parseJsonBody<Record<string, any>>(req);
  const action = String(body.action ?? "list").trim().toLowerCase();

  try {
    if (action === "list") {
      const [rolesRes, adminUsersRes, profilesRes, authUsersMap] = await Promise.all([
        supabaseAdmin
          .from("platform_user_roles")
          .select("user_id, role_id, assigned_by, created_at")
          .in("role_id", ["verification_admin", "super_admin"]),
        supabaseAdmin.from("admin_users").select("user_id, email, created_at"),
        supabaseAdmin.from("customer_profiles").select("id, full_name, email, role, created_at"),
        listAllAuthUsersMap(supabaseAdmin),
      ]);

      if (rolesRes.error) {
        return jsonResponse({ ok: false, error: rolesRes.error.message }, 500);
      }

      const profilesById = new Map<string, any>();
      for (const p of profilesRes.data ?? []) {
        profilesById.set(p.id, p);
      }

      const superAdminIds = new Set<string>();
      for (const a of adminUsersRes.data ?? []) {
        superAdminIds.add(a.user_id);
      }
      for (const p of profilesRes.data ?? []) {
        if (p.role === "admin") superAdminIds.add(p.id);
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
        if (r.role_id === "super_admin") {
          superAdminIds.add(r.user_id);
          continue;
        }
        const existing = verificationMap.get(r.user_id);
        if (!existing || r.role_id === "verification_admin") {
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
            roleId: "super_admin",
            isSuperAdmin: true,
            assignedAt: prof?.created_at || new Date().toISOString(),
            assignedBy: null,
          });
        } else {
          verificationMap.get(superId)!.isSuperAdmin = true;
        }
      }

      const admins = Array.from(verificationMap.values())
        .map((entry) => {
          const authUser = authUsersMap.get(entry.userId);
          const profile = profilesById.get(entry.userId);
          const meta = (authUser?.user_metadata || {}) as Record<string, any>;
          const email = profile?.email || authUser?.email || "";
          const fullName =
            profile?.full_name ||
            meta.full_name ||
            (email ? email.split("@")[0] : "Verification Admin");
          const isConfirmed = Boolean(authUser?.email_confirmed_at || authUser?.last_sign_in_at);
          return {
            userId: entry.userId,
            fullName,
            email,
            roleId: entry.roleId,
            isSuperAdmin: entry.isSuperAdmin,
            status: entry.isSuperAdmin
              ? "Active"
              : isConfirmed
              ? "Active"
              : "Invitation Pending",
            assignedAt: entry.assignedAt,
            lastSignInAt: authUser?.last_sign_in_at ?? null,
          };
        })
        .sort((a, b) => {
          if (a.isSuperAdmin !== b.isSuperAdmin) return a.isSuperAdmin ? -1 : 1;
          return new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime();
        });

      return jsonResponse({ ok: true, admins });
    }

    if (action === "invite") {
      const rawName = typeof body.fullName === "string" ? body.fullName.trim() : "";
      const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

      if (rawName.length < 2 || rawName.length > 120) {
        return jsonResponse(
          { ok: false, error: "Enter the administrator name (2 to 120 characters)." },
          400
        );
      }
      if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
        return jsonResponse({ ok: false, error: "Enter a valid email address." }, 400);
      }

      const existingAuthUser = await findAuthUserByEmail(supabaseAdmin, rawEmail);

      if (rawEmail === "bnihanth27@gmail.com") {
        const { data: existingVerAdmins } = await supabaseAdmin
          .from("platform_user_roles")
          .select("user_id")
          .eq("role_id", "verification_admin");

        if (existingVerAdmins && existingVerAdmins.length > 0) {
          const activeId = existingVerAdmins[0].user_id;
          if (!existingAuthUser || existingAuthUser.id !== activeId) {
            return jsonResponse(
              {
                ok: false,
                error:
                  "Another user already holds the active Manufacturer Verification Admin role. Revoke their access first before assigning it to bnihanth27@gmail.com.",
              },
              400
            );
          }
        }
      }

      if (existingAuthUser) {
        const { data: existingRoles } = await supabaseAdmin
          .from("platform_user_roles")
          .select("role_id")
          .eq("user_id", existingAuthUser.id);

        const alreadyHasRole = (existingRoles ?? []).some(
          (r: any) => r.role_id === "verification_admin" || r.role_id === "super_admin"
        );

        if (alreadyHasRole) {
          return jsonResponse({
            ok: true,
            mode: "already_assigned",
            message: `${rawEmail} already has verification administrator access.`,
            admin: {
              userId: existingAuthUser.id,
              fullName: (existingAuthUser.user_metadata as any)?.full_name || rawName,
              email: existingAuthUser.email || rawEmail,
              roleId: "verification_admin",
              isSuperAdmin: false,
              status: existingAuthUser.email_confirmed_at ? "Active" : "Invitation Pending",
              assignedAt: new Date().toISOString(),
              lastSignInAt: existingAuthUser.last_sign_in_at ?? null,
            },
          });
        }

        const { error: assignErr } = await supabaseAdmin.from("platform_user_roles").upsert(
          {
            user_id: existingAuthUser.id,
            role_id: "verification_admin",
            assigned_by: caller.id,
          },
          { onConflict: "user_id,role_id" }
        );
        if (assignErr) {
          return jsonResponse({ ok: false, error: assignErr.message }, 500);
        }

        await recordAdminActionAudit(supabaseAdmin, {
          actorUserId: caller.id,
          targetUserId: existingAuthUser.id,
          action: "ASSIGN_VERIFICATION_ADMIN",
          detail: `Assigned verification_admin role to existing account ${rawEmail} (${existingAuthUser.id}).`,
        });

        return jsonResponse({
          ok: true,
          mode: "assigned_existing",
          message: `Assigned Manufacturer Verification Admin role to existing account ${rawEmail}.`,
          admin: {
            userId: existingAuthUser.id,
            fullName: (existingAuthUser.user_metadata as any)?.full_name || rawName,
            email: existingAuthUser.email || rawEmail,
            roleId: "verification_admin",
            isSuperAdmin: false,
            status: existingAuthUser.email_confirmed_at ? "Active" : "Invitation Pending",
            assignedAt: new Date().toISOString(),
            lastSignInAt: existingAuthUser.last_sign_in_at ?? null,
          },
        });
      }

      const originHeader = req.headers.get("origin") || "";
      const safeRedirect = /^https?:\/\//i.test(originHeader) ? originHeader : undefined;

      const { data: inviteData, error: inviteErr } =
        await supabaseAdmin.auth.admin.inviteUserByEmail(rawEmail, {
          data: { full_name: rawName },
          ...(safeRedirect ? { redirectTo: safeRedirect } : {}),
        });

      if (inviteErr || !inviteData?.user) {
        return jsonResponse(
          { ok: false, error: inviteErr?.message || "Unable to send Supabase Auth invitation." },
          400
        );
      }

      const invitedUser = inviteData.user;
      await supabaseAdmin.from("customer_profiles").upsert(
        {
          id: invitedUser.id,
          full_name: rawName,
          email: rawEmail,
          role: "customer",
        },
        { onConflict: "id" }
      );

      await supabaseAdmin
        .from("platform_user_roles")
        .delete()
        .eq("user_id", invitedUser.id)
        .eq("role_id", "customer");

      const { error: assignErr } = await supabaseAdmin.from("platform_user_roles").upsert(
        {
          user_id: invitedUser.id,
          role_id: "verification_admin",
          assigned_by: caller.id,
        },
        { onConflict: "user_id,role_id" }
      );
      if (assignErr) {
        return jsonResponse({ ok: false, error: assignErr.message }, 500);
      }

      await recordAdminActionAudit(supabaseAdmin, {
        actorUserId: caller.id,
        targetUserId: invitedUser.id,
        action: "INVITE_VERIFICATION_ADMIN",
        detail: `Invited ${rawEmail} (${invitedUser.id}) and assigned verification_admin role.`,
      });

      return jsonResponse(
        {
          ok: true,
          mode: "invited",
          message: `Invitation sent to ${rawEmail} and Manufacturer Verification Admin role assigned.`,
          admin: {
            userId: invitedUser.id,
            fullName: rawName,
            email: rawEmail,
            roleId: "verification_admin",
            isSuperAdmin: false,
            status: "Invitation Pending",
            assignedAt: new Date().toISOString(),
            lastSignInAt: null,
          },
        },
        201
      );
    }

    if (action === "revoke") {
      const userId = typeof body.userId === "string" ? body.userId.trim() : "";
      if (!UUID_REGEX.test(userId)) {
        return jsonResponse({ ok: false, error: "Valid administrator userId is required." }, 400);
      }
      if (userId === caller.id) {
        return jsonResponse(
          { ok: false, error: "You cannot revoke your own Super Admin session." },
          400
        );
      }
      const targetIsSuperAdmin = await isCallerSuperAdmin(supabaseAdmin, userId);
      if (targetIsSuperAdmin) {
        return jsonResponse(
          { ok: false, error: "Super Admin accounts cannot be revoked here." },
          400
        );
      }

      const { error: delErr } = await supabaseAdmin
        .from("platform_user_roles")
        .delete()
        .eq("user_id", userId)
        .in("role_id", VERIFICATION_ROLE_IDS);

      if (delErr) {
        return jsonResponse({ ok: false, error: delErr.message }, 500);
      }

      await recordAdminActionAudit(supabaseAdmin, {
        actorUserId: caller.id,
        targetUserId: userId,
        action: "REVOKE_VERIFICATION_ADMIN",
        detail: `Revoked verification_admin role from user ${userId}.`,
      });

      return jsonResponse({ ok: true, revokedUserId: userId });
    }

    return jsonResponse({ ok: false, error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Verification admin operation failed." },
      500
    );
  }
});
