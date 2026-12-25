"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/session";

export async function markAsRead(formData: FormData) {
  const user = await requireUser();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;

  const admin = createAdminClient();
  await admin.from("notifications").update({ is_read: true }).eq("id", id.data).eq("user_id", user.id);
  revalidatePath("/", "layout");
}

/** Mark a notification read, then follow its link (internal paths only). */
export async function openNotification(formData: FormData) {
  const user = await requireUser();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;

  const admin = createAdminClient();
  const { data } = await admin
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id.data)
    .eq("user_id", user.id)
    .select("link")
    .maybeSingle();
  revalidatePath("/", "layout");
  const link = data?.link;
  if (link && link.startsWith("/") && !link.startsWith("//")) redirect(link);
}

export async function markAllRead() {
  const user = await requireUser();
  const admin = createAdminClient();
  await admin.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
  revalidatePath("/", "layout");
}
