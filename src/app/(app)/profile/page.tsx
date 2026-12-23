import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { Alert, Card, PageHeader } from "@/components/ui";
import { ProfileForm } from "./profile-form";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const [{ ok }, profile, t, locale] = await Promise.all([
    searchParams,
    requireUser(),
    getTranslations(),
    getLocale(),
  ]);

  const name = locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar;

  return (
    <>
      <PageHeader title={t("profile.title")} />
      {ok && <Alert tone="green" className="mb-3">{t("common.saved")}</Alert>}

      <Card className="mb-4 max-w-md space-y-3">
        <div className="text-sm">
          <div className="flex gap-4 border-b border-slate-100 py-2">
            <span className="w-32 shrink-0 font-medium text-slate-600">{t("employees.name")}</span>
            <span>{name}</span>
          </div>
          <div className="flex gap-4 border-b border-slate-100 py-2">
            <span className="w-32 shrink-0 font-medium text-slate-600">{t("users.username")}</span>
            <span dir="ltr">{profile.username}</span>
          </div>
          <div className="flex gap-4 border-b border-slate-100 py-2">
            <span className="w-32 shrink-0 font-medium text-slate-600">{t("users.role")}</span>
            <span>{profile.role ? (locale === "ar" ? profile.role.name_ar : profile.role.name_en) : "-"}</span>
          </div>
        </div>
      </Card>

      <ProfileForm currentLocale={profile.preferred_locale} />

      <div className="mt-4">
        <Link href="/change-password" className="text-sm text-indigo-600 hover:underline">
          {t("profile.changePassword")} →
        </Link>
      </div>
    </>
  );
}
