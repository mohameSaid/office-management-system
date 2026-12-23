import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Badge, TableWrap, StatCard } from "@/components/ui";
import { PayrollActionForm } from "./payroll-action-form";
import Link from "next/link";

export default async function PayrollDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("payroll.view", "payroll.run");
  const { id } = await params;
  const [t, locale] = await Promise.all([getTranslations("payroll"), getLocale()]);
  const supabase = await createClient();

  const { data: period } = await supabase.from("payroll_periods").select("*").eq("id", id).single();
  if (!period) return <div className="p-6">{t("notFound")}</div>;

  type Entry = {
    id: string;
    employee_id: string;
    base_salary: number;
    present_days: number;
    absent_days: number;
    attendance_deductions: number;
    leave_deductions: number;
    overtime_pay: number;
    expense_reimbursements: number;
    adjustments: number;
    gross: number;
    deductions_total: number;
    net: number;
    employee: { full_name_ar: string; full_name_en: string | null; employee_code: string } | null;
  };
  const { data } = await supabase
    .from("payroll_entries")
    .select("*, employee:employees(full_name_ar, full_name_en, employee_code)")
    .eq("period_id", id)
    .order("created_at");
  const entries = (data ?? []) as Entry[];

  const totalGross = entries.reduce((s, e) => s + Number(e.gross), 0);
  const totalDeductions = entries.reduce((s, e) => s + Number(e.deductions_total), 0);
  const totalNet = entries.reduce((s, e) => s + Number(e.net), 0);

  const monthName = new Date(period.year, period.month - 1).toLocaleString(locale === "ar" ? "ar" : "en", { month: "long", year: "numeric" });
  const fmt = (n: number) => Number(n).toLocaleString(locale === "ar" ? "ar-EG" : "en-US", { minimumFractionDigits: 2 });

  return (
    <>
      <PageHeader title={`${t("title")} — ${monthName}`} />

      <div className="mb-6 flex items-center gap-3">
        <Badge tone={period.status === "closed" ? "green" : period.status === "approved" ? "blue" : period.status === "calculated" ? "amber" : "slate"}>
          {t(`statusValues.${period.status}`)}
        </Badge>
        <PayrollActionForm periodId={id} status={period.status} />
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label={t("totalGross")} value={fmt(totalGross)} />
        <StatCard label={t("totalDeductions")} value={fmt(totalDeductions)} />
        <StatCard label={t("totalNet")} value={fmt(totalNet)} />
      </div>

      <TableWrap>
        <table className="w-full text-sm">
          <thead className="bg-slate-50/80">
            <tr>
              <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الموظف" : "Employee"}</th>
              <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("baseSalary")}</th>
              <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("deductions")}</th>
              <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("overtime")}</th>
              <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("adjustments")}</th>
              <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("net")}</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.map((e) => (
              <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                <td className="px-4 py-3 font-medium">
                  {e.employee ? (locale === "ar" ? e.employee.full_name_ar : (e.employee.full_name_en || e.employee.full_name_ar)) : "-"}
                </td>
                <td className="px-4 py-3 text-slate-600">{fmt(e.base_salary)}</td>
                <td className="px-4 py-3 text-red-600">{fmt(e.deductions_total)}</td>
                <td className="px-4 py-3 text-green-600">{fmt(e.overtime_pay)}</td>
                <td className="px-4 py-3">{fmt(e.adjustments)}</td>
                <td className="px-4 py-3 font-semibold">{fmt(e.net)}</td>
                <td className="px-4 py-3">
                  <Link href={`/payroll/${id}/${e.employee_id}`} className="text-primary-600 hover:underline text-xs">{t("slip")}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}
