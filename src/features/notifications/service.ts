import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function notify(params: {
  userId: string;
  type: string;
  titleAr: string;
  titleEn: string;
  bodyAr?: string;
  bodyEn?: string;
  link?: string;
}) {
  const admin = createAdminClient();
  await admin.from("notifications").insert({
    user_id: params.userId,
    type: params.type,
    title_ar: params.titleAr,
    title_en: params.titleEn,
    body_ar: params.bodyAr ?? null,
    body_en: params.bodyEn ?? null,
    link: params.link ?? null,
  });
}

export async function notifyByEmployeeId(params: {
  employeeId: string;
  type: string;
  titleAr: string;
  titleEn: string;
  bodyAr?: string;
  bodyEn?: string;
  link?: string;
}) {
  const admin = createAdminClient();
  const { data: emp } = await admin.from("employees").select("profile_id").eq("id", params.employeeId).single();
  if (!emp) return;
  await notify({ ...params, userId: emp.profile_id });
}

/** Notify many employees at once (2 queries total). Never throws: notifications must not break the caller. */
export async function notifyEmployees(
  employeeIds: string[],
  params: { type: string; titleAr: string; titleEn: string; bodyAr?: string; bodyEn?: string; link?: string },
) {
  const ids = [...new Set(employeeIds)].filter(Boolean);
  if (ids.length === 0) return;
  try {
    const admin = createAdminClient();
    const { data: emps } = await admin.from("employees").select("profile_id").in("id", ids);
    const rows = (emps ?? []).map((e) => ({
      user_id: e.profile_id,
      type: params.type,
      title_ar: params.titleAr,
      title_en: params.titleEn,
      body_ar: params.bodyAr ?? null,
      body_en: params.bodyEn ?? null,
      link: params.link ?? null,
    }));
    if (rows.length > 0) await admin.from("notifications").insert(rows);
  } catch (e) {
    console.error("notifyEmployees failed:", e);
  }
}
