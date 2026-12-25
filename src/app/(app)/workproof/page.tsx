import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { must } from "@/lib/supabase/query";
import { todayInTz } from "@/lib/time";
import { localName } from "@/lib/utils";
import { NoEmployeeNotice } from "@/components/no-employee-notice";
import { PageHeader, EmptyState, TableWrap } from "@/components/ui";
import { ClipboardCheck } from "lucide-react";
import { WorkProofForm } from "./workproof-form";

export default async function WorkProofPage() {
  await requirePermission("workproof.submit");
  const [t, locale, employeeId, tz, supabase] = await Promise.all([
    getTranslations("workproof"),
    getLocale(),
    getMyEmployeeId(),
    getOfficeTimezone(),
    createClient(),
  ]);

  type Entry = { id: string; date: string; hours: number; description: string; client: { name_ar: string; name_en: string | null } | null };
  const [clients, entries] = await Promise.all([
    supabase.from("clients").select("id, name_ar, name_en").eq("status", "active").order("name_ar").then((r) => must(r, "clients") ?? []),
    employeeId
      ? supabase
          .from("work_proof_entries")
          .select("id, date, hours, description, client:clients(name_ar, name_en)")
          .eq("employee_id", employeeId)
          .order("date", { ascending: false })
          .limit(50)
          .then((r) => (must(r, "work proof") ?? []) as unknown as Entry[])
      : Promise.resolve([] as Entry[]),
  ]);

  return (
    <>
      <PageHeader title={t("title")} />
      {!employeeId && <NoEmployeeNotice />}

      <div className="mb-6 max-w-xl">
        <WorkProofForm today={todayInTz(tz)} clients={clients.map((c) => ({ id: c.id, name: localName(c, locale) }))} />
      </div>

      {entries.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title={t("noEntries")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("client")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("hours")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("description")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{e.date}</td>
                  <td className="px-4 py-3 text-slate-600">{localName(e.client, locale)}</td>
                  <td className="px-4 py-3 text-slate-600">{e.hours}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-[300px] truncate">{e.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
