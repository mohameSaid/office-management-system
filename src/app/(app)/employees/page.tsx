import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { Badge, Button, Input, PageHeader, TableWrap } from "@/components/ui";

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

  function pageUrl(p: number) {
    const params = new URLSearchParams();
    if (sp.q) params.set("q", sp.q);
    if (sp.status) params.set("status", sp.status);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return `/employees${qs ? `?${qs}` : ""}`;
  }

  return (
    <>
      <PageHeader title={t("employees.title")} />
      <p className="mb-3 text-sm text-slate-500">{t("employees.hint")}</p>

      {/* Search & filter bar */}
      <form className="mb-4 flex flex-wrap gap-2">
        <Input name="q" placeholder={t("common.search")} defaultValue={sp.q ?? ""} className="w-56" dir="auto" />
        <select name="status" defaultValue={sp.status ?? ""} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm">
          <option value="">{t("common.all")}</option>
          <option value="active">Active</option>
          <option value="on_leave">On Leave</option>
          <option value="terminated">Terminated</option>
        </select>
        <Button type="submit" variant="secondary">{t("common.search")}</Button>
      </form>

      <TableWrap>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {[t("employees.code"), t("employees.name"), t("employees.jobTitle"), t("employees.hireDate"), t("employees.status")].map((h) => (
                <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const p = Array.isArray(e.profile) ? e.profile[0] : e.profile;
              return (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="px-3 py-2" dir="ltr">
                    <Link href={`/employees/${e.id}`} className="text-indigo-600 hover:underline">{e.employee_code}</Link>
                  </td>
                  <td className="px-3 py-2">
                    <Link href={`/employees/${e.id}`} className="hover:underline">{p ? (locale === "ar" ? p.full_name_ar : p.full_name_en || p.full_name_ar) : "-"}</Link>
                  </td>
                  <td className="px-3 py-2">{e.job_title ?? "-"}</td>
                  <td className="px-3 py-2" dir="ltr">{e.hire_date ?? "-"}</td>
                  <td className="px-3 py-2"><Badge tone={e.status === "active" ? "green" : "amber"}>{e.status}</Badge></td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">{t("common.noData")}</td></tr>
            )}
          </tbody>
        </table>
      </TableWrap>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-3 flex items-center gap-2 text-sm">
          {page > 1 && <Link href={pageUrl(page - 1)} className="rounded border px-3 py-1 hover:bg-slate-50">{t("common.previous")}</Link>}
          <span className="text-slate-500">{page} / {totalPages}</span>
          {page < totalPages && <Link href={pageUrl(page + 1)} className="rounded border px-3 py-1 hover:bg-slate-50">{t("common.next")}</Link>}
        </div>
      )}
    </>
  );
}
