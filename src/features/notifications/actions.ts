"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/session";

export async function markAsRead(_prev: unknown, formData: FormData) {
  const user = await requireUser();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;

  const admin = createAdminClient();
  await admin.from("notifications").update({ is_read: true }).eq("id", id.data).eq("user_id", user.id);
  revalidatePath("/notifications");
}

export async function markAllRead() {
  const user = await requireUser();
  const admin = createAdminClient();
  await admin.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
  revalidatePath("/notifications");
}
