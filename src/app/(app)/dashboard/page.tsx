import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requireUser } from "@/lib/auth/session";
import { Card, PageHeader } from "@/components/ui";

export default async function DashboardPage() {
  const [t, tc, locale, profile, perms] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("common"),
    getLocale(),
    requireUser(),
    getMyPermissions(),
  ]);
  const supabase = await createClient();

  const [users, employees, departments, recentAudit] = await Promise.all([
    perms.includes("users.view")
      ? supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_active", true)
      : null,
    perms.includes("employees.view_all") || perms.includes("employees.view_team")
      ? supabase.from("employees").select("id", { count: "exact", head: true })
      : null,
    supabase.from("departments").select("id", { count: "exact", head: true }).eq("is_active", true),
    perms.includes("audit.view")
      ? supabase.from("audit_logs").select("id, action, actor_username, entity_type, created_at").order("created_at", { ascending: false }).limit(5)
      : null,
  ]);
  const roleName = profile.role ? (locale === "ar" ? profile.role.name_ar : profile.role.name_en) : "-";

  const quickLinks = [
    perms.includes("users.create") && { href: "/users/new", label: t("quickNewUser") },
    perms.includes("employees.view_all") && { href: "/employees", label: t("quickEmployees") },
    perms.includes("settings.view") && { href: "/settings", label: t("quickSettings") },
    perms.includes("audit.view") && { href: "/audit", label: t("quickAudit") },
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <>
      <PageHeader title={`${t("welcome")}, ${locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar}`} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card title={t("yourRole")}><p className="text-2xl font-bold">{roleName}</p></Card>
        {users && <Card title={t("activeUsers")}><p className="text-2xl font-bold">{users.count ?? 0}</p></Card>}
        {employees && <Card title={t("employees")}><p className="text-2xl font-bold">{employees.count ?? 0}</p></Card>}
        {departments && <Card title={t("departments")}><p className="text-2xl font-bold">{departments.count ?? 0}</p></Card>}
      </div>

      {quickLinks.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-3 text-sm font-semibold text-slate-600">{t("quickActions")}</h2>
          <div className="flex flex-wrap gap-2">
            {quickLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm hover:bg-slate-50 transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      )}

      {recentAudit?.data && recentAudit.data.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-3 text-sm font-semibold text-slate-600">{t("recentActivity")}</h2>
          <div className="rounded-lg border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <tbody>
                {recentAudit.data.map((entry) => (
                  <tr key={entry.id} className="border-b last:border-0">
                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{new Date(entry.created_at).toLocaleString(locale)}</td>
                    <td className="px-3 py-2 font-medium">{entry.actor_username}</td>
                    <td className="px-3 py-2">{entry.action}</td>
                    <td className="px-3 py-2 text-slate-500">{entry.entity_type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="mt-6 text-sm text-slate-500">{t("phaseNote")}</p>
    </>
  );
}
