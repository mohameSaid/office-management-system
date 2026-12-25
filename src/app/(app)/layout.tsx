import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { LayoutDashboard, Users, Briefcase, Building2, Shield, Settings, ScrollText, LogOut, Languages, Clock, CalendarDays, AlertCircle, CheckCircle2, Users2, ClipboardCheck, Receipt, Banknote, BarChart3, Wallet } from "lucide-react";
import { getSessionContext, requireUser } from "@/lib/auth/session";
import { firstAllowedHref } from "@/lib/nav/modules";
import { logout, setLocale } from "@/features/auth/actions";
import { Button, Avatar, Divider } from "@/components/ui";
import { PermissionsProvider } from "@/lib/permissions/context";
import { NavLink } from "@/components/nav-link";
import { MobileNav } from "@/components/mobile-nav";
import { NotificationBell } from "@/components/notification-bell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // One round trip for profile + permissions + unread count (memoized for the page too)
  const [t, locale, profile, ctx] = await Promise.all([getTranslations(), getLocale(), requireUser(), getSessionContext()]);
  const perms = ctx?.permissions ?? [];
  const has = (...keys: string[]) => keys.some((k) => perms.includes(k));
  const moduleHref = (module: string, fallback: string) => firstAllowedHref(module, perms) ?? fallback;
  const managed = ctx?.managedDepartmentIds ?? [];

  const mainNav: { href: string; label: string; icon: React.ReactNode; show: boolean }[] = [
    { href: "/dashboard", label: t("nav.dashboard"), icon: <LayoutDashboard />, show: true },
    { href: "/users", label: t("nav.users"), icon: <Users />, show: has("users.view") },
    { href: "/employees", label: t("nav.employees"), icon: <Briefcase />, show: has("employees.view_all", "employees.view_team") },
    { href: managed.length === 1 ? `/departments/${managed[0]}` : "/departments", label: t("nav.myDepartment"), icon: <Building2 />, show: managed.length > 0 },
    { href: "/departments", label: t("nav.departments"), icon: <Building2 />, show: has("employees.view_all", "employees.update") },
    { href: moduleHref("attendance", "/attendance"), label: t("nav.attendance"), icon: <Clock />, show: has("attendance.checkin", "attendance.view_own", "attendance.view_team", "attendance.view_all") },
    { href: moduleHref("leaves", "/leaves"), label: t("nav.leaves"), icon: <CalendarDays />, show: has("leaves.request", "leaves.view_all", "leaves.view_team", "leaves.manage_types", "leaves.manage_balances") },
    { href: moduleHref("permissionRequests", "/permission-requests"), label: t("nav.permissionRequests"), icon: <AlertCircle />, show: has("permissions_requests.request", "permissions_requests.view_all", "permissions_requests.view_team") },
    { href: moduleHref("approvals", "/approvals"), label: t("nav.approvals"), icon: <CheckCircle2 />, show: has("approvals.act", "approvals.configure") },
    { href: "/clients", label: t("nav.clients"), icon: <Users2 />, show: has("clients.view", "clients.manage") },
    { href: moduleHref("workproof", "/workproof"), label: t("nav.workproof"), icon: <ClipboardCheck />, show: has("workproof.submit", "workproof.view_team", "workproof.view_all") },
    { href: moduleHref("expenses", "/expenses"), label: t("nav.expenses"), icon: <Receipt />, show: has("expenses.submit", "expenses.view_all", "expenses.view_team", "expenses.configure") },
    { href: "/payroll", label: t("nav.payroll"), icon: <Banknote />, show: has("payroll.view", "payroll.run") },
    { href: "/payslips", label: t("nav.payslips"), icon: <Wallet />, show: !!ctx?.employeeId },
    { href: "/reports", label: t("nav.reports"), icon: <BarChart3 />, show: has("reports.view") },
  ];

  const utilityNav: { href: string; label: string; icon: React.ReactNode; show: boolean }[] = [
    { href: "/roles", label: t("nav.roles"), icon: <Shield />, show: has("roles.manage") },
    { href: "/settings", label: t("nav.settings"), icon: <Settings />, show: has("settings.view") },
    { href: "/audit", label: t("nav.audit"), icon: <ScrollText />, show: has("audit.view") },
  ];

  const name = locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar;

  const sidebarContent = (
    <>
      <nav className="flex flex-col gap-1 px-3">
        {mainNav.filter((n) => n.show).map((n) => (
          <NavLink key={n.href} href={n.href} icon={n.icon}>
            {n.label}
          </NavLink>
        ))}
      </nav>

      {utilityNav.some((n) => n.show) && (
        <>
          <div className="px-3 py-2">
            <Divider />
          </div>
          <nav className="flex flex-col gap-1 px-3">
            {utilityNav.filter((n) => n.show).map((n) => (
              <NavLink key={n.href} href={n.href} icon={n.icon}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        </>
      )}
    </>
  );

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-e border-slate-200 bg-white md:flex md:flex-col">
        <div className="p-4">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">{t("common.appName")}</h2>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {sidebarContent}
        </div>

        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center gap-2">
            <Link href="/profile" className="flex flex-1 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50">
              <Avatar name={name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{name}</p>
              </div>
            </Link>
            <NotificationBell count={ctx?.unreadNotifications ?? 0} title={t("nav.notifications")} />
          </div>
          <div className="mt-2 flex gap-2">
            <form action={setLocale} className="flex-1">
              <input type="hidden" name="locale" value={locale === "ar" ? "en" : "ar"} />
              <Button type="submit" variant="ghost" size="sm" className="w-full justify-start">
                <Languages className="h-4 w-4" />
                {t("common.language")}
              </Button>
            </form>
            <form action={logout}>
              <Button type="submit" variant="ghost" size="sm">
                <LogOut className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur-sm md:hidden">
        <MobileNav>
          <div className="py-2">{sidebarContent}</div>
          <div className="border-t border-slate-200 p-3">
            <Link href="/profile" className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50">
              <Avatar name={name} size="sm" />
              <p className="truncate text-sm font-medium text-slate-900">{name}</p>
            </Link>
            <div className="mt-2 flex gap-2">
              <form action={setLocale} className="flex-1">
                <input type="hidden" name="locale" value={locale === "ar" ? "en" : "ar"} />
                <Button type="submit" variant="ghost" size="sm" className="w-full justify-start">
                  <Languages className="h-4 w-4" />
                  {t("common.language")}
                </Button>
              </form>
              <form action={logout}>
                <Button type="submit" variant="ghost" size="sm">
                  <LogOut className="h-4 w-4" />
                  {t("common.logout")}
                </Button>
              </form>
            </div>
          </div>
        </MobileNav>
        <span className="text-sm font-bold text-slate-900">{t("common.appName")}</span>
      </header>

      <main className="min-w-0 flex-1 p-6 lg:p-8">
        <div className="mx-auto max-w-7xl animate-fade-in">
          <PermissionsProvider permissions={perms}>{children}</PermissionsProvider>
        </div>
      </main>
    </div>
  );
}
