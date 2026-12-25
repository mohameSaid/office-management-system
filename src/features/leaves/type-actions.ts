"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string } | undefined;

const schema = z.object({
  id: z.string().uuid().optional(),
  name_ar: z.string().trim().min(1).max(100),
  name_en: z.string().trim().min(1).max(100),
  annual_balance: z.coerce.number().min(0).max(365),
  is_paid: z.enum(["true", "false"]).transform((v) => v === "true"),
  requires_approval: z.enum(["true", "false"]).transform((v) => v === "true"),
  max_consecutive_days: z.coerce.number().int().min(0).max(365).optional().transform((v) => (v === 0 ? null : v)),
  is_active: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});

export async function saveLeaveType(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("leaves.manage_types");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { id, ...data } = parsed.data;

  if (id) {
    const { error } = await admin.from("leave_types").update(data).eq("id", id);
    if (error) return { error: "generic" };
    await logAudit({ actorId: actor.id, actorUsername: actor.username, action: "leave_type_updated", entityType: "leave_types", entityId: id, newValues: data });
  } else {
    const { error } = await admin.from("leave_types").insert(data);
    if (error) return { error: "generic" };
    await logAudit({ actorId: actor.id, actorUsername: actor.username, action: "leave_type_created", entityType: "leave_types", newValues: data });
  }

  revalidatePath("/leaves/types");
  revalidatePath("/leaves");
  return undefined;
}
