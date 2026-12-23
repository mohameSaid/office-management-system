"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string } | undefined;

export async function initializeBalances(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("leaves.manage_balances");
  const year = z.coerce.number().int().min(2020).max(2100).safeParse(formData.get("year"));
  if (!year.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: employees } = await admin.from("employees").select("id").eq("status", "active");
  const { data: leaveTypes } = await admin.from("leave_types").select("id, annual_balance").eq("is_active", true);

  if (!employees || !leaveTypes) return { error: "generic" };

  for (const emp of employees) {
    for (const lt of leaveTypes) {
      await admin.from("leave_balances").upsert(
        { employee_id: emp.id, leave_type_id: lt.id, year: year.data, total: lt.annual_balance },
        { onConflict: "employee_id,leave_type_id,year" },
      );
    }
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "balances_initialized",
    entityType: "leave_balances",
    newValues: { year: year.data, employees: employees.length, types: leaveTypes.length },
  });
  revalidatePath("/leaves/balances");
  return undefined;
}

const adjustSchema = z.object({
  employee_id: z.string().uuid(),
  leave_type_id: z.string().uuid(),
  year: z.coerce.number().int().min(2020).max(2100),
  adjustment: z.coerce.number().min(-365).max(365),
});

export async function adjustBalance(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("leaves.manage_balances");
  const parsed = adjustSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { error } = await admin
    .from("leave_balances")
    .update({ adjustment: parsed.data.adjustment })
    .match({
      employee_id: parsed.data.employee_id,
      leave_type_id: parsed.data.leave_type_id,
      year: parsed.data.year,
    });
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "balance_adjusted",
    entityType: "leave_balances",
    newValues: parsed.data,
  });
  revalidatePath("/leaves/balances");
  return undefined;
}
