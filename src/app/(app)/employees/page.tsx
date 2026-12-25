import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { displayName, localName, one, sanitizeSearch } from "@/lib/utils";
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
  department: { name_ar: string; name_en: string } | { name_ar: string; name_en: string }[] | null;
};

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; dept?: string; page?: string }>;
}) {
  await requirePermission("employees.view_all", "employees.view_team");
  const sp = await searchParams;
  const [t, locale, supabase] = await Promise.all([getTranslations(), getLocale(), createClient()]);
  const page = Math.max(1, Number(sp.page) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const q = sanitizeSearch(sp.q);
  const dept = /^[0-9a-f-]{36}$/i.test(sp.dept ?? "") ? sp.dept! : "";
  const status = ["active", "on_leave", "terminated"].includes(sp.status ?? "") ? sp.status! : "";

  // Names live on profiles: find matching profile ids first (RLS-scoped), then match them too
  const [departmentsRes, nameMatches] = await Promise.all([
    supabase.from("departments").select("id, name_ar, name_en").eq("is_active", true).order("name_en"),
    q
      ? supabase.from("profiles").select("id").or(`full_name_ar.ilike.%${q}%,full_name_en.ilike.%${q}%,username.ilike.%${q}%`).limit(200)
      : Promise.resolve({ data: [] as { id: string }[] }),
  ]);
  const departments = departmentsRes.data ?? [];

  let query = supabase
    .from("employees")
    .select("id, employee_code, job_title, hire_date, status, profile:profiles(full_name_ar, full_name_en), department:departments!employees_department_id_fkey(name_ar, name_en)", { count: "exact" })
    .order("employee_code")
    .range(from, from + PAGE_SIZE - 1);

  if (q) {
    const ids = (nameMatches.data ?? []).map((p) => p.id);
    const byName = ids.length ? `,profile_id.in.(${ids.join(",")})` : "";
    query = query.or(`employee_code.ilike.%${q}%,job_title.ilike.%${q}%${byName}`);
  }
  if (status) query = query.eq("status", status);
  if (dept) query = query.eq("department_id", dept);

  const res = await query;
  const rows = must(res, "employees.list") as unknown as Row[];
  const totalPages = Math.ceil((res.count ?? 0) / PAGE_SIZE);

  const filterParams: Record<string, string> = {};
  if (sp.q) filterParams.q = sp.q;
  if (status) filterParams.status = status;
  if (dept) filterParams.dept = dept;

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
        <Select name="status" defaultValue={status} className="w-40">
          <option value="">{t("common.all")}</option>
          <option value="active">{statusLabel("active")}</option>
          <option value="on_leave">{statusLabel("on_leave")}</option>
          <option value="terminated">{statusLabel("terminated")}</option>
        </Select>
        {departments.length > 0 && (
          <Select name="dept" defaultValue={dept} className="w-48">
            <option value="">{t("employees.allDepartments")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{localName(d, locale)}</option>
            ))}
          </Select>
        )}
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
                  {[t("employees.code"), t("employees.name"), t("employees.jobTitle"), t("employees.department"), t("employees.hireDate"), t("employees.status")].map((h) => (
                    <th key={h} className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((e) => {
                  const p = one(e.profile);
                  return (
                    <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-4 py-3" dir="ltr">
                        <Link href={`/employees/${e.id}`} className="font-medium text-primary-600 transition-colors hover:text-primary-700">{e.employee_code}</Link>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/employees/${e.id}`} className="transition-colors hover:text-primary-600">{displayName(p, locale)}</Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{e.job_title ?? "-"}</td>
                      <td className="px-4 py-3 text-slate-600">{localName(one(e.department), locale)}</td>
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
