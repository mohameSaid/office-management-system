"use server";

import { z } from "zod";
import { getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { isIsoDate } from "@/lib/time";
import { attendanceSummary, leaveSummary, payrollSummary, expenseSummary, employeeRoster, type ReportRow } from "./generators";
import { toCsv } from "./export";

export type ReportResult = { rows: ReportRow[]; csv: string | null } | { error: string };

const range = z
  .object({ startDate: z.string().refine(isIsoDate), endDate: z.string().refine(isIsoDate) })
  .refine((r) => r.startDate <= r.endDate);

export async function generateReport(type: string, params: Record<string, string>): Promise<ReportResult> {
  await requirePermission("reports.view");
  const [permissions, locale, db] = await Promise.all([getMyPermissions(), getLocale(), createClient()]);
  const dept = z.string().uuid().safeParse(params.dept);
  const ctx = { db, locale, canViewSalary: permissions.includes("employees.view_salary"), departmentId: dept.success ? dept.data : null };

  try {
    let rows: ReportRow[];
    switch (type) {
      case "attendance":
      case "expense": {
        const r = range.safeParse(params);
        if (!r.success) return { error: "invalid_input" };
        rows = type === "attendance" ? await attendanceSummary(ctx, r.data) : await expenseSummary(ctx, r.data);
        break;
      }
      case "leave": {
        const year = z.coerce.number().int().min(2020).max(2100).safeParse(params.year ?? new Date().getFullYear());
        if (!year.success) return { error: "invalid_input" };
        rows = await leaveSummary(ctx, { year: year.data });
        break;
      }
      case "payroll": {
        const periodId = z.string().uuid().safeParse(params.periodId);
        if (!periodId.success) return { error: "invalid_input" };
        rows = await payrollSummary(ctx, { periodId: periodId.data });
        break;
      }
      case "roster":
        rows = await employeeRoster(ctx);
        break;
      default:
        return { error: "invalid_input" };
    }
    // CSV is only produced for users allowed to export
    return { rows, csv: permissions.includes("reports.export") ? toCsv(rows) : null };
  } catch (e) {
    console.error("[reports] generateReport failed", type, e);
    return { error: "generic" };
  }
}
