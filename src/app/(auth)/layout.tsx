import { getLocale, getTranslations } from "next-intl/server";
import { setLocale } from "@/features/auth/actions";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("common");
  const locale = await getLocale();
  return (
    <main className="flex min-h-screen">
      {/* Branding panel */}
      <div className="hidden w-[55%] bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 lg:flex lg:flex-col lg:items-center lg:justify-center">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-white">{t("appName")}</h1>
          <p className="mt-3 text-lg text-primary-200">
            {locale === "ar" ? "نظام إدارة المكاتب" : "Office Management System"}
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
        {/* Mobile logo */}
        <div className="mb-8 text-center lg:hidden">
          <h1 className="text-2xl font-bold text-slate-900">{t("appName")}</h1>
        </div>

        <div className="w-full max-w-sm">{children}</div>

        <form action={setLocale} className="mt-8">
          <input type="hidden" name="locale" value={locale === "ar" ? "en" : "ar"} />
          <button
            type="submit"
            className="text-sm text-slate-500 transition-colors hover:text-primary-600"
          >
            {t("language")}
          </button>
        </form>
      </div>
    </main>
  );
}
