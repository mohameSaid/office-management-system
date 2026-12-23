"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { canActOnRequest, type WorkflowStep } from "./engine";
import { APPROVAL_CALLBACKS } from "./callbacks";

export type FormState = { error?: string } | undefined;

export async function createApprovalRequest(entityType: string, entityId: string, requesterId: string) {
  const admin = createAdminClient();
  const { data: workflow } = await admin
    .from("approval_workflows")
    .select("id, steps")
    .eq("entity_type", entityType)
    .eq("is_active", true)
    .single();

  if (!workflow) return;

  await admin.from("approval_requests").insert({
    workflow_id: workflow.id,
    entity_type: entityType,
    entity_id: entityId,
    requester_id: requesterId,
    current_step: 1,
    status: "pending",
  });
}

export async function actOnApproval(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("approvals.act");
  const requestId = z.string().uuid().safeParse(formData.get("request_id"));
  const actionType = z.enum(["approve", "reject", "return"]).safeParse(formData.get("action"));
  const comment = z.string().max(500).optional().safeParse(formData.get("comment") || undefined);

  if (!requestId.success || !actionType.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: request } = await admin
    .from("approval_requests")
    .select("*, workflow:approval_workflows(steps)")
    .eq("id", requestId.data)
    .single();

  if (!request || request.status !== "pending") return { error: "generic" };

  const { data: actorEmployee } = await admin
    .from("employees")
    .select("id")
    .eq("profile_id", actor.id)
    .single();
  if (!actorEmployee) return { error: "generic" };

  const steps = (request.workflow as { steps: WorkflowStep[] })?.steps ?? [];
  const allowed = await canActOnRequest(actorEmployee.id, request, steps);
  if (!allowed) return { error: "forbidden" };

  await admin.from("approval_actions").insert({
    request_id: requestId.data,
    step: request.current_step,
    actor_id: actorEmployee.id,
    action: actionType.data,
    comment: comment.success ? comment.data : null,
  });

  if (actionType.data === "approve") {
    const hasMoreSteps = steps.some((s) => s.step > request.current_step);
    if (hasMoreSteps) {
      await admin.from("approval_requests").update({ current_step: request.current_step + 1 }).eq("id", requestId.data);
    } else {
      await admin.from("approval_requests").update({ status: "approved" }).eq("id", requestId.data);
      const callback = APPROVAL_CALLBACKS[request.entity_type];
      if (callback) await callback(request.entity_id, "approved");
    }
  } else if (actionType.data === "reject") {
    await admin.from("approval_requests").update({ status: "rejected" }).eq("id", requestId.data);
    const callback = APPROVAL_CALLBACKS[request.entity_type];
    if (callback) await callback(request.entity_id, "rejected");
  } else {
    await admin.from("approval_requests").update({ current_step: 1 }).eq("id", requestId.data);
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: `approval_${actionType.data}`,
    entityType: "approval_requests",
    entityId: requestId.data,
    newValues: { action: actionType.data, comment: comment.success ? comment.data : null },
  });

  revalidatePath("/approvals");
  return undefined;
}

const workflowSchema = z.object({
  id: z.string().uuid(),
  steps: z.string().transform((s) => JSON.parse(s) as WorkflowStep[]),
  is_active: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export async function updateWorkflow(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("approvals.configure");
  const parsed = workflowSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { error } = await admin
    .from("approval_workflows")
    .update({ steps: parsed.data.steps, is_active: parsed.data.is_active })
    .eq("id", parsed.data.id);
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "workflow_updated",
    entityType: "approval_workflows",
    entityId: parsed.data.id,
  });
  revalidatePath("/approvals/configure");
  return undefined;
}
