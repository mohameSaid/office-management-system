import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requireUser } from "@/lib/auth/session";
import { PageHeader, StatCard, Card, Badge } from "@/components/ui";
import { Users, Briefcase, Building2, Shield, UserPlus, Settings, ScrollText } from "lucide-react";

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
  const name = locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar;

  const quickLinks = [
    perms.includes("users.create") && { href: "/users/new", label: t("quickNewUser"), icon: UserPlus },
    perms.includes("employees.view_all") && { href: "/employees", label: t("quickEmployees"), icon: Briefcase },
    perms.includes("settings.view") && { href: "/settings", label: t("quickSettings"), icon: Settings },
    perms.includes("audit.view") && { href: "/audit", label: t("quickAudit"), icon: ScrollText },
  ].filter(Boolean) as { href: string; label: string; icon: React.ComponentType<{ className?: string }> }[];

  return (
    <>
      <PageHeader
        title={`${t("welcome")}, ${name}`}
        description={roleName}
      />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("yourRole")} value={roleName} icon={Shield} tone="primary" />
        {users && <StatCard label={t("activeUsers")} value={users.count ?? 0} icon={Users} tone="blue" />}
        {employees && <StatCard label={t("employees")} value={employees.count ?? 0} icon={Briefcase} tone="green" />}
        {departments && <StatCard label={t("departments")} value={departments.count ?? 0} icon={Building2} tone="amber" />}
      </div>

      {quickLinks.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-slate-500">{t("quickActions")}</h2>
          <div className="flex flex-wrap gap-2">
            {quickLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="inline-flex items-center gap-2 rounded-full bg-primary-50 px-4 py-2 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-100"
              >
                <link.icon className="h-4 w-4" />
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      )}

      {recentAudit?.data && recentAudit.data.length > 0 && (
        <Card
          title={t("recentActivity")}
          className="mt-8"
          actions={
            <Link href="/audit" className="text-sm font-medium text-primary-600 transition-colors hover:text-primary-700">
              {locale === "ar" ? "عرض الكل" : "View all"} →
            </Link>
          }
        >
          <div className="-mx-5 -mb-5 overflow-hidden rounded-b-xl">
            <table className="w-full text-sm">
              <tbody>
                {recentAudit.data.map((entry) => (
                  <tr key={entry.id} className="border-t border-slate-100 transition-colors hover:bg-slate-50/50">
                    <td className="whitespace-nowrap px-5 py-3 text-slate-400" dir="ltr">{new Date(entry.created_at).toLocaleString(locale)}</td>
                    <td className="px-5 py-3 font-medium text-slate-900">{entry.actor_username}</td>
                    <td className="px-5 py-3">
                      <Badge tone={entry.action === "create" ? "green" : entry.action === "delete" ? "red" : "blue"}>
                        {entry.action}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-500">{entry.entity_type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <p className="mt-8 text-sm text-slate-400">{t("phaseNote")}</p>
    </>
  );
}
