import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { toggleDepartmentActive } from "@/features/departments/actions";
import { Alert, Badge, Button, PageHeader, TableWrap, EmptyState } from "@/components/ui";
import { DeptForm } from "./dept-form";
import { Building2 } from "lucide-react";

export default async function DepartmentsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requirePermission("employees.view_all", "employees.update");
  const [{ ok, error }, t, locale, perms] = await Promise.all([searchParams, getTranslations(), getLocale(), getMyPermissions()]);
  const supabase = await createClient();
  const { data } = await supabase.from("departments").select("id, name_ar, name_en, is_active").order("name_en");
  const rows = data ?? [];
  const canEdit = perms.includes("employees.update");

  return (
    <>
      <PageHeader title={t("departments.title")} />
      <div className="mb-4 space-y-3">
        {ok && <Alert tone="green">{t("common.saved")}</Alert>}
        {error && <Alert>{t(`errors.${error}`)}</Alert>}
      </div>

      {canEdit && <DeptForm />}

      {rows.length === 0 ? (
        <EmptyState icon={Building2} title={t("departments.noDepartments")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("departments.nameAr")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("departments.nameEn")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("departments.status")}</th>
                {canEdit && <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("common.actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((d) => (
                <tr key={d.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{d.name_ar}</td>
                  <td className="px-4 py-3">{d.name_en}</td>
                  <td className="px-4 py-3">
                    <Badge tone={d.is_active ? "green" : "red"} dot>{d.is_active ? t("common.active") : t("common.inactive")}</Badge>
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3">
                      <form action={toggleDepartmentActive}>
                        <input type="hidden" name="id" value={d.id} />
                        <Button type="submit" variant={d.is_active ? "danger" : "secondary"} size="sm">
                          {d.is_active ? t("users.deactivate") : t("users.activate")}
                        </Button>
                      </form>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
