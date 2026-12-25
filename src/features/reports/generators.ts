import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { displayName, localName, one } from "@/lib/utils";
import { fetchAll } from "@/lib/supabase/query";

export type ReportRow = Record<string, string | number | null>;

type Page<T> = { data: T[] | null; error: { message: string; code?: string } | null };

/**
 * Report generators read through the caller's session client, so row-level
 * security decides what each user sees (a team manager gets their team, an
 * employee only their own rows). Names live on profiles, not employees.
 */
type Ctx = { db: SupabaseClient; locale: string; canViewSalary: boolean; departmentId?: string | null };

type Person = { employee_code: string; profile: unknown } | null;
/** Employee embed; an inner join when filtering by department so non-matching rows drop out. */
const employeeEmbed = (ctx: Ctx, fk = ""): string =>
  `employee:employees${fk ? `!${fk}` : ""}${ctx.departmentId ? "!inner" : ""}(employee_code, department_id, profile:profiles(full_name_ar, full_name_en))`;


function who(employee: unknown, locale: string) {
  const e = one(employee as Person | Person[]);
  const p = one(e?.profile as { full_name_ar: string; full_name_en: string | null } | null);
  return { code: e?.employee_code ?? "-", name: displayName(p, locale, "-") };
}

export async function attendanceSummary(ctx: Ctx, params: { startDate: string; endDate: string }): Promise<ReportRow[]> {
  type R = { employee_id: string; employee: unknown; status: string; late_minutes: number; overtime_minutes: number };
  const { db, locale } = ctx;
  const cols: string = `employee_id, ${employeeEmbed(ctx)}, status, late_minutes, overtime_minutes`;
  const rows = await fetchAll<R>((from, to) => {
    let q = db.from("attendance_records").select(cols).gte("date", params.startDate).lte("date", params.endDate);
    if (ctx.departmentId) q = q.eq("employee.department_id", ctx.departmentId);
    return q.order("date").order("id").range(from, to) as unknown as PromiseLike<Page<R>>;
  },
    "report",
  );

  const grouped = new Map<string, { name: string; code: string; present: number; absent: number; late: number; lateMin: number; otMin: number }>();
  for (const r of rows) {
    let g = grouped.get(r.employee_id);
    if (!g) {
      const p = who(r.employee, locale);
      g = { name: p.name, code: p.code, present: 0, absent: 0, late: 0, lateMin: 0, otMin: 0 };
      grouped.set(r.employee_id, g);
    }
    if (r.status === "present" || r.status === "remote") g.present++;
    else if (r.status === "late") {
      g.present++;
      g.late++;
    } else if (r.status === "absent") g.absent++;
    g.lateMin += Number(r.late_minutes ?? 0);
    g.otMin += Number(r.overtime_minutes ?? 0);
  }

  return [...grouped.values()]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((g) => ({
      employee_code: g.code,
      employee_name: g.name,
      present_days: g.present,
      absent_days: g.absent,
      late_days: g.late,
      total_late_minutes: g.lateMin,
      total_overtime_minutes: g.otMin,
    }));
}

export async function leaveSummary(ctx: Ctx, params: { year: number }): Promise<ReportRow[]> {
  const { db, locale } = ctx;
  type R = { employee: unknown; leave_type: unknown; total: number; used: number; adjustment: number };
  const cols: string = `${employeeEmbed(ctx)}, leave_type:leave_types(name_ar, name_en), total, used, adjustment`;
  const rows = await fetchAll<R>((from, to) => {
    let q = db.from("leave_balances").select(cols).eq("year", params.year);
    if (ctx.departmentId) q = q.eq("employee.department_id", ctx.departmentId);
    return q.order("id").range(from, to) as unknown as PromiseLike<Page<R>>;
  },
    "report",
  );
  return rows.map((b) => {
    const p = who(b.employee, locale);
    return {
      employee_code: p.code,
      employee_name: p.name,
      leave_type: localName(one(b.leave_type as { name_ar: string; name_en: string } | null), locale),
      total: Number(b.total),
      used: Number(b.used),
      adjustment: Number(b.adjustment),
      remaining: Number(b.total) + Number(b.adjustment) - Number(b.used),
    };
  });
}

