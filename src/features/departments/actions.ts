"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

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

const updateSchema = deptSchema.extend({ id: z.string().uuid() });

export async function updateDepartment(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("employees.update");
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const { id, ...rest } = parsed.data;

  const admin = createAdminClient();
  const { error } = await admin.from("departments").update(rest).eq("id", id);
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "department_updated",
    entityType: "departments",
    entityId: id,
    newValues: rest,
  });
  revalidatePath("/departments");
  redirect("/departments?ok=1");
}

export async function toggleDepartmentActive(formData: FormData) {
  const actor = await requirePermission("employees.update");
  const id = z.string().uuid().parse(formData.get("id"));

  const admin = createAdminClient();
  const { data } = await admin.from("departments").select("is_active").eq("id", id).single();
  if (!data) redirect("/departments?error=generic");
  const next = !data.is_active;

  await admin.from("departments").update({ is_active: next }).eq("id", id);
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
