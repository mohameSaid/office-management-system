import { describe, expect, it } from "vitest";
import { applyAdjustment, computePayrollEntry, type PayrollData, type PayrollRules } from "./calculator";

// March 2026: the 1st is a Sunday; Sunday-Thursday gives 23 working days
const march = { start: "2026-03-01", end: "2026-03-31" };
const rules: PayrollRules = { workingDays: [0, 1, 2, 3, 4], workMinutesPerDay: 480, graceMinutes: 15, deductionsEnabled: false };
const data: PayrollData = {
  baseSalary: 23000,
  attendance: [
    { status: "present", late_minutes: 0, overtime_minutes: 120 },
    { status: "late", late_minutes: 30, overtime_minutes: 0 },
    { status: "absent", late_minutes: 0, overtime_minutes: 0 },
  ],
  // Thu 26 Feb - Tue 3 Mar: 4 working days, 3 of them in March
  unpaidLeaves: [{ start_date: "2026-02-26", end_date: "2026-03-03", days: 4 }],
  expenses: [{ amount: 100.5 }],
};

describe("computePayrollEntry", () => {
  it("reports counts but deducts nothing while automatic deductions are off", () => {
    const r = computePayrollEntry(march, rules, data);
    expect(r.working_days).toBe(23);
    expect(r.present_days).toBe(2);
    expect(r.absent_days).toBe(1);
    expect(r.late_days).toBe(1);
    expect(r.leave_days_unpaid).toBe(3);
    expect(r.attendance_deductions).toBe(0);
    expect(r.leave_deductions).toBe(0);
    // overtime: 120 min at 1000/480 per minute x 1.5
    expect(r.overtime_pay).toBe(375);
    expect(r.expense_reimbursements).toBe(100.5);
    expect(r.gross).toBe(23475.5);
    expect(r.net).toBe(23475.5);
  });

  it("applies absence, lateness beyond grace and unpaid leave in the month when enabled", () => {
    const r = computePayrollEntry(march, { ...rules, deductionsEnabled: true }, data);
    // 1 absent day (1000) + (30 - 15 grace) late minutes at 1000/480
    expect(r.attendance_deductions).toBe(1031.25);
    expect(r.leave_deductions).toBe(3000);
    expect(r.deductions_total).toBe(4031.25);
    expect(r.net).toBe(19444.25);
  });

  it("ignores leave outside the month and handles a missing salary", () => {
    const r = computePayrollEntry(march, { ...rules, deductionsEnabled: true }, {
      baseSalary: 0,
      attendance: [],
      unpaidLeaves: [{ start_date: "2026-04-05", end_date: "2026-04-06", days: 2 }],
      expenses: [],
    });
    expect(r.leave_days_unpaid).toBe(0);
    expect(r.net).toBe(0);
  });
});

describe("applyAdjustment", () => {
  it("recomputes net from gross, deductions and the adjustment", () => {
    expect(applyAdjustment({ gross: "1000.10", deductions_total: "100" }, -50.05)).toBe(850.05);
  });
});
