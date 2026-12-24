"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { calculatePayroll } from "./calculator";

export type FormState = { error?: string } | undefined;

const periodSchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2099),
});

export async function createPeriod(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("payroll.run");
  const parsed = periodSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("payroll_periods")
    .select("id")
    .match({ month: parsed.data.month, year: parsed.data.year })
    .maybeSingle();
  if (existing) return { error: "period_exists" };

  const { data: period, error } = await admin
    .from("payroll_periods")
    .insert({ month: parsed.data.month, year: parsed.data.year })
    .select("id")
    .single();
  if (error || !period) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "payroll_period_created",
    entityType: "payroll_periods",
    entityId: period.id,
  });
  redirect(`/payroll/${period.id}`);
}

export async function runPayroll(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("payroll.run");
  const periodId = z.string().uuid().safeParse(formData.get("period_id"));
  if (!periodId.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: period } = await admin
    .from("payroll_periods")
    .select("id, month, year, status")
    .eq("id", periodId.data)
    .single();
  if (!period || (period.status !== "draft" && period.status !== "calculated")) return { error: "invalid_status" };

  const { data: settings } = await admin.from("settings").select("key, value").in("key", [
    "attendance.working_days",
    "attendance.work_hours",
    "attendance.grace_minutes",
  ]);
  const settingsMap = new Map((settings ?? []).map((s) => [s.key, s.value]));
  const workingDays = Array.isArray(settingsMap.get("attendance.working_days"))
    ? (settingsMap.get("attendance.working_days") as number[])
    : [0, 1, 2, 3, 4];
  const workHoursMin = (Number(settingsMap.get("attendance.work_hours")) || 8) * 60;
  const graceMinutes = Number(settingsMap.get("attendance.grace_minutes")) || 15;

  const { data: employees } = await admin
    .from("employees")
    .select("id, base_salary")
    .eq("status", "active");

  await admin.from("payroll_entries").delete().eq("period_id", period.id);

  const entries = [];
  for (const emp of employees ?? []) {
    const result = await calculatePayroll({
      employeeId: emp.id,
      baseSalary: Number(emp.base_salary ?? 0),
      month: period.month,
      year: period.year,
      workingDays,
      workHoursMin,
      graceMinutes,
    });
    entries.push({ period_id: period.id, employee_id: emp.id, ...result });
  }

  if (entries.length > 0) {
    await admin.from("payroll_entries").insert(entries);
  }

  await admin.from("payroll_periods").update({
    status: "calculated",
    run_by: actor.id,
    run_at: new Date().toISOString(),
  }).eq("id", period.id);

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "payroll_calculated",
    entityType: "payroll_periods",
    entityId: period.id,
  });
  revalidatePath(`/payroll/${period.id}`);
  revalidatePath("/payroll");
  return undefined;
}

export async function approvePayroll(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("payroll.approve");
  const periodId = z.string().uuid().safeParse(formData.get("period_id"));
  if (!periodId.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { error } = await admin
    .from("payroll_periods")
    .update({ status: "approved", approved_by: actor.id, approved_at: new Date().toISOString() })
    .eq("id", periodId.data)
    .eq("status", "calculated");
  if (error) return { error: "generic" };

  await logAudit({ actorId: actor.id, actorUsername: actor.username, action: "payroll_approved", entityType: "payroll_periods", entityId: periodId.data });
  revalidatePath(`/payroll/${periodId.data}`);
  revalidatePath("/payroll");
  return undefined;
}

export async function closePayroll(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("payroll.close");
  const periodId = z.string().uuid().safeParse(formData.get("period_id"));
  if (!periodId.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { error } = await admin
    .from("payroll_periods")
    .update({ status: "closed", closed_by: actor.id, closed_at: new Date().toISOString() })
    .eq("id", periodId.data)
    .eq("status", "approved");
  if (error) return { error: "generic" };

  await admin
    .from("expenses")
    .update({ status: "reimbursed", reimbursed_in_period_id: periodId.data })
    .eq("status", "approved")
    .in("employee_id",
      (await admin.from("payroll_entries").select("employee_id").eq("period_id", periodId.data)).data?.map((e) => e.employee_id) ?? []
    );

  await logAudit({ actorId: actor.id, actorUsername: actor.username, action: "payroll_closed", entityType: "payroll_periods", entityId: periodId.data });
  revalidatePath(`/payroll/${periodId.data}`);
  revalidatePath("/payroll");
  return undefined;
}

export async function adjustEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("payroll.adjust");
  const entryId = z.string().uuid().safeParse(formData.get("entry_id"));
  const adjustments = z.coerce.number().safeParse(formData.get("adjustments"));
  const notes = z.string().max(500).optional().safeParse(formData.get("adjustment_notes"));
  if (!entryId.success || !adjustments.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: entry } = await admin
    .from("payroll_entries")
    .select("gross, deductions_total, period_id")
    .eq("id", entryId.data)
    .single();
  if (!entry) return { error: "generic" };

  const adj = adjustments.data;
  const net = Number(entry.gross) - Number(entry.deductions_total) + adj;

  await admin.from("payroll_entries").update({
    adjustments: adj,
    adjustment_notes: notes.data ?? null,
    net: Math.round(net * 100) / 100,
  }).eq("id", entryId.data);

  revalidatePath(`/payroll/${entry.period_id}`);
  return undefined;
}
