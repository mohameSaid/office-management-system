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
