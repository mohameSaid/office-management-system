import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Card, StatCard } from "@/components/ui";

export default async function PaySlipPage({ params }: { params: Promise<{ id: string; employeeId: string }> }) {
  await requirePermission("payroll.view", "payroll.run");
  const { id, employeeId } = await params;
  const [t, locale] = await Promise.all([getTranslations("payroll"), getLocale()]);
  const supabase = await createClient();

  const { data: period } = await supabase.from("payroll_periods").select("month, year").eq("id", id).single();
  const { data: entry } = await supabase
    .from("payroll_entries")
    .select("*, employee:employees(full_name_ar, full_name_en, employee_code)")
    .eq("period_id", id)
    .eq("employee_id", employeeId)
    .single();

  if (!period || !entry) return <div className="p-6">{t("notFound")}</div>;

  const emp = entry.employee as { full_name_ar: string; full_name_en: string | null; employee_code: string } | null;
  const name = emp ? (locale === "ar" ? emp.full_name_ar : (emp.full_name_en || emp.full_name_ar)) : "-";
  const monthName = new Date(period.year, period.month - 1).toLocaleString(locale === "ar" ? "ar" : "en", { month: "long", year: "numeric" });
  const fmt = (n: number) => Number(n).toLocaleString(locale === "ar" ? "ar-EG" : "en-US", { minimumFractionDigits: 2 });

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
