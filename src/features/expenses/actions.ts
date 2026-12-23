"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermission } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import { createApprovalRequest } from "@/features/approvals/actions";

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

  const admin = createAdminClient();
  const { data: employee } = await admin.from("employees").select("id").eq("profile_id", actor.id).single();
  if (!employee) return { error: "generic" };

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
      employee_id: employee.id,
      expense_type_id: parsed.data.expense_type_id,
      amount: parsed.data.amount,
      date: parsed.data.date,
      description: parsed.data.description,
    })
    .select("id")
    .single();
  if (error || !expense) return { error: "generic" };

  await createApprovalRequest("expense", expense.id, employee.id);

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "expense_submitted",
    entityType: "expenses",
    entityId: expense.id,
  });
  revalidatePath("/expenses");
  return undefined;
}

export async function cancelExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("expenses.submit");
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { data: employee } = await admin.from("employees").select("id").eq("profile_id", actor.id).single();
  if (!employee) return { error: "generic" };

  const { error } = await admin
    .from("expenses")
    .update({ status: "rejected" })
    .eq("id", id.data)
    .eq("employee_id", employee.id)
    .eq("status", "pending");
  if (error) return { error: "generic" };

  await admin
    .from("approval_requests")
    .update({ status: "cancelled" })
    .eq("entity_type", "expense")
    .eq("entity_id", id.data)
    .eq("status", "pending");

  revalidatePath("/expenses");
  return undefined;
}
