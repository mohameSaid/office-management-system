"use server";

import { requirePermission } from "@/lib/auth/session";
import { attendanceSummary, leaveSummary, payrollSummary, expenseSummary, employeeRoster, type ReportRow } from "./generators";
import { toCsv } from "./export";

export type ReportResult = { rows: ReportRow[]; csv: string } | { error: string };

export async function generateReport(type: string, params: Record<string, string>): Promise<ReportResult> {
  await requirePermission("reports.view");

  try {
    let rows: ReportRow[];
    switch (type) {
      case "attendance":
        rows = await attendanceSummary({ startDate: params.startDate, endDate: params.endDate });
        break;
      case "leave":
        rows = await leaveSummary({ year: Number(params.year) });
        break;
      case "payroll":
        rows = await payrollSummary({ periodId: params.periodId });
        break;
      case "expense":
        rows = await expenseSummary({ startDate: params.startDate, endDate: params.endDate });
        break;
      case "roster":
        rows = await employeeRoster();
        break;
      default:
        return { error: "unknown_report_type" };
    }
    return { rows, csv: toCsv(rows) };
  } catch {
    return { error: "generic" };
  }
}
