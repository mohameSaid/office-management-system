import { dateInTz, zonedToUtc } from "@/lib/time";

export type AttendanceSettings = {
  start_time: string;
  end_time: string;
  grace_minutes: number;
  max_late_minutes: number;
};

/**
 * Late / early-leave / overtime minutes for one day.
 * The scheduled start and end are wall-clock times in the office time zone (`tz`),
 * on the office-local calendar date of the check-in.
 */
export function calculateAttendance(
  checkIn: Date,
  checkOut: Date | null,
  settings: AttendanceSettings,
  tz: string,
): { late_minutes: number; early_leave_minutes: number; overtime_minutes: number; status: string } {
  const day = dateInTz(checkIn, tz);
  const scheduledStart = zonedToUtc(day, settings.start_time, tz);
  const scheduledEnd = zonedToUtc(day, settings.end_time, tz);

  const rawLateMinutes = Math.floor(Math.max(0, checkIn.getTime() - scheduledStart.getTime()) / 60000);
  const late_minutes = rawLateMinutes > settings.grace_minutes ? rawLateMinutes : 0;

  let early_leave_minutes = 0;
  let overtime_minutes = 0;
  if (checkOut) {
    early_leave_minutes = Math.floor(Math.max(0, scheduledEnd.getTime() - checkOut.getTime()) / 60000);
    overtime_minutes = Math.floor(Math.max(0, checkOut.getTime() - scheduledEnd.getTime()) / 60000);
  }

  let status = "present";
  if (late_minutes > 0 && late_minutes <= settings.max_late_minutes) status = "late";
  else if (late_minutes > settings.max_late_minutes) status = "absent";

  return { late_minutes, early_leave_minutes, overtime_minutes, status };
}
