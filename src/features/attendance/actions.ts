"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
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

export async function checkIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("attendance.checkin");
  const admin = createAdminClient();

  const { data: employee } = await admin.from("employees").select("id").eq("profile_id", actor.id).single();
  if (!employee) return { error: "generic" };

  const today = new Date().toISOString().slice(0, 10);
  const { data: existing } = await admin
    .from("attendance_records")
    .select("id")
    .eq("employee_id", employee.id)
    .eq("date", today)
    .maybeSingle();
  if (existing) return { error: "already_checked_in" };

  const now = new Date();
  const settings = await getAttendanceSettings();
  const calc = calculateAttendance(now, null, settings);

  const { error } = await admin.from("attendance_records").insert({
    employee_id: employee.id,
    date: today,
    check_in: now.toISOString(),
    status: calc.status,
    late_minutes: calc.late_minutes,
    source: "self",
  });
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "attendance_checkin",
    entityType: "attendance_records",
    entityId: employee.id,
  });
  revalidatePath("/attendance");
  return undefined;
}

export async function checkOut(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("attendance.checkin");
  const admin = createAdminClient();

  const { data: employee } = await admin.from("employees").select("id").eq("profile_id", actor.id).single();
  if (!employee) return { error: "generic" };

  const today = new Date().toISOString().slice(0, 10);
  const { data: record } = await admin
    .from("attendance_records")
    .select("id, check_in")
    .eq("employee_id", employee.id)
    .eq("date", today)
    .maybeSingle();
  if (!record || !record.check_in) return { error: "not_checked_in" };

  const now = new Date();
  const settings = await getAttendanceSettings();
  const calc = calculateAttendance(new Date(record.check_in), now, settings);

  const { error } = await admin
    .from("attendance_records")
    .update({
      check_out: now.toISOString(),
      early_leave_minutes: calc.early_leave_minutes,
      overtime_minutes: calc.overtime_minutes,
      status: calc.status,
    })
    .eq("id", record.id);
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "attendance_checkout",
    entityType: "attendance_records",
    entityId: employee.id,
  });
  revalidatePath("/attendance");
  return undefined;
}

const editSchema = z.object({
  id: z.string().uuid(),
  check_in: z.string().optional(),
  check_out: z.string().optional(),
  status: z.enum(["present", "absent", "late", "half_day", "remote", "holiday", "weekend"]),
  notes: z.string().max(500).optional(),
});

export async function editAttendance(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requirePermission("attendance.edit");
  const parsed = editSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const admin = createAdminClient();
  const { error } = await admin
    .from("attendance_records")
    .update({
      check_in: parsed.data.check_in || null,
      check_out: parsed.data.check_out || null,
      status: parsed.data.status,
      notes: parsed.data.notes || null,
      source: "manual",
    })
    .eq("id", parsed.data.id);
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "attendance_edited",
    entityType: "attendance_records",
    entityId: parsed.data.id,
  });
  revalidatePath("/attendance");
  return undefined;
}
