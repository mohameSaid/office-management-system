import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { localName } from "@/lib/utils";
import { PageHeader, Badge, TableWrap, EmptyState } from "@/components/ui";
import { CalendarDays } from "lucide-react";
import { LeaveTypeForm } from "./leave-type-form";

const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500";

export default async function LeaveTypesPage() {
  await requirePermission("leaves.manage_types");
  const [t, tc, locale, supabase] = await Promise.all([getTranslations("leaves"), getTranslations("common"), getLocale(), createClient()]);
  const types = must(await supabase.from("leave_types").select("*").order("created_at"), "leave types") ?? [];

  return (
    <>
      <PageHeader title={t("types")} />

      <div className="mb-6 max-w-2xl">
        <LeaveTypeForm />
      </div>

      {types.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("noTypes")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className={th}>{t("name")}</th>
                <th className={th}>{t("annualBalance")}</th>
                <th className={th}>{t("maxConsecutiveDays")}</th>
                <th className={th}>{t("isPaid")}</th>
                <th className={th}>{t("requiresApproval")}</th>
                <th className={th}>{tc("status")}</th>
                <th className={th}>{tc("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {types.map((lt) => (
                <tr key={lt.id} className="align-top transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{localName(lt, locale)}</td>
                  <td className="px-4 py-3 text-slate-600">{lt.annual_balance}</td>
                  <td className="px-4 py-3 text-slate-600">{lt.max_consecutive_days ?? "—"}</td>
                  <td className="px-4 py-3"><Badge tone={lt.is_paid ? "green" : "slate"}>{lt.is_paid ? t("yes") : t("no")}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={lt.requires_approval ? "blue" : "slate"}>{lt.requires_approval ? t("yes") : t("no")}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={lt.is_active ? "green" : "slate"}>{lt.is_active ? tc("active") : tc("inactive")}</Badge></td>
                  <td className="px-4 py-3">
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-primary-600">{tc("edit")}</summary>
                      <div className="mt-3 w-[32rem] max-w-full">
                        <LeaveTypeForm type={lt} />
                      </div>
                    </details>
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
