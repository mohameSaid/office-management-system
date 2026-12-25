"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string } | undefined;

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  client_id: z.string().uuid().optional().or(z.literal("")),
  hours: z.coerce.number().min(0.5).max(24),
  description: z.string().trim().min(1).max(1000),
});

export async function submitWorkProof(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("workproof.submit");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };

  const admin = createAdminClient();
  const { data: entry, error } = await admin.from("work_proof_entries").insert({
    employee_id: employeeId,
    date: parsed.data.date,
    client_id: parsed.data.client_id || null,
    hours: parsed.data.hours,
    description: parsed.data.description,
  }).select("id").single();
  if (error || !entry) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "workproof_submitted",
    entityType: "work_proof_entries",
    entityId: entry.id,
  });
  revalidatePath("/workproof");
  return undefined;
}
