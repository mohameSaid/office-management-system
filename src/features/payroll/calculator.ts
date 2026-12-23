import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type PayrollInput = {
  employeeId: string;
  baseSalary: number;
  month: number;
  year: number;
  workingDays: number[];
  workHoursMin: number;
  graceMinutes: number;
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

export async function calculatePayroll(input: PayrollInput): Promise<PayrollResult> {
  const admin = createAdminClient();

  const startDate = `${input.year}-${String(input.month).padStart(2, "0")}-01`;
  const endDate = new Date(input.year, input.month, 0).toISOString().split("T")[0];

  let totalWorkingDays = 0;
  const d = new Date(startDate);
  const end = new Date(endDate);
  while (d <= end) {
    if (input.workingDays.includes(d.getDay())) totalWorkingDays++;
    d.setDate(d.getDate() + 1);
  }

  const dailyRate = totalWorkingDays > 0 ? input.baseSalary / totalWorkingDays : 0;
  const minuteRate = input.workHoursMin > 0 ? dailyRate / input.workHoursMin : 0;

  const { data: attendance } = await admin
    .from("attendance_records")
    .select("date, status, late_minutes, early_leave_minutes, overtime_minutes")
    .eq("employee_id", input.employeeId)
    .gte("date", startDate)
    .lte("date", endDate);

  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let totalLateMinutes = 0;
  let totalOvertimeMinutes = 0;

  for (const rec of attendance ?? []) {
    if (rec.status === "present" || rec.status === "remote" || rec.status === "late") {
      presentDays++;
      if (rec.status === "late") lateDays++;
    } else if (rec.status === "absent") {
      absentDays++;
    }
    totalLateMinutes += Number(rec.late_minutes ?? 0);
    totalOvertimeMinutes += Number(rec.overtime_minutes ?? 0);
  }

  const attendanceDeductions = round(absentDays * dailyRate + Math.max(0, totalLateMinutes - input.graceMinutes * lateDays) * minuteRate);

  const { data: unpaidLeaves } = await admin
    .from("leave_requests")
    .select("days, leave_type:leave_types(is_paid)")
    .eq("employee_id", input.employeeId)
    .eq("status", "approved")
    .gte("start_date", startDate)
    .lte("start_date", endDate);

  let leaveDaysUnpaid = 0;
  for (const lr of unpaidLeaves ?? []) {
    const lt = lr.leave_type as unknown as { is_paid: boolean } | null;
    if (lt && !lt.is_paid) leaveDaysUnpaid += Number(lr.days);
  }
  const leaveDeductions = round(leaveDaysUnpaid * dailyRate);

  const overtimeHours = round(totalOvertimeMinutes / 60);
  const overtimePay = round(totalOvertimeMinutes * minuteRate * 1.5);

  const { data: approvedExpenses } = await admin
    .from("expenses")
    .select("amount")
    .eq("employee_id", input.employeeId)
    .eq("status", "approved")
    .gte("date", startDate)
    .lte("date", endDate);

  let expenseReimbursements = 0;
  for (const exp of approvedExpenses ?? []) {
    expenseReimbursements += Number(exp.amount);
  }
  expenseReimbursements = round(expenseReimbursements);

  const gross = round(input.baseSalary + overtimePay + expenseReimbursements);
  const deductionsTotal = round(attendanceDeductions + leaveDeductions);
  const net = round(gross - deductionsTotal);

  return {
    base_salary: input.baseSalary,
    working_days: totalWorkingDays,
    present_days: presentDays,
    absent_days: absentDays,
    late_days: lateDays,
    total_late_minutes: totalLateMinutes,
    attendance_deductions: attendanceDeductions,
    leave_days_unpaid: leaveDaysUnpaid,
    leave_deductions: leaveDeductions,
    overtime_hours: overtimeHours,
    overtime_pay: overtimePay,
    expense_reimbursements: expenseReimbursements,
    adjustments: 0,
    gross,
    deductions_total: deductionsTotal,
    net,
  };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
