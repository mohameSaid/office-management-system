import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getMyEmployeeId, getMyPermissions, requireUser } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { displayName, formatMoney, monthLabel, one } from "@/lib/utils";
import { PageHeader, Card, StatCard } from "@/components/ui";

export default async function PaySlipPage({ params }: { params: Promise<{ id: string; employeeId: string }> }) {
  await requireUser();
  const { id, employeeId } = await params;
  const [permissions, myEmployeeId] = await Promise.all([getMyPermissions(), getMyEmployeeId()]);
  // Payroll staff see every slip; everyone else only their own (RLS payroll_entries_own enforces it too)
  const isPayroll = permissions.includes("payroll.view") || permissions.includes("payroll.run");
  if (!isPayroll && employeeId !== myEmployeeId) redirect("/forbidden");

  const [t, locale, supabase] = await Promise.all([getTranslations("payroll"), getLocale(), createClient()]);
  const [periodRes, entryRes] = await Promise.all([
    supabase.from("payroll_periods").select("month, year, status").eq("id", id).maybeSingle(),
    supabase
      .from("payroll_entries")
      .select("*, employee:employees(employee_code, profile:profiles(full_name_ar, full_name_en))")
      .eq("period_id", id)
      .eq("employee_id", employeeId)
      .maybeSingle(),
  ]);
  const period = must(periodRes, "payroll.slip.period");
  const entry = must(entryRes, "payroll.slip.entry");

  if (!period || !entry) return <div className="p-6">{t("notFound")}</div>;
  // Employees only see their slip once the payroll is approved
  if (!isPayroll && period.status !== "approved" && period.status !== "closed") return <div className="p-6">{t("notFound")}</div>;

  const emp = one(entry.employee as { employee_code: string; profile: unknown } | null);
  const name = displayName(one(emp?.profile as { full_name_ar: string; full_name_en: string | null } | null), locale);
  const monthName = monthLabel(period.year, period.month, locale);
  const fmt = (n: number) => formatMoney(n, locale);

  const rows: [string, string, "normal" | "green" | "red"][] = [
    [t("baseSalary"), fmt(entry.base_salary), "normal"],
    [t("presentDays"), `${entry.present_days} / ${entry.working_days}`, "normal"],
    [t("absentDays"), String(entry.absent_days), "normal"],
    [t("lateDays"), `${entry.late_days} (${entry.total_late_minutes} min)`, "normal"],
    [t("attendanceDeductions"), fmt(entry.attendance_deductions), "red"],
    [t("leaveDeductions"), `${entry.leave_days_unpaid}d → ${fmt(entry.leave_deductions)}`, "red"],
    [t("overtimePay"), `${entry.overtime_hours}h → ${fmt(entry.overtime_pay)}`, "green"],
    [t("expenseReimbursements"), fmt(entry.expense_reimbursements), "green"],
    [t("adjustments"), fmt(entry.adjustments), entry.adjustments >= 0 ? "green" : "red"],
  ];

  return (
    <>
      <PageHeader title={`${t("slip")} — ${name}`} />
      <p className="mb-4 text-sm text-slate-500">{monthName} • {emp?.employee_code}</p>

      <Card className="mb-6">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            {rows.map(([label, value, tone]) => (
              <tr key={label}>
                <td className="py-2 font-medium text-slate-700">{label}</td>
                <td className={`py-2 text-end ${tone === "red" ? "text-red-600" : tone === "green" ? "text-green-600" : "text-slate-900"}`}>{value}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-slate-300">
            <tr>
              <td className="py-3 font-semibold text-slate-900">{t("gross")}</td>
              <td className="py-3 text-end font-semibold">{fmt(entry.gross)}</td>
            </tr>
            <tr>
              <td className="py-2 font-semibold text-red-700">{t("totalDeductions")}</td>
              <td className="py-2 text-end font-semibold text-red-700">-{fmt(entry.deductions_total)}</td>
            </tr>
            <tr className="bg-primary-50/50">
              <td className="py-3 font-bold text-primary-900">{t("net")}</td>
              <td className="py-3 text-end font-bold text-primary-900">{fmt(entry.net)}</td>
            </tr>
          </tfoot>
        </table>
      </Card>

      {entry.adjustment_notes && (
        <Card>
          <h3 className="font-semibold text-slate-900 mb-2">{t("adjustmentNotes")}</h3>
          <p className="text-sm text-slate-600">{entry.adjustment_notes}</p>
        </Card>
      )}
    </>
  );
}
