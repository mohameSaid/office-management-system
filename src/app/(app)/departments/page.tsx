import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Building2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, requireUser } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { displayName, one } from "@/lib/utils";
import { toggleDepartmentActive } from "@/features/departments/actions";
import { Alert, Badge, Button, PageHeader, TableWrap, EmptyState } from "@/components/ui";
import { DeptForm } from "./dept-form";

const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500";

export default async function DepartmentsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireUser();
  const [{ ok, error }, t, locale, ctx, supabase] = await Promise.all([searchParams, getTranslations(), getLocale(), getSessionContext(), createClient()]);
  const perms = ctx?.permissions ?? [];
  const managed = ctx?.managedDepartmentIds ?? [];
  const seeAll = perms.includes("employees.view_all") || perms.includes("employees.update");
  // Department managers see the departments they manage; one department -> straight to it
  if (!seeAll) {
    if (managed.length === 0) redirect("/forbidden");
    if (managed.length === 1) redirect(`/departments/${managed[0]}`);
  }
  const canEdit = perms.includes("employees.update");

  type Row = { id: string; name_ar: string; name_en: string | null; is_active: boolean; manager_id: string | null; manager: unknown };
  let query = supabase
    .from("departments")
    .select("id, name_ar, name_en, is_active, manager_id, manager:employees!departments_manager_id_fkey(employee_code, profile:profiles(full_name_ar, full_name_en))")
    .order("name_en");
  if (!seeAll) query = query.in("id", managed);
  const res = await query;
  // Before migration 0003 there is no manager column: fall back to the basic list
  const rows: Row[] =
    res.error && (res.error.code === "PGRST200" || res.error.code === "42703")
      ? ((must(await supabase.from("departments").select("id, name_ar, name_en, is_active").order("name_en"), "departments") ?? []).map((d) => ({
          ...d,
          manager_id: null,
          manager: null,
        })) as Row[])
      : (must(res, "departments") as unknown as Row[]);

  // Headcount per department (RLS-scoped)
  const { data: members } = await supabase.from("employees").select("department_id").neq("status", "terminated").not("department_id", "is", null);
  const headcount = new Map<string, number>();
  for (const m of members ?? []) headcount.set(m.department_id as string, (headcount.get(m.department_id as string) ?? 0) + 1);

  return (
    <>
      <PageHeader title={t("departments.title")} />
      <div className="mb-4 space-y-3">
        {ok && <Alert tone="green">{t("common.saved")}</Alert>}
        {error && <Alert>{t.has(`errors.${error}`) ? t(`errors.${error}`) : t("errors.generic")}</Alert>}
      </div>

      {canEdit && <DeptForm />}

      {rows.length === 0 ? (
        <EmptyState icon={Building2} title={t("departments.noDepartments")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className={th}>{t("departments.nameAr")}</th>
                <th className={th}>{t("departments.nameEn")}</th>
                <th className={th}>{t("departments.manager")}</th>
                <th className={th}>{t("departments.members")}</th>
                <th className={th}>{t("departments.status")}</th>
                {canEdit && <th className={th}>{t("common.actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((d) => {
                const mgr = one(d.manager as { employee_code: string; profile: unknown } | null);
                return (
                  <tr key={d.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">
                      <Link href={`/departments/${d.id}`} className="text-primary-600 hover:underline">{d.name_ar}</Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/departments/${d.id}`} className="hover:text-primary-600">{d.name_en}</Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {mgr ? displayName(one(mgr.profile as { full_name_ar: string; full_name_en: string | null } | null), locale) : <span className="text-slate-400">{t("departments.noManager")}</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{headcount.get(d.id) ?? 0}</td>
                    <td className="px-4 py-3">
                      <Badge tone={d.is_active ? "green" : "red"} dot>{d.is_active ? t("common.active") : t("common.inactive")}</Badge>
                    </td>
                    {canEdit && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Link href={`/departments/${d.id}#edit`} className="text-sm font-medium text-primary-600 hover:underline">{t("departments.edit")}</Link>
                          <form action={toggleDepartmentActive}>
                            <input type="hidden" name="id" value={d.id} />
                            <Button type="submit" variant={d.is_active ? "danger" : "secondary"} size="sm">
                              {d.is_active ? t("users.deactivate") : t("users.activate")}
                            </Button>
                          </form>
                        </div>
                      </td>
                    )}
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
