import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getOfficeTimezone, getSetting } from "@/lib/settings/get-setting";
import { fetchAll } from "@/lib/supabase/query";
import { todayInTz, weekdayOf } from "@/lib/time";
import { one } from "@/lib/utils";

export type TodayStatus = "present" | "late" | "remote" | "half_day" | "absent" | "on_leave" | "not_checked_in" | "day_off";

export type DepartmentMember = {
  id: string;
  employee_code: string;
  job_title: string | null;
  department_id: string;
  profile: { full_name_ar: string; full_name_en: string | null } | null;
  today: TodayStatus;
  check_in: string | null;
  late_minutes: number;
};

export type DepartmentKpis = {
  headcount: number;
  present: number;
  late: number;
  onLeave: number;
  notCheckedIn: number;
  pendingApprovals: number;
};

const emptyKpis = (): DepartmentKpis => ({ headcount: 0, present: 0, late: 0, onLeave: 0, notCheckedIn: 0, pendingApprovals: 0 });

/**
 * Today's picture for one or more departments. Reads through the caller's
 * session (RLS): HR/Admin see any department, a department manager only the
 * members of the departments they manage. Filters by department through
 * inner joins, so large departments don't blow up the URL with id lists.
 */
export async function getDepartmentStats(departmentIds: string[]): Promise<{
  today: string;
  members: DepartmentMember[];
  byDepartment: Map<string, DepartmentKpis>;
  total: DepartmentKpis;
}> {
  const byDepartment = new Map<string, DepartmentKpis>(departmentIds.map((id) => [id, emptyKpis()]));
  const [tz, workingDays, supabase] = await Promise.all([
    getOfficeTimezone(),
    getSetting<number[]>("attendance.working_days", [0, 1, 2, 3, 4]),
    createClient(),
  ]);
  const today = todayInTz(tz);
  if (departmentIds.length === 0) return { today, members: [], byDepartment, total: emptyKpis() };
  const isWorkingDay = (Array.isArray(workingDays) ? workingDays : [0, 1, 2, 3, 4]).includes(weekdayOf(today));

  type Emp = { id: string; employee_code: string; job_title: string | null; department_id: string; profile: unknown };
  const [employees, attendance, leaves, pending] = await Promise.all([
    fetchAll<Emp>(
      (from, to) =>
        supabase
          .from("employees")
          .select("id, employee_code, job_title, department_id, profile:profiles(full_name_ar, full_name_en)")
          .in("department_id", departmentIds)
          .neq("status", "terminated")
          .order("employee_code")
          .range(from, to),
      "department.members",
    ),
    fetchAll<{ employee_id: string; status: string; check_in: string | null; late_minutes: number | null }>(
      (from, to) =>
        supabase
          .from("attendance_records")
          .select("employee_id, status, check_in, late_minutes, employee:employees!inner(department_id)")
          .eq("date", today)
          .in("employee.department_id", departmentIds)
          .order("id")
          .range(from, to),
      "department.attendance",
    ),
    fetchAll<{ employee_id: string }>(
      (from, to) =>
        supabase
          .from("leave_requests")
          .select("employee_id, employee:employees!leave_requests_employee_id_fkey!inner(department_id)")
          .eq("status", "approved")
          .lte("start_date", today)
          .gte("end_date", today)
          .in("employee.department_id", departmentIds)
          .order("id")
          .range(from, to),
      "department.leaves",
    ),
    fetchAll<{ requester: unknown }>(
      (from, to) =>
        supabase
          .from("approval_requests")
          .select("requester:employees!approval_requests_requester_id_fkey!inner(department_id)")
          .eq("status", "pending")
          .in("requester.department_id", departmentIds)
          .order("id")
          .range(from, to),
      "department.approvals",
    ),
  ]);

  const attendanceOf = new Map(attendance.map((a) => [a.employee_id, a]));
  const onLeave = new Set(leaves.map((l) => l.employee_id));

  const members: DepartmentMember[] = employees.map((e) => {
    const rec = attendanceOf.get(e.id);
    let status: TodayStatus;
    if (rec && ["present", "late", "remote", "half_day", "absent"].includes(rec.status)) status = rec.status as TodayStatus;
    else if (onLeave.has(e.id)) status = "on_leave";
    else status = isWorkingDay ? "not_checked_in" : "day_off";
    return {
      id: e.id,
      employee_code: e.employee_code,
      job_title: e.job_title,
      department_id: e.department_id,
      profile: one(e.profile as DepartmentMember["profile"] | DepartmentMember["profile"][]),
      today: status,
      check_in: rec?.check_in ?? null,
      late_minutes: Number(rec?.late_minutes ?? 0),
    };
  });

  for (const m of members) {
    const k = byDepartment.get(m.department_id);
    if (!k) continue;
    k.headcount++;
    if (m.today === "present" || m.today === "remote" || m.today === "half_day") k.present++;
    if (m.today === "late") {
      k.present++;
      k.late++;
    }
    if (m.today === "on_leave") k.onLeave++;
    if (m.today === "not_checked_in") k.notCheckedIn++;
  }
  for (const p of pending) {
    const dept = one(p.requester as { department_id: string } | { department_id: string }[] | null)?.department_id;
    const k = dept ? byDepartment.get(dept) : undefined;
    if (k) k.pendingApprovals++;
  }

  const total = emptyKpis();
  for (const k of byDepartment.values()) {
    total.headcount += k.headcount;
    total.present += k.present;
    total.late += k.late;
    total.onLeave += k.onLeave;
    total.notCheckedIn += k.notCheckedIn;
    total.pendingApprovals += k.pendingApprovals;
  }
  return { today, members, byDepartment, total };
}
