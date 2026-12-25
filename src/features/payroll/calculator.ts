import { countWorkingDays } from "@/lib/time";

// Pure payroll math: no database access, so it can be unit-tested.
// runPayroll (actions.ts) loads the data for all employees in a few batched
// queries and calls computePayrollEntry once per employee.

export type PayrollRules = {
  workingDays: number[];
  /** Scheduled minutes per working day (end time - start time). */
  workMinutesPerDay: number;
  graceMinutes: number;
  /** payroll.automatic_deductions_enabled: when off, deductions are reported as counts but cost nothing. */
  deductionsEnabled: boolean;
  overtimeMultiplier?: number;
};

export type PayrollData = {
  baseSalary: number;
  attendance: { status: string; late_minutes: number | null; overtime_minutes: number | null }[];
  /** Approved unpaid leaves overlapping the month (may start before or end after it). */
  unpaidLeaves: { start_date: string; end_date: string; days: number }[];
  /** Approved, not yet reimbursed expenses to pay with this month. */
  expenses: { amount: number }[];
};

export type PayrollResult = {
  base_salary: number;
  working_days: number;
  present_days: number;
  absent_days: number;
  late_days: number;
  total_late_minutes: number;
  attendance_deductions: number;
  leave_days_unpaid: number;
  leave_deductions: number;
  overtime_hours: number;
  overtime_pay: number;
  expense_reimbursements: number;
  adjustments: number;
  gross: number;
  deductions_total: number;
  net: number;
};

const round = (n: number) => Math.round(n * 100) / 100;
const maxDate = (a: string, b: string) => (a > b ? a : b);
const minDate = (a: string, b: string) => (a < b ? a : b);

export function computePayrollEntry(month: { start: string; end: string }, rules: PayrollRules, data: PayrollData): PayrollResult {
  const workingDays = countWorkingDays(month.start, month.end, rules.workingDays);
  const dailyRate = workingDays > 0 ? data.baseSalary / workingDays : 0;
  const minuteRate = rules.workMinutesPerDay > 0 ? dailyRate / rules.workMinutesPerDay : 0;

  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let lateMinutes = 0;
  let overtimeMinutes = 0;
  for (const rec of data.attendance) {
    if (rec.status === "present" || rec.status === "remote" || rec.status === "late" || rec.status === "half_day") {
      presentDays++;
      if (rec.status === "late") lateDays++;
    } else if (rec.status === "absent") {
      absentDays++;
    }
    lateMinutes += Number(rec.late_minutes ?? 0);
    overtimeMinutes += Number(rec.overtime_minutes ?? 0);
  }

  // Unpaid leave counts only the working days that fall inside this month
  let leaveDaysUnpaid = 0;
  for (const lr of data.unpaidLeaves) {
    const from = maxDate(lr.start_date, month.start);
    const to = minDate(lr.end_date, month.end);
    if (from > to) continue;
    leaveDaysUnpaid += Math.min(countWorkingDays(from, to, rules.workingDays), Number(lr.days));
  }

  const deductibleLateMinutes = Math.max(0, lateMinutes - rules.graceMinutes * lateDays);
  const attendanceDeductions = rules.deductionsEnabled ? round(absentDays * dailyRate + deductibleLateMinutes * minuteRate) : 0;
  const leaveDeductions = rules.deductionsEnabled ? round(leaveDaysUnpaid * dailyRate) : 0;

  const overtimePay = round(overtimeMinutes * minuteRate * (rules.overtimeMultiplier ?? 1.5));
  const expenseReimbursements = round(data.expenses.reduce((s, e) => s + Number(e.amount), 0));

  const gross = round(data.baseSalary + overtimePay + expenseReimbursements);
  const deductionsTotal = round(attendanceDeductions + leaveDeductions);

  return {
    base_salary: round(data.baseSalary),
    working_days: workingDays,
    present_days: presentDays,
    absent_days: absentDays,
    late_days: lateDays,
    total_late_minutes: lateMinutes,
    attendance_deductions: attendanceDeductions,
    leave_days_unpaid: leaveDaysUnpaid,
    leave_deductions: leaveDeductions,
    overtime_hours: round(overtimeMinutes / 60),
    overtime_pay: overtimePay,
    expense_reimbursements: expenseReimbursements,
    adjustments: 0,
    gross,
    deductions_total: deductionsTotal,
    net: round(gross - deductionsTotal),
  };
}

/** Net after a manual adjustment (adjustEntry). */
export function applyAdjustment(entry: { gross: number | string; deductions_total: number | string }, adjustment: number): number {
  return round(Number(entry.gross) - Number(entry.deductions_total) + adjustment);
}
