"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string } | undefined;

const schema = z.object({
  employee_id: z.string().uuid(),
  base_salary: z.string().regex(/^\d+(\.\d{1,2})?$/).transform(Number),
  effective_from: z.string().min(1),
  reason: z.string().trim().max(255).optional().transform((v) => (v ? v : undefined)),
});

export async function addSalaryRecord(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("employees.manage_salary");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const d = parsed.data;

  const admin = createAdminClient();
  const { data, error } = await admin.from("salary_history").insert({
    employee_id: d.employee_id,
    base_salary: d.base_salary,
    effective_from: d.effective_from,
    reason: d.reason ?? null,
    created_by: actor.id,
  }).select("id").single();
  if (error) return { error: error.code === "23505" ? "invalid_input" : "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "salary_record_added",
    entityType: "salary_history",
    entityId: data.id,
    newValues: { employee_id: d.employee_id, base_salary: d.base_salary, effective_from: d.effective_from },
  });
  revalidatePath(`/employees/${d.employee_id}`);
  redirect(`/employees/${d.employee_id}/salary?ok=1`);
}
