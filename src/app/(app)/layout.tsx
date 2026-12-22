import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { getMyPermissions, requireUser } from "@/lib/auth/session";
import { logout, setLocale } from "@/features/auth/actions";
import { Button } from "@/components/ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [t, locale, profile, perms] = await Promise.all([
    getTranslations(),
    getLocale(),
    requireUser(),
    getMyPermissions(),
  ]);
  const has = (...keys: string[]) => keys.some((k) => perms.includes(k));
  const nav = [
    { href: "/dashboard", label: t("nav.dashboard"), show: true },
    { href: "/users", label: t("nav.users"), show: has("users.view") },
    { href: "/employees", label: t("nav.employees"), show: has("employees.view_all", "employees.view_team") },
    { href: "/roles", label: t("nav.roles"), show: has("roles.manage") },
    { href: "/settings", label: t("nav.settings"), show: has("settings.view") },
    { href: "/audit", label: t("nav.audit"), show: has("audit.view") },
  ].filter((n) => n.show);
  const name = locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar;

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-slate-200 bg-white md:w-60 md:shrink-0 md:border-e">
        <div className="flex items-center justify-between gap-2 p-3 md:block">
          <div className="font-bold">{t("common.appName")}</div>
          <div className="text-xs text-slate-500 md:mt-1">{name}</div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:px-3">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-slate-100">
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
      <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
