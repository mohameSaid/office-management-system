"use server";

import { z } from "zod";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { usernameToEmail } from "@/lib/auth/username";
import { getSetting } from "@/lib/settings/get-setting";
import { getSessionProfile } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string } | undefined;

const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(200),
});

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ username: formData.get("username"), password: formData.get("password") });
  if (!parsed.success) return { error: "invalid_input" };
  const username = parsed.data.username.toLowerCase();

  const [maxFailed, lockoutMin] = await Promise.all([
    getSetting<number>("security.max_failed_attempts", 5),
    getSetting<number>("security.lockout_minutes", 15),
  ]);

  const admin = createAdminClient();
  const since = new Date(Date.now() - lockoutMin * 60_000).toISOString();
  const { count } = await admin
    .from("login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("username", username)
    .eq("success", false)
    .gte("created_at", since);
  if ((count ?? 0) >= maxFailed) {
    await logAudit({ actorUsername: username, action: "login_locked", entityType: "auth" });
    return { error: "locked" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password: parsed.data.password,
  });
  if (error || !data.user) {
    await admin.from("login_attempts").insert({ username, success: false });
    await logAudit({ actorUsername: username, action: "login_failed", entityType: "auth" });
    return { error: "invalid_credentials" };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("is_active, must_change_password, preferred_locale")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: "inactive" };
  }

  await admin.from("login_attempts").delete().eq("username", username).eq("success", false);
  await admin.from("profiles").update({ last_login_at: new Date().toISOString() }).eq("id", data.user.id);
  await logAudit({ actorId: data.user.id, actorUsername: username, action: "login", entityType: "auth" });
  (await cookies()).set("locale", profile.preferred_locale, { path: "/", maxAge: 31_536_000 });

  redirect(profile.must_change_password ? "/change-password" : "/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  const profile = await getSessionProfile();
  await supabase.auth.signOut();
  if (profile) await logAudit({ actorId: profile.id, actorUsername: profile.username, action: "logout", entityType: "auth" });
  redirect("/login");
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const profile = await getSessionProfile();
  if (!profile) redirect("/login");

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const minLen = await getSetting<number>("security.password_min_length", 8);
  if (password.length < minLen) return { error: "password_short" };
  if (password !== confirm) return { error: "password_mismatch" };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "generic" };

  const admin = createAdminClient();
  await admin.from("profiles").update({ must_change_password: false }).eq("id", profile.id);
  await logAudit({ actorId: profile.id, actorUsername: profile.username, action: "password_changed", entityType: "auth" });
  redirect("/dashboard");
}

export async function setLocale(formData: FormData) {
  const locale = formData.get("locale") === "en" ? "en" : "ar";
  (await cookies()).set("locale", locale, { path: "/", maxAge: 31_536_000 });
  const profile = await getSessionProfile();
  if (profile) {
    await createAdminClient().from("profiles").update({ preferred_locale: locale }).eq("id", profile.id);
  }
  revalidatePath("/", "layout");
}
