import { describe, expect, it } from "vitest";
import { createApproverResolver, isAllowedApprover, nextStepAfter, type ApproverSource } from "./resolve";

// Org: dept D1 managed by M (employee "m"); "e" reports to line manager "lm" and sits in D1.
// "hr1" holds role hr; "a1" is admin. "m" is in D1 too (manages own department).
function source(overrides: Partial<{ deptManager: string | null; admins: string[]; hr: string[] }> = {}): ApproverSource {
  const emps = [
    { id: "e", manager_id: "lm", department_id: "D1" },
    { id: "m", manager_id: null, department_id: "D1" },
    { id: "x", manager_id: null, department_id: null },
    { id: "hr1", manager_id: null, department_id: null },
  ];
  return {
    employees: async (ids) => emps.filter((e) => ids.includes(e.id)),
    departmentManagers: async () => [{ id: "D1", manager_id: overrides.deptManager === undefined ? "m" : overrides.deptManager }],
    roleEmployees: async (key) => (key === "admin" ? overrides.admins ?? ["a1"] : key === "hr" ? overrides.hr ?? ["hr1"] : []),
  };
}

describe("approver resolution", () => {
  it("department_manager step routes to the requester's department manager", async () => {
    const r = createApproverResolver(source());
    expect(await r.resolve({ step: 1, type: "department_manager" }, "e")).toEqual(["m"]);
  });

  it("falls back to admins when the department has no manager", async () => {
    const r = createApproverResolver(source({ deptManager: null }));
    expect(await r.resolve({ step: 1, type: "department_manager" }, "e")).toEqual(["a1"]);
  });

  it("a department manager never approves their own request (admin fallback)", async () => {
    const r = createApproverResolver(source());
    expect(await r.resolve({ step: 1, type: "department_manager" }, "m")).toEqual(["a1"]);
  });

  it("employees without a department fall back to admins", async () => {
    const r = createApproverResolver(source());
    expect(await r.resolve({ step: 1, type: "department_manager" }, "x")).toEqual(["a1"]);
  });

  it("manager step still uses the direct manager (custom workflows)", async () => {
    const r = createApproverResolver(source());
    expect(await r.resolve({ step: 1, type: "manager" }, "e")).toEqual(["lm"]);
  });

  it("role step excludes the requester; sole role holder falls back to admins", async () => {
    const r = createApproverResolver(source());
    expect(await r.resolve({ step: 2, type: "role", role_key: "hr" }, "e")).toEqual(["hr1"]);
    expect(await r.resolve({ step: 2, type: "role", role_key: "hr" }, "hr1")).toEqual(["a1"]);
  });

  it("an admin's own request is not approvable by themselves", async () => {
    const r = createApproverResolver(source({ admins: ["a1"] }));
    expect(await r.resolve({ step: 2, type: "role", role_key: "admin" }, "a1")).toEqual([]);
  });

  it("caches lookups across a queue", async () => {
    let calls = 0;
    const s = source();
    const counted: ApproverSource = { ...s, departmentManagers: async () => (calls++, s.departmentManagers()) };
    const r = createApproverResolver(counted);
    await Promise.all(["e", "m", "x"].map((id) => r.resolve({ step: 1, type: "department_manager" }, id)));
    expect(calls).toBe(1);
  });

  it("delegation lets the delegate act, scoped by entity type, never on own request", () => {
    const d = [{ delegator_id: "m", entity_type: "leave_request" }];
    expect(isAllowedApprover("z", "e", ["m"], d, "leave_request")).toBe(true);
    expect(isAllowedApprover("z", "e", ["m"], d, "expense")).toBe(false);
    expect(isAllowedApprover("z", "z", ["m"], d, "leave_request")).toBe(false);
    expect(isAllowedApprover("m", "m", ["m"], [], "leave_request")).toBe(false);
  });

  it("nextStepAfter walks steps in order", () => {
    const steps = [{ step: 2, type: "role" as const, role_key: "hr" }, { step: 1, type: "department_manager" as const }];
    expect(nextStepAfter(steps, 1)?.step).toBe(2);
    expect(nextStepAfter(steps, 2)).toBeUndefined();
  });
});
