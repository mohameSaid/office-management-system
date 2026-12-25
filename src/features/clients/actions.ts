"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { todayInTz } from "@/lib/time";

export type FormState = { error?: string } | undefined;

const clientSchema = z.object({
  id: z.string().uuid().optional(),
  name_ar: z.string().trim().min(1).max(200),
  name_en: z.string().trim().max(200).optional().transform((v) => v || null),
  contact_person: z.string().trim().max(200).optional().transform((v) => v || null),
  phone: z.string().trim().max(32).optional().transform((v) => v || null),
  email: z.string().trim().max(200).email().optional().or(z.literal("")).transform((v) => v || null),
  address: z.string().trim().max(500).optional().transform((v) => v || null),
  notes: z.string().trim().max(1000).optional().transform((v) => v || null),
});

export async function saveClient(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("clients.manage");
  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { id, ...data } = parsed.data;

  if (id) {
    const { error } = await admin.from("clients").update(data).eq("id", id);
    if (error) return { error: "generic" };
    await logAudit({ actorId: actor.id, actorUsername: actor.username, action: "client_updated", entityType: "clients", entityId: id, newValues: data });
    revalidatePath("/clients");
    revalidatePath(`/clients/${id}`);
    redirect(`/clients/${id}`);
  } else {
    const { data: c, error } = await admin.from("clients").insert(data).select("id").single();
    if (error || !c) return { error: "generic" };
    await logAudit({ actorId: actor.id, actorUsername: actor.username, action: "client_created", entityType: "clients", entityId: c.id });
    revalidatePath("/clients");
    redirect(`/clients/${c.id}`);
  }
}

export async function toggleClientStatus(formData: FormData) {
  const actor = await requirePermission("clients.manage");
  const id = z.string().uuid().parse(formData.get("id"));

  const admin = createAdminClient();
  const { data: current } = await admin.from("clients").select("status").eq("id", id).maybeSingle();
  if (!current) return;
  const newStatus = current.status === "active" ? "inactive" : "active";
  await admin.from("clients").update({ status: newStatus }).eq("id", id);
  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "client_status_toggled",
    entityType: "clients",
    entityId: id,
    oldValues: { status: current.status },
    newValues: { status: newStatus },
  });
  revalidatePath("/clients");
  revalidatePath(`/clients/${id}`);
}

const assignSchema = z.object({
  client_id: z.string().uuid(),
  employee_id: z.string().uuid(),
  role: z.enum(["lead", "member", "support"]),
});

export async function assignEmployee(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("assignments.manage");
  const parsed = assignSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: active } = await admin
    .from("client_assignments")
    .select("id")
    .eq("client_id", parsed.data.client_id)
    .eq("employee_id", parsed.data.employee_id)
    .eq("is_active", true)
    .limit(1);
  if (active && active.length > 0) return { error: "already_assigned" };

  const { data: created, error } = await admin.from("client_assignments").insert(parsed.data).select("id").single();
  if (error || !created) return { error: error?.code === "23505" ? "already_assigned" : "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "employee_assigned",
    entityType: "client_assignments",
    entityId: created.id,
    newValues: parsed.data,
  });
  revalidatePath(`/clients/${parsed.data.client_id}`);
  return undefined;
}

export async function removeAssignment(formData: FormData) {
  const actor = await requirePermission("assignments.manage");
  const id = z.string().uuid().parse(formData.get("id"));
  const clientId = z.string().uuid().parse(formData.get("client_id"));

  const admin = createAdminClient();
  const today = todayInTz(await getOfficeTimezone());
  await admin.from("client_assignments").update({ is_active: false, end_date: today }).eq("id", id).eq("client_id", clientId);
  await logAudit({ actorId: actor.id, actorUsername: actor.username, action: "assignment_removed", entityType: "client_assignments", entityId: id });
  revalidatePath(`/clients/${clientId}`);
}
