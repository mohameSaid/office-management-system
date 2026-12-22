import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { resetPassword, toggleActive } from "@/features/users/actions";
import { Alert, Badge, Button, Input, PageHeader, TableWrap } from "@/components/ui";

type Row = {
  id: string;
  username: string;
  full_name_ar: string;
  full_name_en: string | null;
  is_active: boolean;
  role: { name_ar: string; name_en: string } | { name_ar: string; name_en: string }[] | null;
  employee: { employee_code: string } | { employee_code: string }[] | null;
};
const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requirePermission("users.view");
  const [{ ok, error }, t, locale, perms] = await Promise.all([searchParams, getTranslations(), getLocale(), getMyPermissions()]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, username, full_name_ar, full_name_en, is_active, role:roles(name_ar, name_en), employee:employees(employee_code)")
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader
        title={t("users.title")}
        actions={
          perms.includes("users.create") && (
            <Link href="/users/new" className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700">
              {t("users.new")}
            </Link>
          )
        }
      />
      <div className="mb-3 space-y-2">
        {ok && <Alert tone="green">{t("users.done")}</Alert>}
        {error && <Alert>{t(`errors.${error}`)}</Alert>}
      </div>
      <TableWrap>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-start text-slate-600">
            <tr>
              {[t("users.username"), t("employees.name"), t("users.role"), t("employees.code"), t("users.status"), t("common.actions")].map((h) => (
                <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => {
              const role = one(u.role);
              const emp = one(u.employee);
              return (
                <tr key={u.id} className="border-t border-slate-100 align-top">
                  <td className="px-3 py-2" dir="ltr">{u.username}</td>
                  <td className="px-3 py-2">{locale === "ar" ? u.full_name_ar : u.full_name_en || u.full_name_ar}</td>
                  <td className="px-3 py-2">{role ? (locale === "ar" ? role.name_ar : role.name_en) : "-"}</td>
                  <td className="px-3 py-2">{emp?.employee_code ?? "-"}</td>
                  <td className="px-3 py-2"><Badge tone={u.is_active ? "green" : "red"}>{u.is_active ? t("common.active") : t("common.inactive")}</Badge></td>
                  <td className="space-y-2 px-3 py-2">
                    {perms.includes("users.deactivate") && (
                      <form action={toggleActive}>
                        <input type="hidden" name="id" value={u.id} />
                        <Button type="submit" variant={u.is_active ? "danger" : "secondary"}>
                          {u.is_active ? t("users.deactivate") : t("users.activate")}
                        </Button>
                      </form>
                    )}
                    {perms.includes("users.reset_password") && (
                      <details>
                        <summary className="cursor-pointer text-xs text-indigo-600">{t("users.resetPassword")}</summary>
                        <form action={resetPassword} className="mt-2 flex gap-2">
                          <input type="hidden" name="id" value={u.id} />
                          <Input name="password" placeholder={t("users.tempPassword")} required dir="ltr" />
                          <Button type="submit" variant="secondary">{t("common.save")}</Button>
                        </form>
                      </details>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">{t("common.noData")}</td></tr>
            )}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}
