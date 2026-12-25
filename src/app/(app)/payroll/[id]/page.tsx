import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { displayName, formatMoney, monthLabel, one } from "@/lib/utils";
import { PageHeader, Badge, TableWrap, StatCard } from "@/components/ui";
import { PayrollActionForm } from "./payroll-action-form";
import { AdjustEntryForm } from "./adjust-entry-form";
import Link from "next/link";

export default async function PayrollDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("payroll.view", "payroll.run");
  const { id } = await params;
  const [t, tc, locale, supabase, permissions] = await Promise.all([
    getTranslations("payroll"),
    getTranslations("common"),
    getLocale(),
    createClient(),
    getMyPermissions(),
  ]);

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
    adjustment_notes: string | null;
    gross: number;
    deductions_total: number;
    net: number;
    employee: { employee_code: string; profile: { full_name_ar: string; full_name_en: string | null } | null } | null;
  };
  const [periodRes, entriesRes] = await Promise.all([
    supabase.from("payroll_periods").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("payroll_entries")
      .select("*, employee:employees(employee_code, profile:profiles(full_name_ar, full_name_en))")
      .eq("period_id", id)
      .order("created_at"),
  ]);
  const period = must(periodRes, "payroll.period");
  if (!period) return <div className="p-6">{t("notFound")}</div>;
  const entries = must(entriesRes, "payroll.entries") as unknown as Entry[];

  const totalGross = entries.reduce((s, e) => s + Number(e.gross), 0);
  const totalDeductions = entries.reduce((s, e) => s + Number(e.deductions_total), 0);
  const totalNet = entries.reduce((s, e) => s + Number(e.net), 0);
  const canAdjust = permissions.includes("payroll.adjust") && period.status === "calculated";

  const monthName = monthLabel(period.year, period.month, locale);
  const fmt = (n: number) => formatMoney(n, locale);

  return (
    <>
      <PageHeader title={`${t("title")} — ${monthName}`} />

      <div className="mb-6 flex items-center gap-3">
        <Badge tone={period.status === "closed" ? "green" : period.status === "approved" ? "blue" : period.status === "calculated" ? "amber" : "slate"}>
          {t(`statusValues.${period.status}`)}
        </Badge>
        <PayrollActionForm
          periodId={id}
          status={period.status}
          canRun={permissions.includes("payroll.run")}
          canApprove={permissions.includes("payroll.approve")}
          canClose={permissions.includes("payroll.close")}
        />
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
              <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{tc("employee")}</th>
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
                  {displayName(one(one(e.employee)?.profile), locale)}
                  <span className="ms-2 text-xs text-slate-400">{one(e.employee)?.employee_code}</span>
                </td>
                <td className="px-4 py-3 text-slate-600">{fmt(e.base_salary)}</td>
                <td className="px-4 py-3 text-red-600">{fmt(e.deductions_total)}</td>
                <td className="px-4 py-3 text-green-600">{fmt(e.overtime_pay)}</td>
                <td className="px-4 py-3">
                  {canAdjust ? <AdjustEntryForm entryId={e.id} adjustments={Number(e.adjustments)} notes={e.adjustment_notes} /> : fmt(e.adjustments)}
                </td>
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
