import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requireUser } from "@/lib/auth/session";
import { Card, PageHeader } from "@/components/ui";

export default async function DashboardPage() {
  const [t, locale, profile, perms] = await Promise.all([getTranslations("dashboard"), getLocale(), requireUser(), getMyPermissions()]);
  const supabase = await createClient();

  const [users, employees] = await Promise.all([
    perms.includes("users.view")
      ? supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_active", true)
      : null,
    perms.includes("employees.view_all") || perms.includes("employees.view_team")
      ? supabase.from("employees").select("id", { count: "exact", head: true })
      : null,
  ]);
  const roleName = profile.role ? (locale === "ar" ? profile.role.name_ar : profile.role.name_en) : "-";

  return (
    <>
      <PageHeader title={`${t("welcome")}, ${locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar}`} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card title={t("yourRole")}><p className="text-2xl font-bold">{roleName}</p></Card>
        {users && <Card title={t("activeUsers")}><p className="text-2xl font-bold">{users.count ?? 0}</p></Card>}
        {employees && <Card title={t("employees")}><p className="text-2xl font-bold">{employees.count ?? 0}</p></Card>}
      </div>
      <p className="mt-6 text-sm text-slate-500">{t("phaseNote")}</p>
    </>
  );
}
