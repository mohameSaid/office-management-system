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
  const [{ data: employees }, { data: leaveTypes }] = await Promise.all([
    admin.from("employees").select("id").in("status", ["active", "on_leave"]),
    admin.from("leave_types").select("id, annual_balance").eq("is_active", true),
  ]);
  if (!employees || !leaveTypes) return { error: "generic" };

  // One bulk upsert per chunk instead of one request per employee x type.
  // Existing rows keep their used days and adjustment; only the entitlement is reset.
  const rows = employees.flatMap((emp) =>
    leaveTypes.map((lt) => ({ employee_id: emp.id, leave_type_id: lt.id, year: year.data, total: lt.annual_balance })),
  );
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin
      .from("leave_balances")
      .upsert(rows.slice(i, i + 500), { onConflict: "employee_id,leave_type_id,year" });
    if (error) return { error: "generic" };
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "balances_initialized",
    entityType: "leave_balances",
    newValues: { year: year.data, employees: employees.length, types: leaveTypes.length },
  });
  revalidatePath("/leaves/balances");
  revalidatePath("/leaves");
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
  revalidatePath("/leaves");
  return undefined;
}
