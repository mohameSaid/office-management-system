import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { one } from "@/lib/utils";
import { activeDelegatorsFor, createApproverResolver, stepOf, type WorkflowStep } from "./engine";
import { isAllowedApprover } from "./resolve";

export type QueueRequest = {
  id: string;
  entity_type: string;
  entity_id: string;
  requester_id: string;
  current_step: number;
  status: string;
  created_at: string;
  requester: { employee_code: string; full_name_ar: string; full_name_en: string | null; department_id: string | null } | null;
  workflow: { name_ar: string; name_en: string; steps: WorkflowStep[] } | null;
};

export type EntityDetails =
  | { kind: "leave_request"; type: { name_ar: string; name_en: string } | null; start_date: string; end_date: string; days: number; reason: string | null }
  | { kind: "expense"; type: { name_ar: string; name_en: string } | null; amount: number; date: string; description: string }
  | { kind: "permission_request"; date: string; start_time: string; end_time: string; duration_minutes: number; reason: string };

const REQUEST_SELECT = `id, entity_type, entity_id, requester_id, current_step, status, created_at,
  requester:employees!approval_requests_requester_id_fkey(employee_code, department_id, profile:profiles(full_name_ar, full_name_en)),
  workflow:approval_workflows(name_ar, name_en, steps)`;

type RawRequest = Omit<QueueRequest, "requester" | "workflow"> & { requester: unknown; workflow: unknown };

function normalize(rows: RawRequest[]): QueueRequest[] {
  return rows.map((r) => {
    const req = one(r.requester as { employee_code: string; department_id: string | null; profile: unknown } | null);
    const p = one(req?.profile as { full_name_ar: string; full_name_en: string | null } | null);
    return {
      ...r,
      requester: req ? { employee_code: req.employee_code, department_id: req.department_id, full_name_ar: p?.full_name_ar ?? "-", full_name_en: p?.full_name_en ?? null } : null,
      workflow: one(r.workflow as QueueRequest["workflow"]),
    };
  });
}

/**
 * Pending requests the actor can act on right now: they are an approver of the
 * current step (or an active delegate of one), and never their own request.
 * Read with the service role, then filtered strictly here.
 */
export async function loadMyQueue(actorEmployeeId: string, limit = 200): Promise<QueueRequest[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("approval_requests")
    .select(REQUEST_SELECT)
    .eq("status", "pending")
    .neq("requester_id", actorEmployeeId)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`Could not load the approval queue: ${error.message}`);
  const pending = normalize((data ?? []) as unknown as RawRequest[]);

  const resolver = createApproverResolver();
  await resolver.prime(pending.map((r) => r.requester_id));
  const delegations = await activeDelegatorsFor(actorEmployeeId);

  const mine: QueueRequest[] = [];
  for (const r of pending) {
    const step = stepOf(r.workflow?.steps ?? [], r.current_step);
    if (!step) continue;
    const approvers = await resolver.resolve(step, r.requester_id);
    if (isAllowedApprover(actorEmployeeId, r.requester_id, approvers, delegations, r.entity_type)) mine.push(r);
  }
  return mine;
}

/** Requests (any status) for the organisation-wide view; caller must hold approvals.configure. */
export async function loadAllRequests(status: "pending" | "decided", limit = 100): Promise<QueueRequest[]> {
  const admin = createAdminClient();
  let q = admin.from("approval_requests").select(REQUEST_SELECT).order("created_at", { ascending: false }).limit(limit);
  q = status === "pending" ? q.eq("status", "pending") : q.neq("status", "pending");
  const { data, error } = await q;
  if (error) throw new Error(`Could not load approval requests: ${error.message}`);
  return normalize((data ?? []) as unknown as RawRequest[]);
}

/** Requests the actor decided on recently (their own approval history). */
export async function loadMyHistory(actorEmployeeId: string, limit = 30): Promise<(QueueRequest & { my_action: string; acted_at: string })[]> {
  const admin = createAdminClient();
  const { data: actions } = await admin
    .from("approval_actions")
    .select("request_id, action, created_at")
    .eq("actor_id", actorEmployeeId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (!actions || actions.length === 0) return [];
  const { data, error } = await admin
    .from("approval_requests")
    .select(REQUEST_SELECT)
    .in("id", [...new Set(actions.map((a) => a.request_id))]);
  if (error) throw new Error(`Could not load approval history: ${error.message}`);
  const byId = new Map(normalize((data ?? []) as unknown as RawRequest[]).map((r) => [r.id, r]));
  return actions.flatMap((a) => {
    const r = byId.get(a.request_id);
    return r ? [{ ...r, my_action: a.action, acted_at: a.created_at }] : [];
  });
}

/** What is being approved, batch-loaded per entity type (3 queries at most). */
export async function loadEntityDetails(requests: { entity_type: string; entity_id: string }[]): Promise<Map<string, EntityDetails>> {
  const admin = createAdminClient();
  const idsOf = (type: string) => [...new Set(requests.filter((r) => r.entity_type === type).map((r) => r.entity_id))];
  const leaveIds = idsOf("leave_request");
  const expenseIds = idsOf("expense");
  const permIds = idsOf("permission_request");

  const [leaves, expenses, perms] = await Promise.all([
    leaveIds.length
      ? admin.from("leave_requests").select("id, start_date, end_date, days, reason, type:leave_types(name_ar, name_en)").in("id", leaveIds)
      : Promise.resolve({ data: [] }),
    expenseIds.length
      ? admin.from("expenses").select("id, amount, date, description, type:expense_types(name_ar, name_en)").in("id", expenseIds)
      : Promise.resolve({ data: [] }),
    permIds.length
      ? admin.from("permission_requests").select("id, date, start_time, end_time, duration_minutes, reason").in("id", permIds)
      : Promise.resolve({ data: [] }),
  ]);

  const out = new Map<string, EntityDetails>();
  type Named = { name_ar: string; name_en: string } | null;
  for (const l of (leaves.data ?? []) as { id: string; start_date: string; end_date: string; days: number; reason: string | null; type: unknown }[]) {
    out.set(l.id, { kind: "leave_request", type: one(l.type as Named), start_date: l.start_date, end_date: l.end_date, days: Number(l.days), reason: l.reason });
  }
  for (const e of (expenses.data ?? []) as { id: string; amount: number; date: string; description: string; type: unknown }[]) {
    out.set(e.id, { kind: "expense", type: one(e.type as Named), amount: Number(e.amount), date: e.date, description: e.description });
  }
  for (const p of (perms.data ?? []) as { id: string; date: string; start_time: string; end_time: string; duration_minutes: number; reason: string }[]) {
    out.set(p.id, { kind: "permission_request", date: p.date, start_time: p.start_time, end_time: p.end_time, duration_minutes: p.duration_minutes, reason: p.reason });
  }
  return out;
}
