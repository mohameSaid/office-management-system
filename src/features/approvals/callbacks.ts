import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type Outcome = "approved" | "rejected";
type ApprovalCallback = (entityId: string, outcome: Outcome, actorEmployeeId: string) => Promise<void>;

const decided = (outcome: Outcome, actorEmployeeId: string) => ({
  status: outcome,
  approved_by: outcome === "approved" ? actorEmployeeId : null,
  approved_at: outcome === "approved" ? new Date().toISOString() : null,
});

async function handleLeaveResult(entityId: string, outcome: Outcome, actorEmployeeId: string) {
  const admin = createAdminClient();
  const { data: lr } = await admin
    .from("leave_requests")
    .update(decided(outcome, actorEmployeeId))
    .eq("id", entityId)
    .eq("status", "pending")
    .select("employee_id, leave_type_id, days, start_date")
    .maybeSingle();
  if (!lr || outcome !== "approved") return;
  await deductLeaveBalance(lr);
}

/** Adds an approved leave's days to `used`, in the balance of the leave's own year (not the current year). */
export async function deductLeaveBalance(lr: { employee_id: string; leave_type_id: string; days: number | string; start_date: string }) {
  const admin = createAdminClient();
  const year = Number(String(lr.start_date).slice(0, 4));
  const match = { employee_id: lr.employee_id, leave_type_id: lr.leave_type_id, year };
  const { data: bal } = await admin.from("leave_balances").select("used").match(match).maybeSingle();
  if (bal) {
    await admin.from("leave_balances").update({ used: Number(bal.used) + Number(lr.days) }).match(match);
  }
}

async function handleExpenseResult(entityId: string, outcome: Outcome, actorEmployeeId: string) {
  const admin = createAdminClient();
  await admin.from("expenses").update(decided(outcome, actorEmployeeId)).eq("id", entityId).eq("status", "pending");
}

async function handlePermissionRequestResult(entityId: string, outcome: Outcome, actorEmployeeId: string) {
  const admin = createAdminClient();
  await admin.from("permission_requests").update(decided(outcome, actorEmployeeId)).eq("id", entityId).eq("status", "pending");
}

export const APPROVAL_CALLBACKS: Record<string, ApprovalCallback> = {
  leave_request: handleLeaveResult,
  expense: handleExpenseResult,
  permission_request: handlePermissionRequestResult,
};

/** Where the requester follows up on each entity type. */
export const ENTITY_LINKS: Record<string, string> = {
  leave_request: "/leaves",
  expense: "/expenses",
  permission_request: "/permission-requests",
};

export const ENTITY_LABELS: Record<string, { ar: string; en: string }> = {
  leave_request: { ar: "طلب إجازة", en: "Leave request" },
  expense: { ar: "طلب مصروف", en: "Expense claim" },
  permission_request: { ar: "طلب إذن", en: "Permission request" },
};
