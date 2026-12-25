import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOfficeTimezone, getSettingAt } from "@/lib/settings/get-setting";
import { fetchAll } from "@/lib/supabase/query";
import { addDays, isIsoDate, todayInTz, weekdayOf, zonedToUtc } from "@/lib/time";

export const dynamic = "force-dynamic";

function authorized(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Copies setting versions that became effective into the base settings table. */
async function applyScheduledSettings() {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data: pending } = await admin
    .from("setting_versions")
    .select("id, setting_key, value")
    .lte("effective_from", now)
    .is("effective_to", null)
    .order("effective_from");

  let applied = 0;
  for (const sv of pending ?? []) {
    const { data: current } = await admin.from("settings").select("value").eq("key", sv.setting_key).single();
    if (current && JSON.stringify(current.value) !== JSON.stringify(sv.value)) {
      await admin.from("settings").update({ value: sv.value, updated_at: now }).eq("key", sv.setting_key);
      applied++;
    }
    await admin.from("setting_versions").update({ effective_to: now }).eq("id", sv.id);
  }
  if (applied > 0) revalidateTag("settings");
  return { applied, checked: pending?.length ?? 0 };
}

/**
 * Marks active employees absent on a past working day when they have no
 * attendance record and no approved leave covering it. Idempotent.
 */
async function markAbsences(date: string) {
  const admin = createAdminClient();
  const tz = await getOfficeTimezone();
  const workingDays = await getSettingAt<number[]>("attendance.working_days", zonedToUtc(date, "12:00", tz), [0, 1, 2, 3, 4]);
  if (!(Array.isArray(workingDays) ? workingDays : [0, 1, 2, 3, 4]).includes(weekdayOf(date))) {
    return { date, skipped: "not_a_working_day", marked: 0 };
  }

  const [employees, records, leaves] = await Promise.all([
    fetchAll<{ id: string; hire_date: string | null; termination_date: string | null }>(
      (from, to) => admin.from("employees").select("id, hire_date, termination_date").eq("status", "active").order("id").range(from, to),
      "cron.employees",
    ),
    fetchAll<{ employee_id: string }>(
      (from, to) => admin.from("attendance_records").select("employee_id").eq("date", date).order("id").range(from, to),
      "cron.attendance",
    ),
    fetchAll<{ employee_id: string }>(
      (from, to) =>
        admin.from("leave_requests").select("employee_id").eq("status", "approved").lte("start_date", date).gte("end_date", date).order("id").range(from, to),
      "cron.leaves",
    ),
  ]);
  const covered = new Set([...records.map((r) => r.employee_id), ...leaves.map((l) => l.employee_id)]);
  const rows = employees
    .filter((e) => (!e.hire_date || e.hire_date <= date) && (!e.termination_date || e.termination_date >= date) && !covered.has(e.id))
    .map((e) => ({ employee_id: e.id, date, status: "absent", source: "system", notes: "auto: no check-in" }));

  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from("attendance_records").upsert(rows.slice(i, i + 500), { onConflict: "employee_id,date", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  return { date, marked: rows.length };
}

/**
 * Daily job. Call once a day after midnight office time with
 * `Authorization: Bearer $CRON_SECRET`. `?date=YYYY-MM-DD` re-runs the
 * absence job for an earlier day (never today or the future).
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const settings = await applyScheduledSettings();
    const today = todayInTz(await getOfficeTimezone());
    const requested = req.nextUrl.searchParams.get("date");
    const date = requested && isIsoDate(requested) && requested < today ? requested : addDays(today, -1);
    const absences = await markAbsences(date);
    return NextResponse.json({ ok: true, settings, absences });
  } catch (e) {
    console.error("[cron] failed", e);
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
}
