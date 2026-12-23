import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type ApprovalCallback = (entityId: string, action: "approved" | "rejected") => Promise<void>;

async function handleLeaveResult(entityId: string, action: "approved" | "rejected") {
  const admin = createAdminClient();
  if (action === "approved") {
    const { data: lr } = await admin
      .from("leave_requests")
      .select("employee_id, leave_type_id, days")
      .eq("id", entityId)
      .single();
    if (lr) {
      await admin.from("leave_requests").update({ status: "approved", approved_at: new Date().toISOString() }).eq("id", entityId);
      const year = new Date().getFullYear();
      const { data: bal } = await admin
        .from("leave_balances")
        .select("used")
        .match({ employee_id: lr.employee_id, leave_type_id: lr.leave_type_id, year })
        .single();
      if (bal) {
        await admin
          .from("leave_balances")
          .update({ used: Number(bal.used) + Number(lr.days) })
          .match({ employee_id: lr.employee_id, leave_type_id: lr.leave_type_id, year });
      }
    }
  } else {
    await admin.from("leave_requests").update({ status: "rejected" }).eq("id", entityId);
  }
}

async function handleExpenseResult(entityId: string, action: "approved" | "rejected") {
  const admin = createAdminClient();
  await admin.from("expenses").update({ status: action, approved_at: action === "approved" ? new Date().toISOString() : null }).eq("id", entityId);
}

async function handlePermissionRequestResult(entityId: string, action: "approved" | "rejected") {
  const admin = createAdminClient();
  await admin.from("permission_requests").update({ status: action, approved_at: action === "approved" ? new Date().toISOString() : null }).eq("id", entityId);
}

export const APPROVAL_CALLBACKS: Record<string, ApprovalCallback> = {
  leave_request: handleLeaveResult,
  expense: handleExpenseResult,
  permission_request: handlePermissionRequestResult,
};
