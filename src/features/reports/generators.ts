import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type ReportRow = Record<string, string | number | null>;

export async function attendanceSummary(params: { startDate: string; endDate: string }): Promise<ReportRow[]> {
  const admin = createAdminClient();
  const { data: records } = await admin
    .from("attendance_records")
    .select("employee:employees(full_name_ar, full_name_en, employee_code), date, status, late_minutes, overtime_minutes")
    .gte("date", params.startDate)
    .lte("date", params.endDate)
    .order("date");

  type R = { employee: { full_name_ar: string; full_name_en: string | null; employee_code: string } | null; date: string; status: string; late_minutes: number; overtime_minutes: number };
  const rows = (records ?? []) as unknown as unknown as R[];

  const grouped = new Map<string, { name: string; code: string; present: number; absent: number; late: number; lateMin: number; otMin: number }>();
  for (const r of rows) {
    const key = r.employee?.employee_code ?? "?";
    if (!grouped.has(key)) grouped.set(key, { name: r.employee?.full_name_en || r.employee?.full_name_ar || "-", code: key, present: 0, absent: 0, late: 0, lateMin: 0, otMin: 0 });
    const g = grouped.get(key)!;
    if (r.status === "present" || r.status === "remote") g.present++;
    else if (r.status === "late") { g.present++; g.late++; }
    else if (r.status === "absent") g.absent++;
    g.lateMin += Number(r.late_minutes ?? 0);
    g.otMin += Number(r.overtime_minutes ?? 0);
  }

  return [...grouped.values()].map((g) => ({
    employee_code: g.code,
    employee_name: g.name,
    present_days: g.present,
    absent_days: g.absent,
    late_days: g.late,
    total_late_minutes: g.lateMin,
    total_overtime_minutes: g.otMin,
  }));
}

export async function leaveSummary(params: { year: number }): Promise<ReportRow[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("leave_balances")
    .select("employee:employees(full_name_ar, full_name_en, employee_code), leave_type:leave_types(name_en), total, used, adjustment, year")
    .eq("year", params.year);

  type R = { employee: { full_name_ar: string; full_name_en: string | null; employee_code: string } | null; leave_type: { name_en: string } | null; total: number; used: number; adjustment: number; year: number };
  return ((data ?? []) as unknown as R[]).map((b) => ({
    employee_code: b.employee?.employee_code ?? "-",
    employee_name: b.employee?.full_name_en || b.employee?.full_name_ar || "-",
    leave_type: b.leave_type?.name_en ?? "-",
    total: Number(b.total),
    used: Number(b.used),
    adjustment: Number(b.adjustment),
    remaining: Number(b.total) + Number(b.adjustment) - Number(b.used),
  }));
}

export async function payrollSummary(params: { periodId: string }): Promise<ReportRow[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("payroll_entries")
    .select("employee:employees(full_name_ar, full_name_en, employee_code), base_salary, attendance_deductions, leave_deductions, overtime_pay, expense_reimbursements, adjustments, gross, deductions_total, net")
    .eq("period_id", params.periodId);

  type R = { employee: { full_name_ar: string; full_name_en: string | null; employee_code: string } | null; base_salary: number; attendance_deductions: number; leave_deductions: number; overtime_pay: number; expense_reimbursements: number; adjustments: number; gross: number; deductions_total: number; net: number };
  return ((data ?? []) as unknown as R[]).map((e) => ({
    employee_code: e.employee?.employee_code ?? "-",
    employee_name: e.employee?.full_name_en || e.employee?.full_name_ar || "-",
    base_salary: Number(e.base_salary),
    attendance_deductions: Number(e.attendance_deductions),
    leave_deductions: Number(e.leave_deductions),
    overtime_pay: Number(e.overtime_pay),
    expense_reimbursements: Number(e.expense_reimbursements),
    adjustments: Number(e.adjustments),
    gross: Number(e.gross),
    deductions_total: Number(e.deductions_total),
    net: Number(e.net),
  }));
}

export async function expenseSummary(params: { startDate: string; endDate: string }): Promise<ReportRow[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("expenses")
    .select("employee:employees(full_name_ar, full_name_en, employee_code), expense_type:expense_types(name_en), amount, date, status")
    .gte("date", params.startDate)
    .lte("date", params.endDate)
    .order("date");

  type R = { employee: { full_name_ar: string; full_name_en: string | null; employee_code: string } | null; expense_type: { name_en: string } | null; amount: number; date: string; status: string };
  return ((data ?? []) as unknown as R[]).map((e) => ({
    employee_code: e.employee?.employee_code ?? "-",
    employee_name: e.employee?.full_name_en || e.employee?.full_name_ar || "-",
    expense_type: e.expense_type?.name_en ?? "-",
    amount: Number(e.amount),
    date: e.date,
    status: e.status,
  }));
}

export async function employeeRoster(): Promise<ReportRow[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("employees")
    .select("employee_code, full_name_ar, full_name_en, job_title_en, department:departments(name_en), status, hire_date, base_salary")
    .order("employee_code");

  type R = { employee_code: string; full_name_ar: string; full_name_en: string | null; job_title_en: string | null; department: { name_en: string } | null; status: string; hire_date: string | null; base_salary: number | null };
  return ((data ?? []) as unknown as R[]).map((e) => ({
    employee_code: e.employee_code,
    name: e.full_name_en || e.full_name_ar,
    job_title: e.job_title_en ?? "-",
    department: e.department?.name_en ?? "-",
    status: e.status,
    hire_date: e.hire_date ?? "-",
    base_salary: e.base_salary != null ? Number(e.base_salary) : null,
  }));
}
