import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAudit } from "@/lib/audit";

/**
 * Keeps a department manager's role in step with their assignments:
 * - an "employee" who now manages an active department becomes "department_manager";
 * - a "department_manager" who no longer manages any active department reverts to "employee".
 * Admin / HR / Manager (and any custom role) are never touched. Changes are audit-logged.
 */
export async function syncDepartmentManagerRole(
  employeeId: string | null | undefined,
  actor: { id: string; username: string },
): Promise<void> {
  if (!employeeId) return;
  const admin = createAdminClient();
  const [{ data: emp }, { count }, { data: roles }] = await Promise.all([
    admin.from("employees").select("profile_id, profile:profiles(role:roles(key))").eq("id", employeeId).maybeSingle(),
    admin.from("departments").select("id", { count: "exact", head: true }).eq("manager_id", employeeId).eq("is_active", true),
    admin.from("roles").select("id, key").in("key", ["employee", "department_manager"]),
  ]);
  if (!emp) return;

  const profile = (Array.isArray(emp.profile) ? emp.profile[0] : emp.profile) as { role: { key: string } | { key: string }[] | null } | null;
  const role = profile?.role;
  const currentKey = (Array.isArray(role) ? role[0] : role)?.key;
  const roleId = (key: string) => roles?.find((r) => r.key === key)?.id;

  const managesAny = (count ?? 0) > 0;
  let next: "employee" | "department_manager" | null = null;
  if (managesAny && currentKey === "employee") next = "department_manager";
  else if (!managesAny && currentKey === "department_manager") next = "employee";
  if (!next || !roleId(next)) return;

  const { error } = await admin.from("profiles").update({ role_id: roleId(next) }).eq("id", emp.profile_id);
  if (error) {
    console.error("[departments] role sync failed", error.message);
    return;
  }
  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: next === "department_manager" ? "role_auto_upgraded" : "role_auto_reverted",
    entityType: "profiles",
    entityId: emp.profile_id,
    oldValues: { role: currentKey },
    newValues: { role: next, reason: "department_manager_assignment" },
  });
}
