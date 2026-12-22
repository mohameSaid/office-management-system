import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { Badge, PageHeader, TableWrap } from "@/components/ui";

type Row = {
  id: string;
  employee_code: string;
  job_title: string | null;
  hire_date: string | null;
  status: string;
  profile: { full_name_ar: string; full_name_en: string | null } | { full_name_ar: string; full_name_en: string | null }[] | null;
};

export default async function EmployeesPage() {
  await requirePermission("employees.view_all", "employees.view_team");
  const [t, locale] = await Promise.all([getTranslations("employees"), getLocale()]);
  const supabase = await createClient(); // RLS limits rows to all / team / self
  const { data } = await supabase
    .from("employees")
    .select("id, employee_code, job_title, hire_date, status, profile:profiles(full_name_ar, full_name_en)")
    .order("employee_code");
  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader title={t("title")} />
      <p className="mb-3 text-sm text-slate-500">{t("hint")}</p>
      <TableWrap>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {[t("code"), t("name"), t("jobTitle"), t("hireDate"), t("status")].map((h) => (
                <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const p = Array.isArray(e.profile) ? e.profile[0] : e.profile;
              return (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="px-3 py-2" dir="ltr">{e.employee_code}</td>
                  <td className="px-3 py-2">{p ? (locale === "ar" ? p.full_name_ar : p.full_name_en || p.full_name_ar) : "-"}</td>
                  <td className="px-3 py-2">{e.job_title ?? "-"}</td>
                  <td className="px-3 py-2" dir="ltr">{e.hire_date ?? "-"}</td>
                  <td className="px-3 py-2"><Badge tone={e.status === "active" ? "green" : "amber"}>{e.status}</Badge></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}
