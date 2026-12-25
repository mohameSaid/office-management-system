import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { displayName, localName, one } from "@/lib/utils";
import { PageHeader, EmptyState, TableWrap, Button, Input } from "@/components/ui";
import { DepartmentSelect, isUuid } from "@/components/department-select";
import { ClipboardCheck } from "lucide-react";

export default async function WorkProofReviewPage({ searchParams }: { searchParams: Promise<{ dept?: string; from?: string; to?: string }> }) {
  await requirePermission("workproof.view_all", "workproof.view_team");
  const [sp, t, tc, locale, supabase] = await Promise.all([searchParams, getTranslations("workproof"), getTranslations("common"), getLocale(), createClient()]);
  const dept = isUuid(sp.dept) ? sp.dept : null;
  const iso = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = iso(sp.from);
  const to = iso(sp.to);

  let query = supabase
    .from("work_proof_entries")
    .select(`
      id, date, hours, description,
      employee:employees!inner(employee_code, department_id, profile:profiles(full_name_ar, full_name_en)),
      client:clients(name_ar, name_en)
    `)
    .order("date", { ascending: false })
    .limit(200);
  if (dept) query = query.eq("employee.department_id", dept);
  if (from) query = query.gte("date", from);
  if (to) query = query.lte("date", to);
  const entries = must(await query, "workproof.review");

  return (
    <>
      <PageHeader title={t("review")} />

      <form className="mb-5 flex flex-wrap items-center gap-3">
        <Input type="date" name="from" defaultValue={from ?? ""} dir="ltr" className="w-40" aria-label={t("date")} />
        <Input type="date" name="to" defaultValue={to ?? ""} dir="ltr" className="w-40" aria-label={t("date")} />
        <DepartmentSelect value={dept ?? undefined} />
        <Button type="submit" variant="secondary">{tc("search")}</Button>
      </form>

      {!entries || entries.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title={t("noEntries")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{tc("employee")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("client")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("hours")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("description")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => {
                const emp = one(e.employee as unknown as { employee_code: string; profile: { full_name_ar: string; full_name_en: string | null } | null } | null);
                const cl = one(e.client as unknown as { name_ar: string; name_en: string | null } | null);
                const empName = displayName(one(emp?.profile), locale);
                return (
                  <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{e.date}</td>
                    <td className="px-4 py-3 text-slate-600">{empName}</td>
                    <td className="px-4 py-3 text-slate-600">{localName(cl, locale)}</td>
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
