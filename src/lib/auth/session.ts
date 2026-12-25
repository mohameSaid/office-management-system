import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SessionProfile = {
  id: string;
  username: string;
  full_name_ar: string;
  full_name_en: string | null;
  is_active: boolean;
  must_change_password: boolean;
  preferred_locale: string;
  role: { key: string; name_ar: string; name_en: string } | null;
};

export type SessionContext = {
  profile: SessionProfile;
  permissions: string[];
  employeeId: string | null;
  managedDepartmentIds: string[];
  unreadNotifications: number;
};

type RpcContext = {
  profile: Omit<SessionProfile, "role">;
  role: SessionProfile["role"];
  permissions: string[] | null;
  employee_id: string | null;
  managed_department_ids?: string[] | null;
  unread_notifications: number | null;
} | null;

/**
 * Everything about the signed-in user in ONE database round trip.
 * Identity is trustworthy without a separate Auth call: PostgREST verifies the
 * JWT signature and expiry on every request, and the RPC derives the user from it.
 * Memoized per request, so layout + page + server actions share one call.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_session_context");
  if (error?.code === "PGRST202") return legacySessionContext(supabase); // migration 0002 not applied yet
  if (error) {
    // An invalid / expired JWT simply means "not signed in"
    if (error.code?.startsWith("PGRST30") || /jwt/i.test(error.message)) return null;
    // Anything else is a real failure: surface it (error boundary) instead of signing the user out
    console.error("get_session_context failed:", error.message);
    throw new Error("Could not load your session. Please try again.");
  }
  const ctx = data as RpcContext;
  if (!ctx?.profile) return null;
  return {
    profile: { ...ctx.profile, role: ctx.role ?? null },
    permissions: ctx.permissions ?? [],
    employeeId: ctx.employee_id ?? null,
    managedDepartmentIds: ctx.managed_department_ids ?? [],
    unreadNotifications: Number(ctx.unread_notifications ?? 0),
  };
});

/** Pre-0002 fallback (several round trips). Remove once every environment runs migration 0002. */
async function legacySessionContext(supabase: Awaited<ReturnType<typeof createClient>>): Promise<SessionContext | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: p }, { data: perms }, { data: emp }, { count }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, full_name_ar, full_name_en, is_active, must_change_password, preferred_locale, role:roles(key, name_ar, name_en)")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.rpc("my_permissions"),
    supabase.from("employees").select("id").eq("profile_id", user.id).maybeSingle(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false),
  ]);
  if (!p) return null;
  const role = Array.isArray(p.role) ? p.role[0] : p.role;
  return {
    profile: { ...p, role: role ?? null } as SessionProfile,
    permissions: (perms as string[] | null) ?? [],
    employeeId: emp?.id ?? null,
    managedDepartmentIds: [],
    unreadNotifications: count ?? 0,
  };
}

export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  return (await getSessionContext())?.profile ?? null;
});

export const getMyPermissions = cache(async (): Promise<string[]> => {
  return (await getSessionContext())?.permissions ?? [];
});

/** The signed-in user's employees.id, or null when no employee record is linked. */
export const getMyEmployeeId = cache(async (): Promise<string | null> => {
  return (await getSessionContext())?.employeeId ?? null;
});

export async function requireUser() {
  const profile = await getSessionProfile();
  // No profile row (or deactivated): the middleware signs the session out on this URL
  if (!profile || !profile.is_active) redirect("/login?error=inactive");
  if (profile.must_change_password) redirect("/change-password");
  return profile;
}

/** Passes if the user holds ANY of the given permissions. Enforced server-side (RLS is the second layer). */
export async function requirePermission(...keys: string[]) {
  const profile = await requireUser();
  const perms = await getMyPermissions();
  if (!keys.some((k) => perms.includes(k))) redirect("/forbidden");
  return profile;
}
