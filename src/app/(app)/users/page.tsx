import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { resetPassword, toggleActive } from "@/features/users/actions";
import { Alert, Badge, Button, Input, PageHeader, TableWrap } from "@/components/ui";
import { ConfirmForm } from "@/components/confirm-dialog";

const PAGE_SIZE = 20;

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

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; q?: string; status?: string; page?: string }>;
}) {
  await requirePermission("users.view");
  const sp = await searchParams;
  const [t, locale, perms] = await Promise.all([getTranslations(), getLocale(), getMyPermissions()]);
  const page = Math.max(1, Number(sp.page) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  let query = supabase
    .from("profiles")
    .select("id, username, full_name_ar, full_name_en, is_active, role:roles(name_ar, name_en), employee:employees(employee_code)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  if (sp.q) {
    query = query.or(`username.ilike.%${sp.q}%,full_name_ar.ilike.%${sp.q}%,full_name_en.ilike.%${sp.q}%`);
  }
  if (sp.status === "active") query = query.eq("is_active", true);
  else if (sp.status === "inactive") query = query.eq("is_active", false);

  const { data, count } = await query;
  const rows = (data ?? []) as Row[];
  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE);

  function pageUrl(p: number) {
    const params = new URLSearchParams();
    if (sp.q) params.set("q", sp.q);
    if (sp.status) params.set("status", sp.status);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return `/users${qs ? `?${qs}` : ""}`;
  }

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
        {sp.ok && <Alert tone="green">{t("users.done")}</Alert>}
        {sp.error && <Alert>{t(`errors.${sp.error}`)}</Alert>}
      </div>

      {/* Search & filter bar */}
      <form className="mb-4 flex flex-wrap gap-2">
        <Input name="q" placeholder={t("common.search")} defaultValue={sp.q ?? ""} className="w-56" dir="auto" />
        <select name="status" defaultValue={sp.status ?? ""} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm">
          <option value="">{t("common.all")}</option>
          <option value="active">{t("common.active")}</option>
          <option value="inactive">{t("common.inactive")}</option>
        </select>
        <Button type="submit" variant="secondary">{t("common.search")}</Button>
      </form>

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
                    {perms.includes("users.update") && (
                      <Link href={`/users/${u.id}`} className="text-xs text-indigo-600 hover:underline">
                        {t("users.edit")}
                      </Link>
                    )}
                    {perms.includes("users.deactivate") && (
                      <ConfirmForm
                        action={toggleActive}
                        hiddenInputs={{ id: u.id }}
                        message={t("common.confirmMessage")}
                        confirmLabel={t("common.confirm")}
                        cancelLabel={t("common.cancel")}
                        variant={u.is_active ? "danger" : "secondary"}
                      >
                        {u.is_active ? t("users.deactivate") : t("users.activate")}
                      </ConfirmForm>
                    )}
                    {perms.includes("users.reset_password") && (
                      <details>
                        <summary className="cursor-pointer text-xs text-indigo-600">{t("users.resetPassword")}</summary>
                        <form action={resetPassword} className="mt-2 flex gap-2">
                          <input type="hidden" name="id" value={u.id} />
                          <Input name="password" type="password" placeholder={t("users.tempPassword")} required dir="ltr" />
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
