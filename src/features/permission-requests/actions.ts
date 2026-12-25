"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { cancelApprovalFor, openApprovalOrRollback } from "@/features/approvals/requests";

export type FormState = { error?: string } | undefined;

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().trim().min(1).max(500),
});

export async function requestPermission(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("permissions_requests.request");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const [sh, sm] = parsed.data.start_time.split(":").map(Number);
  const [eh, em] = parsed.data.end_time.split(":").map(Number);
  const duration_minutes = (eh * 60 + em) - (sh * 60 + sm);
  if (duration_minutes <= 0) return { error: "invalid_input" };

  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };
  const admin = createAdminClient();

  const { data: pr, error } = await admin
    .from("permission_requests")
    .insert({
      employee_id: employeeId,
      date: parsed.data.date,
      start_time: parsed.data.start_time,
      end_time: parsed.data.end_time,
      duration_minutes,
      reason: parsed.data.reason,
    })
    .select("id")
    .single();
  if (error || !pr) return { error: "generic" };

  const failed = await openApprovalOrRollback("permission_requests", "permission_request", pr.id, employeeId);
  if (failed) return failed;

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "permission_requested",
    entityType: "permission_requests",
    entityId: pr.id,
  });
  revalidatePath("/permission-requests");
  revalidatePath("/approvals");
  return undefined;
}

export async function cancelPermissionRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("permissions_requests.request");
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid_input" };

  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };
  const admin = createAdminClient();

  const { data: cancelled, error } = await admin
    .from("permission_requests")
    .update({ status: "cancelled" })
    .eq("id", id.data)
    .eq("employee_id", employeeId)
    .eq("status", "pending")
    .select("id");
  if (error) return { error: "generic" };
  if (!cancelled || cancelled.length === 0) return { error: "not_pending" };

  await cancelApprovalFor("permission_request", id.data);
  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "permission_request_cancelled",
    entityType: "permission_requests",
    entityId: id.data,
  });
  revalidatePath("/permission-requests");
  revalidatePath("/approvals");
  return undefined;
}
