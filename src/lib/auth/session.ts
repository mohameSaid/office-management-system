import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SessionProfile = {
  id: string;
  username: string;
  full_name_ar: string;
  full_name_en: string | null;
  is_active: boolean;
  must_change_password: boolean;
  preferred_locale: string;
  role: { key: string; name_ar: string; name_en: string } | null;
};

export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, username, full_name_ar, full_name_en, is_active, must_change_password, preferred_locale, role:roles(key, name_ar, name_en)")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) return null;
  const role = Array.isArray(data.role) ? data.role[0] : data.role;
  return { ...data, role: role ?? null } as SessionProfile;
});

export const getMyPermissions = cache(async (): Promise<string[]> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_permissions");
  return (data as string[] | null) ?? [];
});

export async function requireUser() {
  const profile = await getSessionProfile();
  if (!profile || !profile.is_active) redirect("/login");
  return profile;
}

/** Passes if the user holds ANY of the given permissions. Enforced server-side (RLS is the second layer). */
export async function requirePermission(...keys: string[]) {
  const profile = await requireUser();
  const perms = await getMyPermissions();
  if (!keys.some((k) => perms.includes(k))) redirect("/forbidden");
  return profile;
}
