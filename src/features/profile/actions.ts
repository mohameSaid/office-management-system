"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string; ok?: boolean } | undefined;

const schema = z.object({
  preferred_locale: z.enum(["ar", "en"]),
  full_name_ar: z.string().trim().min(2).max(120),
  full_name_en: z.string().trim().max(120).optional().transform((v) => (v ? v : undefined)),
});

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireUser();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "invalid_input" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      preferred_locale: parsed.data.preferred_locale,
      full_name_ar: parsed.data.full_name_ar,
      full_name_en: parsed.data.full_name_en ?? null,
    })
    .eq("id", actor.id);
  if (error) return { error: "generic" };

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    action: "profile_updated",
    entityType: "profiles",
    entityId: actor.id,
    newValues: parsed.data,
  });
  revalidatePath("/profile");
  redirect("/profile?ok=1");
}
