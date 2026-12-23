import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { Badge, Button, Input, Select, PageHeader, TableWrap, EmptyState } from "@/components/ui";
import { Pagination } from "@/components/pagination";
import { Briefcase } from "lucide-react";

const PAGE_SIZE = 20;

type Row = {
  id: string;
  employee_code: string;
  job_title: string | null;
  hire_date: string | null;
  status: string;
  profile: { full_name_ar: string; full_name_en: string | null } | { full_name_ar: string; full_name_en: string | null }[] | null;
};

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  await requirePermission("employees.view_all", "employees.view_team");
  const sp = await searchParams;
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const page = Math.max(1, Number(sp.page) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  let query = supabase
    .from("employees")
    .select("id, employee_code, job_title, hire_date, status, profile:profiles(full_name_ar, full_name_en)", { count: "exact" })
    .order("employee_code")
    .range(from, from + PAGE_SIZE - 1);

  if (sp.q) {
    query = query.or(`employee_code.ilike.%${sp.q}%,job_title.ilike.%${sp.q}%`);
  }
  if (sp.status) query = query.eq("status", sp.status);

  const { data, count } = await query;
  const rows = (data ?? []) as Row[];
  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE);

  const filterParams: Record<string, string> = {};
  if (sp.q) filterParams.q = sp.q;
  if (sp.status) filterParams.status = sp.status;

  const statusLabel = (s: string) => {
    const labels: Record<string, string> = {
      active: locale === "ar" ? "نشط" : "Active",
      on_leave: locale === "ar" ? "في إجازة" : "On Leave",
      terminated: locale === "ar" ? "منتهي" : "Terminated",
    };
    return labels[s] ?? s;
  };

  return (
    <>
      <PageHeader title={t("employees.title")} description={t("employees.hint")} />

      <form className="mb-5 flex flex-wrap items-center gap-3">
        <Input name="q" placeholder={t("common.search")} defaultValue={sp.q ?? ""} className="w-60" dir="auto" />
        <Select name="status" defaultValue={sp.status ?? ""} className="w-40">
          <option value="">{t("common.all")}</option>
          <option value="active">{statusLabel("active")}</option>
          <option value="on_leave">{statusLabel("on_leave")}</option>
          <option value="terminated">{statusLabel("terminated")}</option>
        </Select>
        <Button type="submit" variant="secondary">{t("common.search")}</Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={t("common.noData")}
          description={sp.q ? (locale === "ar" ? "لم يتم العثور على نتائج" : "No results found") : undefined}
        />
      ) : (
        <>
          <TableWrap>
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80">
                <tr>
                  {[t("employees.code"), t("employees.name"), t("employees.jobTitle"), t("employees.hireDate"), t("employees.status")].map((h) => (
                    <th key={h} className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((e) => {
                  const p = Array.isArray(e.profile) ? e.profile[0] : e.profile;
                  return (
                    <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-4 py-3" dir="ltr">
                        <Link href={`/employees/${e.id}`} className="font-medium text-primary-600 transition-colors hover:text-primary-700">{e.employee_code}</Link>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/employees/${e.id}`} className="transition-colors hover:text-primary-600">{p ? (locale === "ar" ? p.full_name_ar : p.full_name_en || p.full_name_ar) : "-"}</Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{e.job_title ?? "-"}</td>
                      <td className="px-4 py-3 text-slate-600" dir="ltr">{e.hire_date ?? "-"}</td>
                      <td className="px-4 py-3">
                        <Badge tone={e.status === "active" ? "green" : e.status === "terminated" ? "red" : "amber"} dot>
                          {statusLabel(e.status)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>

          <Pagination page={page} totalPages={totalPages} baseHref="/employees" searchParams={filterParams} />
        </>
      )}
    </>
  );
}
