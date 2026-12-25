import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { todayInTz } from "@/lib/time";
import { one } from "@/lib/utils";
import { createApproverResolver as createResolver, isAllowedApprover, stepOf, type ApproverSource, type ApproverResolver, type WorkflowStep } from "./resolve";

export { STEP_TYPES, firstStep, nextStepAfter, stepOf, type WorkflowStep, type ApproverResolver } from "./resolve";

/** Supabase-backed data for approver resolution (service role: routing needs org-wide data). */
function supabaseSource(): ApproverSource {
  const admin = createAdminClient();
  return {
    async employees(ids) {
      if (ids.length === 0) return [];
      const { data } = await admin.from("employees").select("id, manager_id, department_id").in("id", ids);
      return data ?? [];
    },
    async departmentManagers() {
      const { data, error } = await admin.from("departments").select("id, manager_id").eq("is_active", true);
      // Before migration 0003 there is no manager_id column: no department managers yet
      return error ? [] : ((data ?? []) as { id: string; manager_id: string | null }[]);
    },
    async roleEmployees(roleKey) {
      const { data: role } = await admin.from("roles").select("id").eq("key", roleKey).maybeSingle();
      if (!role) return [];
      const { data } = await admin.from("profiles").select("id, employee:employees(id)").eq("role_id", role.id).eq("is_active", true);
      return (data ?? [])
        .map((p) => one(p.employee as { id: string } | { id: string }[] | null)?.id)
        .filter((x): x is string => !!x);
    },
  };
}

export function createApproverResolver(): ApproverResolver {
  return createResolver(supabaseSource());
}

/** Employees who delegated their approvals to `delegateId`, active today (office time zone). */
export async function activeDelegatorsFor(delegateId: string): Promise<{ delegator_id: string; entity_type: string | null }[]> {
  const admin = createAdminClient();
  const today = todayInTz(await getOfficeTimezone());
  const { data } = await admin
    .from("approval_delegations")
    .select("delegator_id, entity_type")
    .eq("delegate_id", delegateId)
    .eq("is_active", true)
    .lte("start_date", today)
    .gte("end_date", today);
  return data ?? [];
}

export async function canActOnRequest(
  actorEmployeeId: string,
  request: { entity_type: string; requester_id: string; current_step: number; status: string },
  steps: WorkflowStep[],
  resolver: ApproverResolver = createApproverResolver(),
): Promise<boolean> {
  if (request.status !== "pending" || request.requester_id === actorEmployeeId) return false;
  const current = stepOf(steps, request.current_step);
  if (!current) return false;
  const approvers = await resolver.resolve(current, request.requester_id);
  if (approvers.includes(actorEmployeeId)) return true;
  return isAllowedApprover(actorEmployeeId, request.requester_id, approvers, await activeDelegatorsFor(actorEmployeeId), request.entity_type);
}
