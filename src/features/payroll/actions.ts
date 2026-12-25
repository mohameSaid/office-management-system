"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { getOfficeTimezone, getSettingAt } from "@/lib/settings/get-setting";
import { fetchAll } from "@/lib/supabase/query";
import { monthBounds, zonedToUtc } from "@/lib/time";
import { one } from "@/lib/utils";
import { applyAdjustment, computePayrollEntry, type PayrollRules } from "./calculator";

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

type SalaryRow = { employee_id: string; base_salary: number; effective_from: string };
type AttendanceRow = { employee_id: string; status: string; late_minutes: number | null; overtime_minutes: number | null };
type LeaveRow = { employee_id: string; start_date: string; end_date: string; days: number };
type ExpenseRow = { id: string; employee_id: string; amount: number };

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/**
 * Calculates every eligible employee's entry for the period in a handful of
 * batched queries (instead of 3 queries per employee) and one bulk insert.
 */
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

  const month = monthBounds(period.year, period.month);
  const tz = await getOfficeTimezone();
  // Rules as they were in force at the end of the month (settings are versioned)
  const asOf = zonedToUtc(month.end, "23:59", tz);
  const [workingDaysSetting, startTime, endTime, graceMinutes, deductionsEnabled] = await Promise.all([
    getSettingAt<number[]>("attendance.working_days", asOf, [0, 1, 2, 3, 4]),
    getSettingAt<string>("attendance.start_time", asOf, "09:00"),
    getSettingAt<string>("attendance.end_time", asOf, "17:00"),
    getSettingAt<number>("attendance.grace_minutes", asOf, 15),
    getSettingAt<boolean>("payroll.automatic_deductions_enabled", asOf, false),
  ]);
  const rules: PayrollRules = {
    workingDays: Array.isArray(workingDaysSetting) ? workingDaysSetting : [0, 1, 2, 3, 4],
    workMinutesPerDay: Math.max(0, minutesOf(String(endTime)) - minutesOf(String(startTime))) || 480,
    graceMinutes: Number(graceMinutes) || 0,
    deductionsEnabled: deductionsEnabled === true || String(deductionsEnabled) === "true",
  };

  try {
    // Employees on the payroll this month: not terminated, hired by the month end
    const employees = (
      await fetchAll<{ id: string; hire_date: string | null }>(
        (from, to) => admin.from("employees").select("id, hire_date").in("status", ["active", "on_leave"]).order("id").range(from, to),
        "payroll.employees",
      )
    ).filter((e) => !e.hire_date || e.hire_date <= month.end);
    if (employees.length === 0) return { error: "no_employees" };
    const ids = new Set(employees.map((e) => e.id));

    // Release expenses tagged by an earlier run of this period, so a re-run picks up the current set
    await admin.from("expenses").update({ reimbursed_in_period_id: null }).eq("reimbursed_in_period_id", period.id).eq("status", "approved");

    const [salaries, attendance, leaves, expenses] = await Promise.all([
      fetchAll<SalaryRow>(
        (from, to) =>
          admin
            .from("salary_history")
            .select("employee_id, base_salary, effective_from")
            .lte("effective_from", month.end)
            .order("effective_from", { ascending: false })
            .order("id")
            .range(from, to),
        "payroll.salaries",
      ),
      fetchAll<AttendanceRow>(
        (from, to) =>
          admin
            .from("attendance_records")
            .select("employee_id, status, late_minutes, overtime_minutes")
            .gte("date", month.start)
            .lte("date", month.end)
            .order("id")
            .range(from, to),
        "payroll.attendance",
      ),
      fetchAll<LeaveRow>(
        (from, to) =>
          admin
            .from("leave_requests")
            .select("employee_id, start_date, end_date, days, leave_type:leave_types!inner(is_paid)")
            .eq("status", "approved")
            .eq("leave_type.is_paid", false)
            .lte("start_date", month.end)
            .gte("end_date", month.start)
            .order("id")
            .range(from, to),
        "payroll.leaves",
      ),
      // Approved and not yet reimbursed, up to the month end (older ones approved late are paid now)
      fetchAll<ExpenseRow>(
        (from, to) =>
          admin
            .from("expenses")
            .select("id, employee_id, amount")
            .eq("status", "approved")
            .is("reimbursed_in_period_id", null)
            .lte("date", month.end)
            .order("id")
            .range(from, to),
        "payroll.expenses",
      ),
    ]);

    const salaryOf = new Map<string, number>();
    for (const s of salaries) if (!salaryOf.has(s.employee_id)) salaryOf.set(s.employee_id, Number(s.base_salary));
    const groupBy = <T extends { employee_id: string }>(rows: T[]) => {
      const m = new Map<string, T[]>();
      for (const r of rows) m.set(r.employee_id, [...(m.get(r.employee_id) ?? []), r]);
      return m;
    };
    const attendanceOf = groupBy(attendance);
    const leavesOf = groupBy(leaves);
    const expensesOf = groupBy(expenses);

    const entries = employees.map((emp) => ({
      period_id: period.id,
      employee_id: emp.id,
      ...computePayrollEntry(month, rules, {
        baseSalary: salaryOf.get(emp.id) ?? 0,
        attendance: attendanceOf.get(emp.id) ?? [],
        unpaidLeaves: leavesOf.get(emp.id) ?? [],
        expenses: expensesOf.get(emp.id) ?? [],
      }),
    }));

    const del = await admin.from("payroll_entries").delete().eq("period_id", period.id);
    if (del.error) throw new Error(del.error.message);
    const ins = await admin.from("payroll_entries").insert(entries);
    if (ins.error) throw new Error(ins.error.message);

    // Tag exactly the expenses paid with this period; closePayroll marks only these reimbursed
    const included = expenses.filter((e) => ids.has(e.employee_id)).map((e) => e.id);
    for (let i = 0; i < included.length; i += 200) {
      await admin.from("expenses").update({ reimbursed_in_period_id: period.id }).in("id", included.slice(i, i + 200)).eq("status", "approved");
    }

    await admin
      .from("payroll_periods")
      .update({ status: "calculated", run_by: actor.id, run_at: new Date().toISOString() })
      .eq("id", period.id);

    await logAudit({
      actorId: actor.id,
      actorUsername: actor.username,
      action: "payroll_calculated",
      entityType: "payroll_periods",
      entityId: period.id,
      newValues: { entries: entries.length, expenses: included.length, deductions_enabled: rules.deductionsEnabled },
    });
  } catch (e) {
    console.error("[payroll] runPayroll failed", e);
    return { error: "generic" };
  }

  revalidatePath(`/payroll/${period.id}`);
  revalidatePath("/payroll");
  return undefined;
}

