import { getLocale, getTranslations } from "next-intl/server";
import { setLocale } from "@/features/auth/actions";
import { Button } from "@/components/ui";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("common");
  const locale = await getLocale();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-4">
      <h1 className="text-2xl font-bold">{t("appName")}</h1>
      <div className="w-full max-w-sm">{children}</div>
      <form action={setLocale}>
        <input type="hidden" name="locale" value={locale === "ar" ? "en" : "ar"} />
        <Button type="submit" variant="secondary">{t("language")}</Button>
      </form>
    </main>
  );
}
