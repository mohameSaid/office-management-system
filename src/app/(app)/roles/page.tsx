import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { saveRolePermissions } from "@/features/roles/actions";
import { Alert, Button, PageHeader, TableWrap } from "@/components/ui";

export default async function RolesPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requirePermission("roles.manage");
  const [{ saved, error }, t, locale] = await Promise.all([searchParams, getTranslations(), getLocale()]);
  const supabase = await createClient();
  const [{ data: roles }, { data: perms }, { data: links }] = await Promise.all([
    supabase.from("roles").select("id, key, name_ar, name_en").order("created_at"),
    supabase.from("permissions").select("id, key, module, description_ar, description_en").order("module").order("key"),
    supabase.from("role_permissions").select("role_id, permission_id"),
  ]);
  const granted = new Set((links ?? []).map((l) => `${l.role_id}:${l.permission_id}`));
  let lastModule = "";

  return (
    <>
      <PageHeader title={t("roles.title")} />
      <p className="mb-3 text-sm text-slate-500">{t("roles.hint")}</p>
      <div className="mb-3 space-y-2">
        {saved && <Alert tone="green">{t("common.saved")}</Alert>}
        {error && <Alert>{t("errors.generic")}</Alert>}
      </div>
      <form action={saveRolePermissions} className="space-y-3">
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{t("roles.permission")}</th>
                {(roles ?? []).map((r) => (
                  <th key={r.id} className="px-3 py-2 text-center font-medium">{locale === "ar" ? r.name_ar : r.name_en}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(perms ?? []).map((p) => {
                const header = p.module !== lastModule;
                lastModule = p.module;
                return [
                  header && (
                    <tr key={`m-${p.module}`} className="bg-slate-100">
                      <td colSpan={(roles?.length ?? 0) + 1} className="px-3 py-1 text-xs font-semibold uppercase text-slate-600">{p.module}</td>
                    </tr>
                  ),
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      <div>{locale === "ar" ? p.description_ar : p.description_en}</div>
                      <div className="text-xs text-slate-400" dir="ltr">{p.key}</div>
                    </td>
                    {(roles ?? []).map((r) => (
                      <td key={r.id} className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          name={`role_${r.id}`}
                          value={p.id}
                          defaultChecked={granted.has(`${r.id}:${p.id}`)}
                          disabled={r.key === "admin"}
                          className="h-4 w-4"
                        />
                      </td>
                    ))}
                  </tr>,
                ];
              })}
            </tbody>
          </table>
        </TableWrap>
        <Button type="submit">{t("roles.save")}</Button>
      </form>
    </>
  );
}
