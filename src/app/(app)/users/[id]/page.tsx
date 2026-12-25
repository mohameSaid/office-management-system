import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui";
import { EditUserForm } from "./edit-user-form";
import { CreateEmployeeForm } from "./create-employee-form";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("users.update");
  const { id } = await params;
  const [t, locale, supabase, permissions] = await Promise.all([getTranslations(), getLocale(), createClient(), getMyPermissions()]);

  const [{ data: profile }, { data: roles }, { data: employee }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, full_name_ar, full_name_en, role_id")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("roles").select("id, key, name_ar, name_en").order("name_en"),
    supabase.from("employees").select("id, employee_code").eq("profile_id", id).maybeSingle(),
  ]);

  if (!profile) notFound();

  return (
    <>
      <PageHeader title={`${t("users.edit")} — ${locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar}`} />
      <EditUserForm profile={profile} roles={roles ?? []} />
      {employee ? (
        <p className="mt-6 text-sm text-slate-600">
          {t("users.linkedEmployee")}{" "}
          <Link href={`/employees/${employee.id}`} className="font-medium text-primary-600 hover:underline" dir="ltr">
            {employee.employee_code}
          </Link>
        </p>
      ) : (
        permissions.includes("employees.create") && <CreateEmployeeForm profileId={profile.id} />
      )}
    </>
  );
}
