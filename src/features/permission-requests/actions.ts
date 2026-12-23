"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { createApprovalRequest } from "@/features/approvals/actions";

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

  const admin = createAdminClient();
  const { data: employee } = await admin.from("employees").select("id").eq("profile_id", actor.id).single();
  if (!employee) return { error: "generic" };

  const { data: pr, error } = await admin
    .from("permission_requests")
    .insert({
      employee_id: employee.id,
      date: parsed.data.date,
      start_time: parsed.data.start_time,
      end_time: parsed.data.end_time,
      duration_minutes,
      reason: parsed.data.reason,
    })
    .select("id")
    .single();
  if (error || !pr) return { error: "generic" };

  await createApprovalRequest("permission_request", pr.id, employee.id);

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "permission_requested",
    entityType: "permission_requests",
    entityId: pr.id,
  });
  revalidatePath("/permission-requests");
  return undefined;
}

export async function cancelPermissionRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("permissions_requests.request");
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: employee } = await admin.from("employees").select("id").eq("profile_id", actor.id).single();
  if (!employee) return { error: "generic" };

  await admin.from("permission_requests").update({ status: "cancelled" }).eq("id", id.data).eq("employee_id", employee.id).eq("status", "pending");
  await admin.from("approval_requests").update({ status: "cancelled" }).eq("entity_type", "permission_request").eq("entity_id", id.data).eq("status", "pending");

  revalidatePath("/permission-requests");
  return undefined;
}
