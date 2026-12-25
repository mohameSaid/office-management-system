"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyEmployeeId, getMyPermissions, requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { isIsoDate } from "@/lib/time";

export type FormState = { error?: string; ok?: boolean } | undefined;

const ENTITY_TYPES = ["leave_request", "expense", "permission_request"] as const;

const schema = z
  .object({
    delegate_id: z.string().uuid(),
    entity_type: z.enum(ENTITY_TYPES).optional().or(z.literal("")).transform((v) => v || null),
    start_date: z.string().refine(isIsoDate),
    end_date: z.string().refine(isIsoDate),
  })
  .refine((d) => d.start_date <= d.end_date, { path: ["end_date"] });

/** Hand my approvals to a colleague for a period (holiday cover). */
export async function createDelegation(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("approvals.delegate");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const me = await getMyEmployeeId();
  if (!me) return { error: "no_employee" };
  if (parsed.data.delegate_id === me) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: delegate } = await admin.from("employees").select("status").eq("id", parsed.data.delegate_id).maybeSingle();
  if (!delegate || delegate.status === "terminated") return { error: "invalid_input" };

  const { data, error } = await admin
    .from("approval_delegations")
    .insert({ delegator_id: me, ...parsed.data })
    .select("id")
    .single();
  if (error || !data) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "delegation_created",
    entityType: "approval_delegations",
    entityId: data.id,
    newValues: parsed.data,
  });
  revalidatePath("/approvals/delegations");
  revalidatePath("/approvals");
  return { ok: true };
}

/** Ends a delegation early: the delegator, or an approvals admin. */
export async function endDelegation(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("approvals.delegate", "approvals.configure");
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid_input" };
  const [me, permissions] = await Promise.all([getMyEmployeeId(), getMyPermissions()]);

  const admin = createAdminClient();
  let q = admin.from("approval_delegations").update({ is_active: false }).eq("id", id.data).eq("is_active", true);
  if (!permissions.includes("approvals.configure")) {
    if (!me) return { error: "no_employee" };
    q = q.eq("delegator_id", me);
  }
  const { data, error } = await q.select("id");
  if (error) return { error: "generic" };
  if (!data || data.length === 0) return { error: "forbidden" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "delegation_ended",
    entityType: "approval_delegations",
    entityId: id.data,
  });
  revalidatePath("/approvals/delegations");
  revalidatePath("/approvals");
  return { ok: true };
}
