"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { cancelApprovalFor, openApprovalOrRollback } from "@/features/approvals/requests";

export type FormState = { error?: string } | undefined;

const expenseSchema = z.object({
  expense_type_id: z.string().uuid(),
  amount: z.coerce.number().positive().max(999999),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().trim().min(1).max(500),
});

export async function submitExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("expenses.submit");
  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };
  const admin = createAdminClient();

  const { data: expenseType } = await admin
    .from("expense_types")
    .select("max_amount, is_active")
    .eq("id", parsed.data.expense_type_id)
    .single();
  if (!expenseType || !expenseType.is_active) return { error: "invalid_input" };
  if (expenseType.max_amount && parsed.data.amount > Number(expenseType.max_amount)) return { error: "max_amount_exceeded" };

  const { data: expense, error } = await admin
    .from("expenses")
    .insert({
      employee_id: employeeId,
      expense_type_id: parsed.data.expense_type_id,
      amount: parsed.data.amount,
      date: parsed.data.date,
      description: parsed.data.description,
    })
    .select("id")
    .single();
  if (error || !expense) return { error: "generic" };

  const failed = await openApprovalOrRollback("expenses", "expense", expense.id, employeeId);
  if (failed) return failed;

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "expense_submitted",
    entityType: "expenses",
    entityId: expense.id,
  });
  revalidatePath("/expenses");
  revalidatePath("/approvals");
  return undefined;
}

export async function cancelExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("expenses.submit");
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid_input" };

  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };
  const admin = createAdminClient();

  const { data: cancelled, error } = await admin
    .from("expenses")
    .update({ status: "cancelled" })
    .eq("id", id.data)
    .eq("employee_id", employeeId)
    .eq("status", "pending")
    .select("id");
  if (error) return { error: "generic" };
  if (!cancelled || cancelled.length === 0) return { error: "not_pending" };

  await cancelApprovalFor("expense", id.data);
  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "expense_cancelled",
    entityType: "expenses",
    entityId: id.data,
  });
  revalidatePath("/expenses");
  revalidatePath("/approvals");
  return undefined;
}
