/**
 * Pure approver-resolution rules (no I/O), so they can be unit-tested.
 * Data comes from an ApproverSource; engine.ts provides the Supabase-backed one.
 */
export type WorkflowStep = {
  step: number;
  /** manager = requester's direct manager; department_manager = manager of the requester's department */
  type: "manager" | "department_manager" | "role" | "specific_user";
  role_key?: string;
  /** employees.id of the approver for type specific_user */
  user_id?: string;
};

export const STEP_TYPES = ["department_manager", "manager", "role", "specific_user"] as const;

export type ApproverSource = {
  employees(ids: string[]): Promise<{ id: string; manager_id: string | null; department_id: string | null }[]>;
  /** Active departments and their manager (employees.id) */
  departmentManagers(): Promise<{ id: string; manager_id: string | null }[]>;
  /** employees.id of active users holding the role */
  roleEmployees(roleKey: string): Promise<string[]>;
};

/**
 * Resolves who may approve a step. Lookups are cached for the resolver's lifetime,
 * so resolving a whole queue costs a handful of queries, not several per request.
 *
 * Rules:
 * - The requester never approves their own request.
 * - A step that resolves to nobody (no manager, no department manager, empty role,
 *   or only the requester) falls back to active Admins with an employee record.
 */
export function createApproverResolver(source: ApproverSource) {
  const employees = new Map<string, { manager_id: string | null; department_id: string | null }>();
  const roles = new Map<string, Promise<string[]>>();
  let depts: Promise<Map<string, string | null>> | null = null;

  async function prime(employeeIds: string[]) {
    const missing = [...new Set(employeeIds)].filter((id) => !employees.has(id));
    if (missing.length === 0) return;
    for (const e of await source.employees(missing)) employees.set(e.id, { manager_id: e.manager_id, department_id: e.department_id });
  }

  function byRole(key: string) {
    if (!roles.has(key)) roles.set(key, source.roleEmployees(key));
    return roles.get(key)!;
  }

  function departmentManagers() {
    depts ??= source.departmentManagers().then((rows) => new Map(rows.map((d) => [d.id, d.manager_id])));
    return depts;
  }

  async function resolve(step: WorkflowStep | undefined, requesterId: string): Promise<string[]> {
    let ids: string[] = [];
    if (step) {
      await prime([requesterId]);
      const emp = employees.get(requesterId);
      if (step.type === "manager") {
        if (emp?.manager_id) ids = [emp.manager_id];
      } else if (step.type === "department_manager") {
        const mgr = emp?.department_id ? (await departmentManagers()).get(emp.department_id) : null;
        if (mgr) ids = [mgr];
      } else if (step.type === "role" && step.role_key) {
        ids = await byRole(step.role_key);
      } else if (step.type === "specific_user" && step.user_id) {
        ids = [step.user_id];
      }
    }
    ids = ids.filter((id) => id !== requesterId);
    if (ids.length === 0) ids = (await byRole("admin")).filter((id) => id !== requesterId);
    return [...new Set(ids)];
  }

  return { prime, resolve };
}

export type ApproverResolver = ReturnType<typeof createApproverResolver>;

export function stepOf(steps: WorkflowStep[], n: number) {
  return steps.find((s) => s.step === n);
}

export function firstStep(steps: WorkflowStep[]) {
  return [...steps].sort((a, b) => a.step - b.step)[0];
}

export function nextStepAfter(steps: WorkflowStep[], n: number) {
  return [...steps].sort((a, b) => a.step - b.step).find((s) => s.step > n);
}

/** Can `actor` act, given the step's approvers and the actor's active delegations? */
export function isAllowedApprover(
  actorId: string,
  requesterId: string,
  approvers: string[],
  delegations: { delegator_id: string; entity_type: string | null }[],
  entityType: string,
): boolean {
  if (actorId === requesterId) return false;
  if (approvers.includes(actorId)) return true;
  return delegations.some(
    (d) => approvers.includes(d.delegator_id) && d.delegator_id !== requesterId && (d.entity_type === null || d.entity_type === entityType),
  );
}
