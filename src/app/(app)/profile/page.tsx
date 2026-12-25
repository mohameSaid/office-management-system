import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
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

  const supabase = await createClient();
  const { data: employee } = await supabase
    .from("employees")
    .select("employee_code, job_title, hire_date, status, department:departments!employees_department_id_fkey(name_ar, name_en)")
    .eq("profile_id", profile.id)
    .maybeSingle();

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
          {employee && (
            <>
              <div className="flex gap-4 py-3">
                <span className="w-32 shrink-0 font-medium text-slate-500">{t("employees.code")}</span>
                <span className="text-slate-900">{employee.employee_code}</span>
              </div>
              {employee.job_title && (
                <div className="flex gap-4 py-3">
                  <span className="w-32 shrink-0 font-medium text-slate-500">{t("employees.jobTitle")}</span>
                  <span className="text-slate-900">{employee.job_title}</span>
                </div>
              )}
              {employee.department && (
                <div className="flex gap-4 py-3">
                  <span className="w-32 shrink-0 font-medium text-slate-500">{t("employees.department")}</span>
                  <span className="text-slate-900">
                    {locale === "ar"
                      ? (employee.department as unknown as { name_ar: string; name_en: string | null }).name_ar
                      : (employee.department as unknown as { name_ar: string; name_en: string | null }).name_en || (employee.department as unknown as { name_ar: string }).name_ar}
                  </span>
                </div>
              )}
              {employee.hire_date && (
                <div className="flex gap-4 py-3">
                  <span className="w-32 shrink-0 font-medium text-slate-500">{t("employees.hireDate")}</span>
                  <span className="text-slate-900">{employee.hire_date}</span>
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      <ProfileForm
        currentLocale={profile.preferred_locale}
        fullNameAr={profile.full_name_ar}
        fullNameEn={profile.full_name_en}
      />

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
