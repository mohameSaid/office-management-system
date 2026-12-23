"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { usernameSchema, usernameToEmail } from "@/lib/auth/username";
import { getSetting } from "@/lib/settings/get-setting";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string } | undefined;

const optional = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

const updateSchema = z.object({
  id: z.string().uuid(),
  full_name_ar: z.string().trim().min(2).max(120),
  full_name_en: optional(120),
  role_id: z.string().uuid(),
});

export async function updateUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("users.update");
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const d = parsed.data;
  if (d.id === actor.id) return { error: "forbidden" };

  const admin = createAdminClient();

  const { data: role } = await admin.from("roles").select("key").eq("id", d.role_id).maybeSingle();
  if (!role) return { error: "invalid_input" };
  if (role.key === "admin" && !(await getMyPermissions()).includes("roles.manage")) return { error: "forbidden" };

  const { data: before } = await admin.from("profiles").select("full_name_ar, full_name_en, role_id").eq("id", d.id).single();
  if (!before) return { error: "generic" };

  const { error: err } = await admin.from("profiles").update({
    full_name_ar: d.full_name_ar,
    full_name_en: d.full_name_en ?? null,
    role_id: d.role_id,
  }).eq("id", d.id);
  if (err) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "user_updated",
    entityType: "profiles",
    entityId: d.id,
    oldValues: before,
    newValues: { full_name_ar: d.full_name_ar, full_name_en: d.full_name_en ?? null, role_id: d.role_id },
  });
  revalidatePath("/users");
  redirect("/users?ok=1");
}

const createSchema = z.object({
  username: usernameSchema,
  full_name_ar: z.string().trim().min(2).max(120),
  full_name_en: optional(120),
  role_id: z.string().uuid(),
  password: z.string().min(1).max(100),
  employee_code: optional(32),
  hire_date: optional(10),
  job_title: optional(100),
});

export async function createUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("users.create");
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const d = parsed.data;

  const minLen = await getSetting<number>("security.password_min_length", 8);
  if (d.password.length < minLen) return { error: "password_short" };

  const admin = createAdminClient();

  const { data: role } = await admin.from("roles").select("key").eq("id", d.role_id).maybeSingle();
  if (!role) return { error: "invalid_input" };
  // Only people who can manage roles may mint another Admin
  if (role.key === "admin" && !(await getMyPermissions()).includes("roles.manage")) return { error: "forbidden" };

  const { data: taken } = await admin.from("profiles").select("id").eq("username", d.username).maybeSingle();
  if (taken) return { error: "username_taken" };

  const { data: created, error: authErr } = await admin.auth.admin.createUser({
    email: usernameToEmail(d.username),
    password: d.password,
    email_confirm: true,
    user_metadata: { username: d.username },
  });
  if (authErr || !created.user) return { error: "generic" };
  const userId = created.user.id;

  const { error: profileErr } = await admin.from("profiles").insert({
    id: userId,
    username: d.username,
    full_name_ar: d.full_name_ar,
    full_name_en: d.full_name_en ?? null,
    role_id: d.role_id,
    must_change_password: true,
  });
  if (profileErr) {
    await admin.auth.admin.deleteUser(userId);
    return { error: "generic" };
  }

  if (d.employee_code) {
    const { error: empErr } = await admin.from("employees").insert({
      profile_id: userId,
      employee_code: d.employee_code,
      hire_date: d.hire_date ?? null,
      job_title: d.job_title ?? null,
    });
    if (empErr) {
      await admin.from("profiles").delete().eq("id", userId);
      await admin.auth.admin.deleteUser(userId);
      return { error: empErr.code === "23505" ? "employee_code_taken" : "generic" };
    }
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "user_created",
    entityType: "profiles",
    entityId: userId,
    newValues: { username: d.username, role: role.key, employee_code: d.employee_code ?? null },
  });
  revalidatePath("/users");
  redirect("/users?ok=1");
}

export async function toggleActive(formData: FormData) {
  const actor = await requirePermission("users.deactivate");
  const id = z.string().uuid().parse(formData.get("id"));
  if (id === actor.id) redirect("/users?error=forbidden");

  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("is_active, username").eq("id", id).single();
  if (!target) redirect("/users?error=generic");
  const next = !target.is_active;

  await admin.from("profiles").update({ is_active: next }).eq("id", id);
  await admin.auth.admin.updateUserById(id, { ban_duration: next ? "none" : "876000h" });
  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: next ? "user_activated" : "user_deactivated",
    entityType: "profiles",
    entityId: id,
  });
  revalidatePath("/users");
  redirect("/users?ok=1");
}

export async function resetPassword(formData: FormData) {
  const actor = await requirePermission("users.reset_password");
  const id = z.string().uuid().parse(formData.get("id"));
  const password = String(formData.get("password") ?? "");
  const minLen = await getSetting<number>("security.password_min_length", 8);
  if (password.length < minLen) redirect("/users?error=password_short");

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) redirect("/users?error=generic");
  await admin.from("profiles").update({ must_change_password: true }).eq("id", id);
  await admin.from("login_attempts").delete().eq("username", (await admin.from("profiles").select("username").eq("id", id).single()).data?.username ?? "");
  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "password_reset",
    entityType: "profiles",
    entityId: id,
  });
  redirect("/users?ok=1");
}
