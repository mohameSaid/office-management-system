import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { LayoutDashboard, Users, Briefcase, Building2, Shield, Settings, ScrollText, type LucideIcon } from "lucide-react";
import { getMyPermissions, requireUser } from "@/lib/auth/session";
import { logout, setLocale } from "@/features/auth/actions";
import { Button } from "@/components/ui";
import { PermissionsProvider } from "@/lib/permissions/context";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [t, locale, profile, perms] = await Promise.all([
    getTranslations(),
    getLocale(),
    requireUser(),
    getMyPermissions(),
  ]);
  const has = (...keys: string[]) => keys.some((k) => perms.includes(k));
  const nav: { href: string; label: string; icon: LucideIcon; show: boolean }[] = [
    { href: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard, show: true },
    { href: "/users", label: t("nav.users"), icon: Users, show: has("users.view") },
    { href: "/employees", label: t("nav.employees"), icon: Briefcase, show: has("employees.view_all", "employees.view_team") },
    { href: "/departments", label: t("nav.departments"), icon: Building2, show: has("employees.view_all", "employees.update") },
    { href: "/roles", label: t("nav.roles"), icon: Shield, show: has("roles.manage") },
    { href: "/settings", label: t("nav.settings"), icon: Settings, show: has("settings.view") },
    { href: "/audit", label: t("nav.audit"), icon: ScrollText, show: has("audit.view") },
  ].filter((n) => n.show);
  const name = locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar;

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-slate-200 bg-white md:w-60 md:shrink-0 md:border-e">
        <div className="flex items-center justify-between gap-2 p-3 md:block">
          <div className="font-bold">{t("common.appName")}</div>
          <Link href="/profile" className="text-xs text-slate-500 hover:underline md:mt-1">{name}</Link>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:px-3">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-slate-100">
              <n.icon className="h-4 w-4 shrink-0" />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2 p-3">
          <form action={setLocale}>
            <input type="hidden" name="locale" value={locale === "ar" ? "en" : "ar"} />
            <Button type="submit" variant="secondary">{t("common.language")}</Button>
          </form>
          <form action={logout}>
            <Button type="submit" variant="secondary">{t("common.logout")}</Button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6">
        <PermissionsProvider permissions={perms}>{children}</PermissionsProvider>
      </main>
    </div>
  );
}
