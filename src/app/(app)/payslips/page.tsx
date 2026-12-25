import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Banknote } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMyEmployeeId, requireUser } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { formatMoney, monthLabel, one } from "@/lib/utils";
import { NoEmployeeNotice } from "@/components/no-employee-notice";
import { PageHeader, Badge, EmptyState, TableWrap } from "@/components/ui";

/** An employee's own pay slips, for periods that were approved or closed. */
export default async function MyPayslipsPage() {
  await requireUser();
  const [t, locale, employeeId, supabase] = await Promise.all([
    getTranslations("payroll"),
    getLocale(),
    getMyEmployeeId(),
    createClient(),
  ]);
  if (!employeeId) {
    return (
      <>
        <PageHeader title={t("myPayslips")} />
        <NoEmployeeNotice />
      </>
    );
  }

  const entries = (
    must(
      await supabase
        .from("payroll_entries")
        .select("id, net, gross, period:payroll_periods!inner(id, year, month, status)")
        .eq("employee_id", employeeId)
        .in("period.status", ["approved", "closed"]),
      "payslips",
    ) ?? []
  )
    .map((e) => ({ ...e, period: one(e.period as unknown as { id: string; year: number; month: number; status: string } | null) }))
    .filter((e) => e.period)
    .sort((a, b) => b.period!.year - a.period!.year || b.period!.month - a.period!.month);

  return (
    <>
      <PageHeader title={t("myPayslips")} description={t("myPayslipsHint")} />
      {entries.length === 0 ? (
        <EmptyState icon={Banknote} title={t("noPayslips")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("period")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("gross")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("net")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("status")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{monthLabel(e.period!.year, e.period!.month, locale)}</td>
                  <td className="px-4 py-3 text-slate-600">{formatMoney(e.gross, locale)}</td>
                  <td className="px-4 py-3 font-semibold">{formatMoney(e.net, locale)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={e.period!.status === "closed" ? "slate" : "green"}>{t(`statusValues.${e.period!.status}`)}</Badge>
                  </td>
                  <td className="px-4 py-3 text-end">
                    <Link href={`/payroll/${e.period!.id}/${employeeId}`} className="text-sm font-medium text-primary-600 hover:text-primary-700">
                      {t("viewDetails")}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
