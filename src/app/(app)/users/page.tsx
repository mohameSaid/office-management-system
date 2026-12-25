import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { one, sanitizeSearch } from "@/lib/utils";
import { resetPassword, toggleActive } from "@/features/users/actions";
import { Alert, Badge, Button, Input, Select, PageHeader, TableWrap, EmptyState } from "@/components/ui";
import { ConfirmForm } from "@/components/confirm-dialog";
import { Pagination } from "@/components/pagination";
import { Users, Pencil } from "lucide-react";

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

  const q = sanitizeSearch(sp.q);
  if (q) {
    query = query.or(`username.ilike.%${q}%,full_name_ar.ilike.%${q}%,full_name_en.ilike.%${q}%`);
  }
  if (sp.status === "active") query = query.eq("is_active", true);
  else if (sp.status === "inactive") query = query.eq("is_active", false);

  const res = await query;
  const rows = must(res, "users.list") as unknown as Row[];
  const totalPages = Math.ceil((res.count ?? 0) / PAGE_SIZE);

  const filterParams: Record<string, string> = {};
  if (sp.q) filterParams.q = sp.q;
  if (sp.status) filterParams.status = sp.status;

  return (
    <>
      <PageHeader
        title={t("users.title")}
        actions={
          perms.includes("users.create") && (
            <Link href="/users/new">
              <Button>
                <Users className="h-4 w-4" />
                {t("users.new")}
              </Button>
            </Link>
          )
        }
      />

      <div className="mb-4 space-y-3">
        {sp.ok && <Alert tone="green">{t("users.done")}</Alert>}
        {sp.error && <Alert>{t.has(`errors.${sp.error}`) ? t(`errors.${sp.error}`) : t("errors.generic")}</Alert>}
      </div>

      <form className="mb-5 flex flex-wrap items-center gap-3">
        <Input name="q" placeholder={t("common.search")} defaultValue={sp.q ?? ""} className="w-60" dir="auto" />
        <Select name="status" defaultValue={sp.status ?? ""} className="w-40">
          <option value="">{t("common.all")}</option>
          <option value="active">{t("common.active")}</option>
          <option value="inactive">{t("common.inactive")}</option>
        </Select>
        <Button type="submit" variant="secondary">{t("common.search")}</Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("common.noData")}
          description={sp.q ? (locale === "ar" ? "لم يتم العثور على نتائج" : "No results found") : undefined}
        />
      ) : (
        <>
          <TableWrap>
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80 text-start">
                <tr>
                  {[t("users.username"), t("employees.name"), t("users.role"), t("employees.code"), t("users.status"), t("common.actions")].map((h) => (
                    <th key={h} className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((u) => {
                  const role = one(u.role);
                  const emp = one(u.employee);
                  return (
                    <tr key={u.id} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-medium" dir="ltr">{u.username}</td>
                      <td className="px-4 py-3">{locale === "ar" ? u.full_name_ar : u.full_name_en || u.full_name_ar}</td>
                      <td className="px-4 py-3 text-slate-600">{role ? (locale === "ar" ? role.name_ar : role.name_en) : "-"}</td>
                      <td className="px-4 py-3 text-slate-600">{emp?.employee_code ?? "-"}</td>
                      <td className="px-4 py-3">
                        <Badge tone={u.is_active ? "green" : "red"} dot>
                          {u.is_active ? t("common.active") : t("common.inactive")}
                        </Badge>
                      </td>
                      <td className="space-y-2 px-4 py-3">
                        {perms.includes("users.update") && (
                          <Link href={`/users/${u.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 transition-colors hover:text-primary-700">
                            <Pencil className="h-3 w-3" />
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
                            <summary className="cursor-pointer text-xs font-medium text-primary-600">{t("users.resetPassword")}</summary>
                            <form action={resetPassword} className="mt-2 flex gap-2">
                              <input type="hidden" name="id" value={u.id} />
                              <Input name="password" type="password" placeholder={t("users.tempPassword")} required dir="ltr" />
                              <Button type="submit" variant="secondary" size="sm">{t("common.save")}</Button>
                            </form>
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>

          <Pagination page={page} totalPages={totalPages} baseHref="/users" searchParams={filterParams} />
        </>
      )}
    </>
  );
}