export async function payrollSummary(ctx: Ctx, params: { periodId: string }): Promise<ReportRow[]> {
  const { db, locale } = ctx;
  type R = {
    employee: unknown;
    base_salary: number;
    attendance_deductions: number;
    leave_deductions: number;
    overtime_pay: number;
    expense_reimbursements: number;
    adjustments: number;
    gross: number;
    deductions_total: number;
    net: number;
  };
  const cols: string = `${employeeEmbed(ctx)}, base_salary, attendance_deductions, leave_deductions, overtime_pay, expense_reimbursements, adjustments, gross, deductions_total, net`;
  const rows = await fetchAll<R>((from, to) => {
    let q = db.from("payroll_entries").select(cols).eq("period_id", params.periodId);
    if (ctx.departmentId) q = q.eq("employee.department_id", ctx.departmentId);
    return q.order("id").range(from, to) as unknown as PromiseLike<Page<R>>;
  },
    "report",
  );
  return rows.map((e) => {
    const p = who(e.employee, locale);
    return {
      employee_code: p.code,
      employee_name: p.name,
      base_salary: Number(e.base_salary),
      attendance_deductions: Number(e.attendance_deductions),
      leave_deductions: Number(e.leave_deductions),
      overtime_pay: Number(e.overtime_pay),
      expense_reimbursements: Number(e.expense_reimbursements),
      adjustments: Number(e.adjustments),
      gross: Number(e.gross),
      deductions_total: Number(e.deductions_total),
      net: Number(e.net),
    };
  });
}

export async function expenseSummary(ctx: Ctx, params: { startDate: string; endDate: string }): Promise<ReportRow[]> {
  type R = { employee: unknown; expense_type: unknown; amount: number; date: string; status: string };
  // expenses has two FKs to employees (employee_id, approved_by): name the one we mean
  const { db, locale } = ctx;
  const cols: string = `${employeeEmbed(ctx, "expenses_employee_id_fkey")}, expense_type:expense_types(name_ar, name_en), amount, date, status`;
  const rows = await fetchAll<R>((from, to) => {
    let q = db.from("expenses").select(cols).gte("date", params.startDate).lte("date", params.endDate);
    if (ctx.departmentId) q = q.eq("employee.department_id", ctx.departmentId);
    return q.order("date").order("id").range(from, to) as unknown as PromiseLike<Page<R>>;
  },
    "report",
  );
  return rows.map((e) => {
    const p = who(e.employee, locale);
    return {
      employee_code: p.code,
      employee_name: p.name,
      expense_type: localName(one(e.expense_type as { name_ar: string; name_en: string } | null), locale),
      amount: Number(e.amount),
      date: e.date,
      status: e.status,
    };
  });
}

export async function employeeRoster({ db, locale, canViewSalary, departmentId }: Ctx): Promise<ReportRow[]> {
  type R = { id: string; employee_code: string; job_title: string | null; status: string; hire_date: string | null; profile: unknown; department: unknown };
  const rows = await fetchAll<R>((from, to) => {
    let q = db
      .from("employees")
      .select("id, employee_code, job_title, status, hire_date, profile:profiles(full_name_ar, full_name_en), department:departments!employees_department_id_fkey(name_ar, name_en)");
    if (departmentId) q = q.eq("department_id", departmentId);
    return q.order("employee_code").range(from, to);
  },
    "report",
  );

  // Current salary = newest salary_history row; only for callers allowed to see salaries
  const salaries = new Map<string, number>();
  if (canViewSalary && rows.length > 0) {
    const history = await fetchAll<{ employee_id: string; base_salary: number }>((from, to) =>
      db
        .from("salary_history")
        .select("employee_id, base_salary, effective_from")
        .lte("effective_from", new Date().toISOString().slice(0, 10))
        .order("effective_from", { ascending: false })
        .order("id")
        .range(from, to),
      "report.salaries",
    );
    for (const h of history) if (!salaries.has(h.employee_id)) salaries.set(h.employee_id, Number(h.base_salary));
  }

  return rows.map((e) => {
    const base: ReportRow = {
      employee_code: e.employee_code,
      name: displayName(one(e.profile as { full_name_ar: string; full_name_en: string | null } | null), locale, "-"),
      job_title: e.job_title ?? "-",
      department: localName(one(e.department as { name_ar: string; name_en: string } | null), locale),
      status: e.status,
      hire_date: e.hire_date ?? "-",
    };
    if (canViewSalary) base.base_salary = salaries.get(e.id) ?? null;
    return base;
  });
}
