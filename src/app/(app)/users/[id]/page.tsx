import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui";
import { EditUserForm } from "./edit-user-form";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("users.update");
  const { id } = await params;
  const [t, locale, supabase] = await Promise.all([getTranslations(), getLocale(), createClient()]);

  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, full_name_ar, full_name_en, role_id")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("roles").select("id, key, name_ar, name_en").order("name_en"),
  ]);

  if (!profile) notFound();

  return (
    <>
      <PageHeader title={`${t("users.edit")} — ${locale === "ar" ? profile.full_name_ar : profile.full_name_en || profile.full_name_ar}`} />
      <EditUserForm profile={profile} roles={roles ?? []} />
    </>
  );
}
