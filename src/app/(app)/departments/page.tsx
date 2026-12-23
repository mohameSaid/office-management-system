import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { toggleDepartmentActive } from "@/features/departments/actions";
import { Alert, Badge, Button, PageHeader, TableWrap } from "@/components/ui";
import { DeptForm } from "./dept-form";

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
      <div className="mb-3 space-y-2">
        {ok && <Alert tone="green">{t("common.saved")}</Alert>}
        {error && <Alert>{t(`errors.${error}`)}</Alert>}
      </div>

      {canEdit && <DeptForm />}

      <TableWrap>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2 text-start font-medium">{t("departments.nameAr")}</th>
              <th className="px-3 py-2 text-start font-medium">{t("departments.nameEn")}</th>
              <th className="px-3 py-2 text-start font-medium">{t("departments.status")}</th>
              {canEdit && <th className="px-3 py-2 text-start font-medium">{t("common.actions")}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id} className="border-t border-slate-100">
                <td className="px-3 py-2">{d.name_ar}</td>
                <td className="px-3 py-2">{d.name_en}</td>
                <td className="px-3 py-2">
                  <Badge tone={d.is_active ? "green" : "red"}>{d.is_active ? t("common.active") : t("common.inactive")}</Badge>
                </td>
                {canEdit && (
                  <td className="px-3 py-2">
                    <form action={toggleDepartmentActive}>
                      <input type="hidden" name="id" value={d.id} />
                      <Button type="submit" variant={d.is_active ? "danger" : "secondary"}>
                        {d.is_active ? t("users.deactivate") : t("users.activate")}
                      </Button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={canEdit ? 4 : 3} className="px-3 py-6 text-center text-slate-500">{t("departments.noDepartments")}</td></tr>
            )}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}
