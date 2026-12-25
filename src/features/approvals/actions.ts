"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { one } from "@/lib/utils";
import { notifyEmployees } from "@/features/notifications/service";
import { STEP_TYPES, canActOnRequest, firstStep, nextStepAfter, stepOf, type WorkflowStep } from "./engine";
import { notifyApprovers } from "./requests";
import { APPROVAL_CALLBACKS, ENTITY_LABELS, ENTITY_LINKS } from "./callbacks";

export type FormState = { error?: string; ok?: boolean } | undefined;

export async function actOnApproval(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("approvals.act");
  const requestId = z.string().uuid().safeParse(formData.get("request_id"));
  const actionType = z.enum(["approve", "reject", "return"]).safeParse(formData.get("action"));
  const comment = z.string().trim().max(500).optional().safeParse(formData.get("comment") || undefined);
  if (!requestId.success || !actionType.success) return { error: "invalid_input" };

  const actorEmployeeId = await getMyEmployeeId();
  if (!actorEmployeeId) return { error: "no_employee" };

  const admin = createAdminClient();
  const { data: request } = await admin
    .from("approval_requests")
    .select("id, entity_type, entity_id, requester_id, current_step, status, workflow:approval_workflows(steps)")
    .eq("id", requestId.data)
    .maybeSingle();
  if (!request || request.status !== "pending") return { error: "not_pending" };
  if (request.requester_id === actorEmployeeId) return { error: "self_approval" };

  const steps = ((one(request.workflow as { steps: WorkflowStep[] } | { steps: WorkflowStep[] }[] | null)?.steps) ?? []) as WorkflowStep[];
  if (!(await canActOnRequest(actorEmployeeId, request, steps))) return { error: "forbidden" };

  const next = nextStepAfter(steps, request.current_step);
  let update: { status?: string; current_step?: number };
  if (actionType.data === "approve") update = next ? { current_step: next.step } : { status: "approved" };
  else if (actionType.data === "reject") update = { status: "rejected" };
  else update = { current_step: firstStep(steps)?.step ?? 1 };

  // Atomic transition: succeeds only if nobody acted on this step in the meantime (double clicks, two approvers)
  const { data: changed, error: updErr } = await admin
    .from("approval_requests")
    .update(update)
    .eq("id", request.id)
    .eq("status", "pending")
    .eq("current_step", request.current_step)
    .select("id");
  if (updErr) return { error: "generic" };
  if (!changed || changed.length === 0) return { error: "not_pending" };

  await admin.from("approval_actions").insert({
    request_id: request.id,
    step: request.current_step,
    actor_id: actorEmployeeId,
    action: actionType.data,
    comment: comment.success ? (comment.data ?? null) : null,
  });

  const label = ENTITY_LABELS[request.entity_type] ?? { ar: "طلب", en: "Request" };
  const outcome = update.status as "approved" | "rejected" | undefined;
  if (outcome) {
    const callback = APPROVAL_CALLBACKS[request.entity_type];
    if (callback) await callback(request.entity_id, outcome, actorEmployeeId);
    await notifyEmployees([request.requester_id], {
      type: `approval_${outcome}`,
      titleAr: outcome === "approved" ? `تمت الموافقة على ${label.ar}` : `تم رفض ${label.ar}`,
      titleEn: outcome === "approved" ? `Your ${label.en.toLowerCase()} was approved` : `Your ${label.en.toLowerCase()} was rejected`,
      bodyAr: comment.success ? comment.data : undefined,
      bodyEn: comment.success ? comment.data : undefined,
      link: ENTITY_LINKS[request.entity_type],
    });
  } else if (update.current_step !== undefined) {
    await notifyApprovers(request.entity_type, request.requester_id, stepOf(steps, update.current_step));
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: `approval_${actionType.data}`,
    entityType: "approval_requests",
    entityId: request.id,
    newValues: { action: actionType.data, step: request.current_step, comment: comment.success ? (comment.data ?? null) : null },
  });

  revalidatePath("/approvals");
  revalidatePath("/dashboard");
  const link = ENTITY_LINKS[request.entity_type];
  if (link) revalidatePath(link);
  return undefined;
}

const stepSchema = z.object({
  step: z.number().int().min(1).max(20),
  type: z.enum(STEP_TYPES),
  role_key: z.string().trim().min(1).max(64).optional(),
  user_id: z.string().uuid().optional(),
});

const workflowSchema = z.object({
  id: z.string().uuid(),
  steps: z
    .string()
    .transform((s, ctx) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "invalid json" });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(stepSchema)
        .min(1)
        .max(10)
        .refine((steps) => steps.every((s) => s.type !== "role" || !!s.role_key), "role steps need role_key")
        .refine((steps) => steps.every((s) => s.type !== "specific_user" || !!s.user_id), "specific_user steps need user_id"),
    ),
  is_active: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export async function updateWorkflow(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("approvals.configure");
  const parsed = workflowSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  // Renumber 1..n in the given order so steps are always contiguous
  const steps = parsed.data.steps.map((s, i) => ({ ...s, step: i + 1 }));
  const admin = createAdminClient();
  const { error } = await admin
    .from("approval_workflows")
    .update({ steps, is_active: parsed.data.is_active })
    .eq("id", parsed.data.id);
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "workflow_updated",
    entityType: "approval_workflows",
    entityId: parsed.data.id,
    newValues: { steps, is_active: parsed.data.is_active },
  });
  revalidatePath("/approvals/configure");
  return { ok: true };
}
