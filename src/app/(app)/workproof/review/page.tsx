import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, EmptyState, TableWrap } from "@/components/ui";
import { ClipboardCheck } from "lucide-react";

export default async function WorkProofReviewPage() {
  await requirePermission("workproof.view_all", "workproof.view_team");
  const [t, locale] = await Promise.all([getTranslations("workproof"), getLocale()]);
  const supabase = await createClient();

  const { data: entries } = await supabase
    .from("work_proof_entries")
    .select(`
      id, date, hours, description,
      employee:employees(employee_code, profiles:profiles(full_name_ar, full_name_en)),
      client:clients(name_ar, name_en)
    `)
    .order("date", { ascending: false })
    .limit(100);

  return (
    <>
      <PageHeader title={t("review")} />

      {!entries || entries.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title={t("noEntries")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الموظف" : "Employee"}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("client")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("hours")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("description")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => {
                const emp = e.employee as unknown as { employee_code: string; profiles: { full_name_ar: string; full_name_en: string | null } } | null;
                const cl = e.client as unknown as { name_ar: string; name_en: string | null } | null;
                const empName = emp?.profiles ? (locale === "ar" ? emp.profiles.full_name_ar : emp.profiles.full_name_en || emp.profiles.full_name_ar) : "-";
                return (
                  <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{e.date}</td>
                    <td className="px-4 py-3 text-slate-600">{empName}</td>
                    <td className="px-4 py-3 text-slate-600">{cl ? (locale === "ar" ? cl.name_ar : cl.name_en || cl.name_ar) : "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{e.hours}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-[300px] truncate">{e.description}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
