"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { getSetting } from "@/lib/settings/get-setting";
import { countWorkingDays, isIsoDate } from "@/lib/time";
import { cancelApprovalFor, openApprovalOrRollback } from "@/features/approvals/requests";
import { deductLeaveBalance } from "@/features/approvals/callbacks";

export type FormState = { error?: string } | undefined;

const leaveSchema = z
  .object({
    leave_type_id: z.string().uuid(),
    start_date: z.string().refine(isIsoDate),
    end_date: z.string().refine(isIsoDate),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.start_date <= d.end_date, { path: ["end_date"] });

export async function requestLeave(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("leaves.request");
  const parsed = leaveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const { leave_type_id, start_date, end_date } = parsed.data;

  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };

  const admin = createAdminClient();
  const [workingDays, { data: leaveType }, { data: overlapping }] = await Promise.all([
    getSetting<number[]>("attendance.working_days", [0, 1, 2, 3, 4]),
    admin
      .from("leave_types")
      .select("is_paid, is_active, requires_approval, annual_balance, max_consecutive_days")
      .eq("id", leave_type_id)
      .maybeSingle(),
    admin
      .from("leave_requests")
      .select("id")
      .eq("employee_id", employeeId)
      .in("status", ["pending", "approved"])
      .lte("start_date", end_date)
      .gte("end_date", start_date)
      .limit(1),
  ]);
  if (!leaveType || !leaveType.is_active) return { error: "invalid_input" };
  if (overlapping && overlapping.length > 0) return { error: "overlap" };

  const days = countWorkingDays(start_date, end_date, Array.isArray(workingDays) ? workingDays : [0, 1, 2, 3, 4]);
  if (days <= 0) return { error: "invalid_input" };
  if (leaveType.max_consecutive_days && days > leaveType.max_consecutive_days) return { error: "max_days_exceeded" };

  if (leaveType.is_paid) {
    // Balance of the leave's own year; created from the type's annual balance on first use
    const year = Number(start_date.slice(0, 4));
    const match = { employee_id: employeeId, leave_type_id, year };
    let { data: balance } = await admin.from("leave_balances").select("total, used, adjustment").match(match).maybeSingle();
    if (!balance) {
      const { data: created } = await admin
        .from("leave_balances")
        .upsert({ ...match, total: leaveType.annual_balance }, { onConflict: "employee_id,leave_type_id,year", ignoreDuplicates: true })
        .select("total, used, adjustment")
        .maybeSingle();
      balance = created ?? { total: leaveType.annual_balance, used: 0, adjustment: 0 };
    }
    // Days already requested and still waiting count against the balance too
    const { data: pending } = await admin
      .from("leave_requests")
      .select("days")
      .eq("employee_id", employeeId)
      .eq("leave_type_id", leave_type_id)
      .eq("status", "pending")
      .gte("start_date", `${year}-01-01`)
      .lte("start_date", `${year}-12-31`);
    const pendingDays = (pending ?? []).reduce((sum, r) => sum + Number(r.days), 0);
    const remaining = Number(balance.total) + Number(balance.adjustment) - Number(balance.used) - pendingDays;
    if (days > remaining) return { error: "insufficient_balance" };
  }

  const autoApprove = leaveType.requires_approval === false;
  const { data: lr, error } = await admin
    .from("leave_requests")
    .insert({
      employee_id: employeeId,
      leave_type_id,
      start_date,
      end_date,
      days,
      reason: parsed.data.reason || null,
      ...(autoApprove ? { status: "approved", approved_at: new Date().toISOString() } : {}),
    })
    .select("id")
    .single();
  if (error || !lr) return { error: "generic" };

  if (autoApprove) {
    await deductLeaveBalance({ employee_id: employeeId, leave_type_id, days, start_date });
  } else {
    const failed = await openApprovalOrRollback("leave_requests", "leave_request", lr.id, employeeId);
    if (failed) return failed;
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: autoApprove ? "leave_auto_approved" : "leave_requested",
    entityType: "leave_requests",
    entityId: lr.id,
    newValues: { leave_type_id, start_date, end_date, days },
  });
  revalidatePath("/leaves");
  revalidatePath("/approvals");
  return undefined;
}

export async function cancelLeave(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("leaves.request");
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid_input" };

  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };

  const admin = createAdminClient();
  const { data: cancelled, error } = await admin
    .from("leave_requests")
    .update({ status: "cancelled" })
    .eq("id", id.data)
    .eq("employee_id", employeeId)
    .eq("status", "pending")
    .select("id");
  if (error) return { error: "generic" };
  if (!cancelled || cancelled.length === 0) return { error: "not_pending" };

  await cancelApprovalFor("leave_request", id.data);
  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "leave_cancelled",
    entityType: "leave_requests",
    entityId: id.data,
  });
  revalidatePath("/leaves");
  revalidatePath("/approvals");
  return undefined;
}
