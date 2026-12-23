"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { createApprovalRequest } from "@/features/approvals/actions";

export type FormState = { error?: string } | undefined;

const leaveSchema = z.object({
  leave_type_id: z.string().uuid(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(500).optional(),
});

function countWorkingDays(start: string, end: string, workingDays: number[]): number {
  let count = 0;
  const d = new Date(start);
  const endDate = new Date(end);
  while (d <= endDate) {
    if (workingDays.includes(d.getDay())) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
}

export async function requestLeave(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("leaves.request");
  const parsed = leaveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: employee } = await admin.from("employees").select("id").eq("profile_id", actor.id).single();
  if (!employee) return { error: "generic" };

  const { data: settings } = await admin.from("settings").select("value").eq("key", "attendance.working_days").single();
  const workingDays = Array.isArray(settings?.value) ? (settings.value as number[]) : [0, 1, 2, 3, 4];
  const days = countWorkingDays(parsed.data.start_date, parsed.data.end_date, workingDays);
  if (days <= 0) return { error: "invalid_input" };

  const year = new Date(parsed.data.start_date).getFullYear();
  const { data: balance } = await admin
    .from("leave_balances")
    .select("total, used, adjustment")
    .match({ employee_id: employee.id, leave_type_id: parsed.data.leave_type_id, year })
    .maybeSingle();

  const { data: leaveType } = await admin.from("leave_types").select("is_paid").eq("id", parsed.data.leave_type_id).single();
  if (leaveType?.is_paid && balance) {
    const remaining = Number(balance.total) + Number(balance.adjustment) - Number(balance.used);
    if (days > remaining) return { error: "insufficient_balance" };
  }

  const { data: lr, error } = await admin
    .from("leave_requests")
    .insert({
      employee_id: employee.id,
      leave_type_id: parsed.data.leave_type_id,
      start_date: parsed.data.start_date,
      end_date: parsed.data.end_date,
      days,
      reason: parsed.data.reason || null,
    })
    .select("id")
    .single();
  if (error || !lr) return { error: "generic" };

  await createApprovalRequest("leave_request", lr.id, employee.id);

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "leave_requested",
    entityType: "leave_requests",
    entityId: lr.id,
  });
  revalidatePath("/leaves");
  return undefined;
}

export async function cancelLeave(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("leaves.request");
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: employee } = await admin.from("employees").select("id").eq("profile_id", actor.id).single();
  if (!employee) return { error: "generic" };

  const { error } = await admin
    .from("leave_requests")
    .update({ status: "cancelled" })
    .eq("id", id.data)
    .eq("employee_id", employee.id)
    .eq("status", "pending");
  if (error) return { error: "generic" };

  await admin
    .from("approval_requests")
    .update({ status: "cancelled" })
    .eq("entity_type", "leave_request")
    .eq("entity_id", id.data)
    .eq("status", "pending");

  revalidatePath("/leaves");
  return undefined;
}
