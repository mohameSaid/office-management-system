import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/session";
import { Alert, Avatar, Card, PageHeader } from "@/components/ui";
import { ProfileForm } from "./profile-form";
import { KeyRound } from "lucide-react";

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
      {ok && <Alert tone="green" className="mb-4">{t("common.saved")}</Alert>}

      <Card className="mb-4 max-w-md">
        <div className="mb-4 flex items-center gap-4">
          <Avatar name={name} size="lg" />
          <div>
            <p className="text-lg font-semibold text-slate-900">{name}</p>
            <p className="text-sm text-slate-500" dir="ltr">{profile.username}</p>
          </div>
        </div>
        <div className="divide-y divide-slate-100 text-sm">
          <div className="flex gap-4 py-3">
            <span className="w-32 shrink-0 font-medium text-slate-500">{t("users.role")}</span>
            <span className="text-slate-900">{profile.role ? (locale === "ar" ? profile.role.name_ar : profile.role.name_en) : "-"}</span>
          </div>
        </div>
      </Card>

      <ProfileForm currentLocale={profile.preferred_locale} />

      <div className="mt-4">
        <Link
          href="/change-password"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary-600 transition-colors hover:text-primary-700"
        >
          <KeyRound className="h-4 w-4" />
          {t("profile.changePassword")}
        </Link>
      </div>
    </>
  );
}
