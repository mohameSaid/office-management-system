import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type WorkflowStep = {
  step: number;
  type: "manager" | "role" | "specific_user";
  role_key?: string;
  user_id?: string;
};

export async function resolveApprover(
  step: WorkflowStep,
  requesterId: string,
): Promise<string[]> {
  const admin = createAdminClient();

  if (step.type === "manager") {
    const { data } = await admin
      .from("employees")
      .select("manager_id")
      .eq("id", requesterId)
      .single();
    if (data?.manager_id) return [data.manager_id];
    const { data: admins } = await admin
      .from("profiles")
      .select("id, role:roles!inner(key)")
      .eq("roles.key", "admin")
      .eq("is_active", true);
    if (admins && admins.length > 0) {
      const { data: empIds } = await admin
        .from("employees")
        .select("id")
        .in("profile_id", admins.map((a) => a.id));
      return (empIds ?? []).map((e) => e.id);
    }
    return [];
  }

  if (step.type === "role" && step.role_key) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, role:roles!inner(key)")
      .eq("roles.key", step.role_key)
      .eq("is_active", true);
    if (profiles && profiles.length > 0) {
      const { data: empIds } = await admin
        .from("employees")
        .select("id")
        .in("profile_id", profiles.map((p) => p.id));
      return (empIds ?? []).map((e) => e.id);
    }
    return [];
  }

  if (step.type === "specific_user" && step.user_id) {
    return [step.user_id];
  }

  return [];
}

export async function canActOnRequest(
  actorEmployeeId: string,
  request: { id: string; requester_id: string; current_step: number; status: string },
  steps: WorkflowStep[],
): Promise<boolean> {
  if (request.status !== "pending") return false;
  const currentStep = steps.find((s) => s.step === request.current_step);
  if (!currentStep) return false;

  const approvers = await resolveApprover(currentStep, request.requester_id);
  if (approvers.includes(actorEmployeeId)) return true;

  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data: delegation } = await admin
    .from("approval_delegations")
    .select("id")
    .in("delegator_id", approvers)
    .eq("delegate_id", actorEmployeeId)
    .eq("is_active", true)
    .lte("start_date", today)
    .gte("end_date", today)
    .limit(1)
    .maybeSingle();

  return !!delegation;
}
