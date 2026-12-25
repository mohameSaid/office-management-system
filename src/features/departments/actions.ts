"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { syncDepartmentManagerRole } from "./manager-role";

export type FormState = { error?: string } | undefined;

const deptSchema = z.object({
  name_ar: z.string().trim().min(2).max(120),
  name_en: z.string().trim().min(2).max(120),
});

export async function createDepartment(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("employees.update");
  const parsed = deptSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data, error } = await admin.from("departments").insert(parsed.data).select("id").single();
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "department_created",
    entityType: "departments",
    entityId: data.id,
    newValues: parsed.data,
  });
  revalidatePath("/departments");
  redirect("/departments?ok=1");
}

const updateSchema = deptSchema.extend({
  id: z.string().uuid(),
  manager_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(""))
    .transform((v) => v || null),
});

export async function updateDepartment(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("employees.update");
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const { id, manager_id, ...names } = parsed.data;

  const admin = createAdminClient();
  const { data: before } = await admin.from("departments").select("name_ar, name_en, manager_id").eq("id", id).maybeSingle();
  if (!before) return { error: "generic" };

  if (manager_id) {
    // The manager must be a current employee
    const { data: mgr } = await admin.from("employees").select("status").eq("id", manager_id).maybeSingle();
    if (!mgr || mgr.status === "terminated") return { error: "invalid_input" };
  }

  const { error } = await admin.from("departments").update({ ...names, manager_id }).eq("id", id);
  if (error) return { error: "generic" };

  if (before.manager_id !== manager_id) {
    await syncDepartmentManagerRole(manager_id, actor);
    await syncDepartmentManagerRole(before.manager_id, actor);
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "department_updated",
    entityType: "departments",
    entityId: id,
    oldValues: before,
    newValues: { ...names, manager_id },
  });
  revalidatePath("/departments");
  revalidatePath(`/departments/${id}`);
  revalidatePath("/dashboard");
  return undefined;
}

export async function toggleDepartmentActive(formData: FormData) {
  const actor = await requirePermission("employees.update");
  const id = z.string().uuid().parse(formData.get("id"));

  const admin = createAdminClient();
  const { data } = await admin.from("departments").select("is_active").eq("id", id).maybeSingle();
  if (!data) redirect("/departments?error=generic");
  const next = !data.is_active;

  const { data: updated } = await admin.from("departments").update({ is_active: next }).eq("id", id).select("manager_id").maybeSingle();
  // Deactivating removes the manager's department scope (and vice versa)
  await syncDepartmentManagerRole(updated?.manager_id, actor);
  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: next ? "department_activated" : "department_deactivated",
    entityType: "departments",
    entityId: id,
  });
  revalidatePath("/departments");
  redirect("/departments?ok=1");
}
