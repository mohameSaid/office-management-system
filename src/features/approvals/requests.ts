import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/utils";
import { notifyEmployees } from "@/features/notifications/service";
import { createApproverResolver, firstStep, type WorkflowStep } from "./engine";
import { ENTITY_LABELS } from "./callbacks";

// Server-only helpers used by other features' server actions. They are kept out of
// the "use server" actions file so they can't be invoked directly from a browser.

async function requesterName(requesterId: string): Promise<{ ar: string; en: string }> {
  const admin = createAdminClient();
  const { data } = await admin.from("employees").select("profile:profiles(full_name_ar, full_name_en)").eq("id", requesterId).maybeSingle();
  const p = one(data?.profile as unknown as { full_name_ar: string; full_name_en: string | null } | null);
  return { ar: p?.full_name_ar ?? "", en: p?.full_name_en || p?.full_name_ar || "" };
}

/** Tell the approvers of `step` that a request is waiting for them. Never throws. */
export async function notifyApprovers(entityType: string, requesterId: string, step: WorkflowStep | undefined) {
  if (!step) return;
  try {
    const approvers = await createApproverResolver().resolve(step, requesterId);
    if (approvers.length === 0) return;
    const label = ENTITY_LABELS[entityType] ?? { ar: "طلب", en: "Request" };
    const who = await requesterName(requesterId);
    await notifyEmployees(approvers, {
      type: "approval_pending",
      titleAr: `${label.ar} بانتظار موافقتك`,
      titleEn: `${label.en} awaiting your approval`,
      bodyAr: who.ar,
      bodyEn: who.en,
      link: "/approvals",
    });
  } catch (e) {
    console.error("[approvals] notifyApprovers failed", e);
  }
}

/**
 * Opens an approval request for a new entity. Returns an error when no active
 * workflow exists, so the caller can roll back instead of leaving the entity
 * pending forever.
 */
export async function createApprovalRequest(
  entityType: string,
  entityId: string,
  requesterId: string,
): Promise<{ ok: true } | { error: "no_workflow" | "generic" }> {
  const admin = createAdminClient();
  const { data: workflow } = await admin
    .from("approval_workflows")
    .select("id, steps")
    .eq("entity_type", entityType)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();
  const steps = (workflow?.steps ?? []) as WorkflowStep[];
  const first = firstStep(steps);
  if (!workflow || !first) return { error: "no_workflow" };

  const { error } = await admin.from("approval_requests").insert({
    workflow_id: workflow.id,
    entity_type: entityType,
    entity_id: entityId,
    requester_id: requesterId,
    current_step: first.step,
    status: "pending",
  });
  if (error) {
    console.error("[approvals] createApprovalRequest failed", error);
    return { error: "generic" };
  }

  await notifyApprovers(entityType, requesterId, first);
  return { ok: true };
}

/** Cancels the open approval request of an entity (used when the requester withdraws it). */
export async function cancelApprovalFor(entityType: string, entityId: string) {
  const admin = createAdminClient();
  await admin
    .from("approval_requests")
    .update({ status: "cancelled" })
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .eq("status", "pending");
}

/**
 * Opens the approval request for a freshly inserted entity, deleting the entity
 * again when that fails so nothing is left pending without an approver.
 */
export async function openApprovalOrRollback(
  table: "leave_requests" | "expenses" | "permission_requests",
  entityType: string,
  entityId: string,
  requesterId: string,
): Promise<{ error: string } | undefined> {
  const res = await createApprovalRequest(entityType, entityId, requesterId);
  if ("ok" in res) return undefined;
  const admin = createAdminClient();
  await admin.from(table).delete().eq("id", entityId);
  return { error: res.error };
}
