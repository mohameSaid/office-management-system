export type AttendanceSettings = {
  start_time: string;
  end_time: string;
  grace_minutes: number;
  max_late_minutes: number;
};

export function calculateAttendance(
  checkIn: Date,
  checkOut: Date | null,
  settings: AttendanceSettings,
): { late_minutes: number; early_leave_minutes: number; overtime_minutes: number; status: string } {
  const [startH, startM] = settings.start_time.split(":").map(Number);
  const [endH, endM] = settings.end_time.split(":").map(Number);

  const scheduledStart = new Date(checkIn);
  scheduledStart.setHours(startH, startM, 0, 0);

  const scheduledEnd = new Date(checkIn);
  scheduledEnd.setHours(endH, endM, 0, 0);

  const lateMs = Math.max(0, checkIn.getTime() - scheduledStart.getTime());
  const rawLateMinutes = Math.floor(lateMs / 60000);
  const late_minutes = rawLateMinutes > settings.grace_minutes ? rawLateMinutes : 0;

  let early_leave_minutes = 0;
  let overtime_minutes = 0;

  if (checkOut) {
    const earlyMs = Math.max(0, scheduledEnd.getTime() - checkOut.getTime());
    early_leave_minutes = Math.floor(earlyMs / 60000);

    const overtimeMs = Math.max(0, checkOut.getTime() - scheduledEnd.getTime());
    overtime_minutes = Math.floor(overtimeMs / 60000);
  }

  let status = "present";
  if (late_minutes > 0 && late_minutes <= settings.max_late_minutes) {
    status = "late";
  } else if (late_minutes > settings.max_late_minutes) {
    status = "absent";
  }

  return { late_minutes, early_leave_minutes, overtime_minutes, status };
}
