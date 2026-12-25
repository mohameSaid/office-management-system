"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { getCheckInRules } from "./rules";
import { isIsoDate, todayInTz, zonedToUtc } from "@/lib/time";
import { logAudit } from "@/lib/audit";
import { calculateAttendance, type AttendanceSettings } from "./calculate";

export type FormState = { error?: string } | undefined;

async function getAttendanceSettings(): Promise<AttendanceSettings> {
  const admin = createAdminClient();
  const keys = ["attendance.start_time", "attendance.end_time", "attendance.grace_minutes", "attendance.max_late_minutes"];
  const { data } = await admin.from("settings").select("key, value").in("key", keys);
  const map = new Map((data ?? []).map((r) => [r.key, r.value]));
  return {
    start_time: String(map.get("attendance.start_time") ?? "09:00").replace(/"/g, ""),
    end_time: String(map.get("attendance.end_time") ?? "17:00").replace(/"/g, ""),
    grace_minutes: Number(map.get("attendance.grace_minutes") ?? 15),
    max_late_minutes: Number(map.get("attendance.max_late_minutes") ?? 120),
  };
}

const coord = (v: FormDataEntryValue | null, limit: number) => {
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : NaN;
};

export async function checkIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("attendance.checkin");
  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };
  const admin = createAdminClient();

  const [tz, rules, settings] = await Promise.all([getOfficeTimezone(), getCheckInRules(), getAttendanceSettings()]);
  const today = todayInTz(tz);
  const { data: existing } = await admin
    .from("attendance_records")
    .select("id")
    .eq("employee_id", employeeId)
    .eq("date", today)
    .maybeSingle();
  if (existing) return { error: "already_checked_in" };

  // Location (browser geolocation), required when attendance.require_gps is on
  const lat = coord(formData.get("gps_lat"), 90);
  const lng = coord(formData.get("gps_lng"), 180);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return { error: "invalid_input" };
  if (rules.requireGps && (lat === null || lng === null)) return { error: "gps_required" };

  // Photo proof, required when attendance.require_photo is on
  const photo = formData.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (rules.requirePhoto && !hasPhoto) return { error: "photo_required" };
  let photoPath: string | null = null;
  if (hasPhoto) {
    if (!photo.type.startsWith("image/")) return { error: "invalid_input" };
    if (photo.size > rules.maxMb * 1024 * 1024) return { error: "file_too_large" };
    const ext = (photo.type.split("/")[1] || "jpg").replace(/[^a-z0-9]/gi, "").slice(0, 5) || "jpg";
    photoPath = `${employeeId}/${today}-${Date.now()}.${ext}`;
    const { error: upErr } = await admin.storage
      .from("attendance-photos")
      .upload(photoPath, Buffer.from(await photo.arrayBuffer()), { contentType: photo.type, upsert: false });
    if (upErr) {
      console.error("[attendance] photo upload failed", upErr.message);
      return { error: "generic" };
    }
  }

  const now = new Date();
  const calc = calculateAttendance(now, null, settings, tz);
  const remote = rules.allowRemote && formData.get("remote") === "on";

  const { data: created, error } = await admin
    .from("attendance_records")
    .insert({
      employee_id: employeeId,
      date: today,
      check_in: now.toISOString(),
      status: remote && calc.status !== "absent" ? "remote" : calc.status,
      late_minutes: calc.late_minutes,
      source: "self",
      photo_path: photoPath,
      gps_lat: lat,
      gps_lng: lng,
    })
    .select("id")
    .single();
  if (error || !created) {
    if (photoPath) await admin.storage.from("attendance-photos").remove([photoPath]);
    return { error: error?.code === "23505" ? "already_checked_in" : "generic" };
  }

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "attendance_checkin",
    entityType: "attendance_records",
    entityId: created.id,
    newValues: { remote, gps: lat !== null, photo: !!photoPath },
  });
  revalidatePath("/attendance");
  return undefined;
}

export async function checkOut(_prev: FormState, _formData: FormData): Promise<FormState> {
  const actor = await requirePermission("attendance.checkin");
  const employeeId = await getMyEmployeeId();
  if (!employeeId) return { error: "no_employee" };
  const employee = { id: employeeId };
  const admin = createAdminClient();

  const tz = await getOfficeTimezone();
  const today = todayInTz(tz);
  const { data: record } = await admin
    .from("attendance_records")
    .select("id, check_in, status")
    .eq("employee_id", employee.id)
    .eq("date", today)
    .maybeSingle();
  if (!record || !record.check_in) return { error: "not_checked_in" };

  const now = new Date();
  const settings = await getAttendanceSettings();
  const calc = calculateAttendance(new Date(record.check_in), now, settings, tz);

  const { error } = await admin
    .from("attendance_records")
    .update({
      check_out: now.toISOString(),
      early_leave_minutes: calc.early_leave_minutes,
      overtime_minutes: calc.overtime_minutes,
      // Keep a manual "remote" / edited status; otherwise recompute from the times
      ...(record.status === "remote" ? {} : { status: calc.status }),
    })
    .eq("id", record.id)
    .is("check_out", null);
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "attendance_checkout",
    entityType: "attendance_records",
    entityId: record.id,
  });
  revalidatePath("/attendance");
  return undefined;
}

const hhmm = z
  .string()
  .regex(/^\d{2}:\d{2}$/)
  .optional()
  .or(z.literal(""))
  .transform((v) => v || null);

const editSchema = z.object({
  employee_id: z.string().uuid(),
  date: z.string().refine(isIsoDate),
  check_in: hhmm,
  check_out: hhmm,
  status: z.enum(["present", "absent", "late", "half_day", "remote", "holiday", "weekend"]),
  notes: z.string().trim().max(500).optional(),
});

/**
 * Creates or corrects an employee's record for a day (HR). Times are entered as
 * office-local wall-clock times; late / early / overtime minutes are recomputed.
 */
export async function editAttendance(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("attendance.edit");
  const parsed = editSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };
  const d = parsed.data;

  const [tz, settings] = await Promise.all([getOfficeTimezone(), getAttendanceSettings()]);
  const checkIn = d.check_in ? zonedToUtc(d.date, d.check_in, tz) : null;
  const checkOut = d.check_out ? zonedToUtc(d.date, d.check_out, tz) : null;
  if (checkIn && checkOut && checkOut <= checkIn) return { error: "invalid_input" };
  const calc = checkIn ? calculateAttendance(checkIn, checkOut, settings, tz) : { late_minutes: 0, early_leave_minutes: 0, overtime_minutes: 0 };

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("attendance_records")
    .select("id, check_in, check_out, status, notes")
    .eq("employee_id", d.employee_id)
    .eq("date", d.date)
    .maybeSingle();

  const values = {
    employee_id: d.employee_id,
    date: d.date,
    check_in: checkIn?.toISOString() ?? null,
    check_out: checkOut?.toISOString() ?? null,
    status: d.status,
    late_minutes: d.status === "late" || d.status === "present" ? calc.late_minutes : 0,
    early_leave_minutes: calc.early_leave_minutes,
    overtime_minutes: calc.overtime_minutes,
    notes: d.notes || null,
    source: "manual",
  };
  const { data: saved, error } = await admin
    .from("attendance_records")
    .upsert(values, { onConflict: "employee_id,date" })
    .select("id")
    .single();
  if (error || !saved) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: before ? "attendance_edited" : "attendance_recorded",
    entityType: "attendance_records",
    entityId: saved.id,
    oldValues: before ?? null,
    newValues: values,
  });
  revalidatePath("/attendance");
  revalidatePath("/attendance/log");
  return undefined;
}