export async function approvePayroll(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("payroll.approve");
  const periodId = z.string().uuid().safeParse(formData.get("period_id"));
  if (!periodId.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: approved, error } = await admin
    .from("payroll_periods")
    .update({ status: "approved", approved_by: actor.id, approved_at: new Date().toISOString() })
    .eq("id", periodId.data)
    .eq("status", "calculated")
    .select("id");
  if (error) return { error: "generic" };
  if (!approved || approved.length === 0) return { error: "invalid_status" };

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
  const { data: closed, error } = await admin
    .from("payroll_periods")
    .update({ status: "closed", closed_by: actor.id, closed_at: new Date().toISOString() })
    .eq("id", periodId.data)
    .eq("status", "approved")
    .select("id");
  if (error) return { error: "generic" };
  if (!closed || closed.length === 0) return { error: "invalid_status" };

  // Only the expenses that runPayroll included in this period's entries
  await admin
    .from("expenses")
    .update({ status: "reimbursed" })
    .eq("reimbursed_in_period_id", periodId.data)
    .eq("status", "approved");

  await logAudit({ actorId: actor.id, actorUsername: actor.username, action: "payroll_closed", entityType: "payroll_periods", entityId: periodId.data });
  revalidatePath(`/payroll/${periodId.data}`);
  revalidatePath("/payroll");
  return undefined;
}

export async function adjustEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("payroll.adjust");
  const entryId = z.string().uuid().safeParse(formData.get("entry_id"));
  const adjustments = z.coerce.number().min(-1_000_000).max(1_000_000).safeParse(formData.get("adjustments"));
  const notes = z.string().trim().max(500).optional().safeParse(formData.get("adjustment_notes") || undefined);
  if (!entryId.success || !adjustments.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: entry } = await admin
    .from("payroll_entries")
    .select("gross, deductions_total, adjustments, period_id, period:payroll_periods(status)")
    .eq("id", entryId.data)
    .single();
  if (!entry) return { error: "generic" };
  // Approved / closed payrolls are locked
  const status = one(entry.period as unknown as { status: string } | null)?.status;
  if (status !== "calculated") return { error: "invalid_status" };

  const { error } = await admin
    .from("payroll_entries")
    .update({
      adjustments: adjustments.data,
      adjustment_notes: notes.success ? (notes.data ?? null) : null,
      net: applyAdjustment(entry, adjustments.data),
    })
    .eq("id", entryId.data);
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "payroll_entry_adjusted",
    entityType: "payroll_entries",
    entityId: entryId.data,
    oldValues: { adjustments: entry.adjustments },
    newValues: { adjustments: adjustments.data },
  });
  revalidatePath(`/payroll/${entry.period_id}`);
  return undefined;
}
