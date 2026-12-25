import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { must } from "@/lib/supabase/query";
import { dateInTz } from "@/lib/time";
import { monthLabel } from "@/lib/utils";
import { PageHeader, Badge, EmptyState, TableWrap } from "@/components/ui";
import { Banknote } from "lucide-react";
import Link from "next/link";
import { PayrollCreateForm } from "./payroll-create-form";

export default async function PayrollPage() {
  await requirePermission("payroll.view", "payroll.run");
  const [t, locale, permissions, tz, supabase] = await Promise.all([
    getTranslations("payroll"),
    getLocale(),
    getMyPermissions(),
    getOfficeTimezone(),
    createClient(),
  ]);

  const periods = must(
    await supabase
      .from("payroll_periods")
      .select("id, month, year, status, run_at, created_at")
      .order("year", { ascending: false })
      .order("month", { ascending: false })
      .limit(50),
    "payroll.periods",
  );

  const statusTone = (s: string) => {
    if (s === "closed") return "green" as const;
    if (s === "approved") return "blue" as const;
    if (s === "calculated") return "amber" as const;
    return "slate" as const;
  };


  return (
    <>
      <PageHeader title={t("title")} />

      {permissions.includes("payroll.run") && (
        <div className="mb-6 max-w-md">
          <PayrollCreateForm />
        </div>
      )}

      {!periods || periods.length === 0 ? (
        <EmptyState icon={Banknote} title={t("noPeriods")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("period")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("status")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("runAt")}</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {periods.map((p) => (
                <tr key={p.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{monthLabel(p.year, p.month, locale)}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(p.status)}>{t(`statusValues.${p.status}`)}</Badge></td>
                  <td className="px-4 py-3 text-slate-600">{p.run_at ? dateInTz(new Date(p.run_at), tz) : "—"}</td>
                  <td className="px-4 py-3">
                    <Link href={`/payroll/${p.id}`} className="text-primary-600 hover:underline text-sm">{t("viewDetails")}</Link>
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
