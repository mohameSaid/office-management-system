"use server";

import { redirect } from "next/navigation";
import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { SETTING_FIELDS, parseField } from "./fields";

export async function saveSettings(formData: FormData) {
  const actor = await requirePermission("settings.update");
  // Session-bound client on purpose: RLS applies and DB audit triggers record the actor.
  const supabase = await createClient();

  const effectiveRaw = String(formData.get("effective_from") ?? "").trim();
  const effective = effectiveRaw ? new Date(effectiveRaw) : new Date();
  if (Number.isNaN(effective.getTime())) redirect("/settings?error=invalid&field=effective_from");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300) || null;
  const applyNow = effective.getTime() <= Date.now();

  const { data: rows } = await supabase
    .from("settings")
    .select("key, value")
    .in("key", SETTING_FIELDS.map((f) => f.key));
  const current = new Map<string, unknown>((rows ?? []).map((r) => [r.key as string, r.value]));

  for (const f of SETTING_FIELDS) {
    const next = parseField(f, formData);
    if (next === undefined) redirect(`/settings?error=invalid&field=${encodeURIComponent(f.key)}`);
    if (JSON.stringify(next) === JSON.stringify(current.get(f.key))) continue;

    const { error: vErr } = await supabase.from("setting_versions").insert({
      setting_key: f.key,
      value: next,
      effective_from: effective.toISOString(),
      reason,
      created_by: actor.id,
    });
    if (vErr) redirect("/settings?error=generic");

    if (applyNow) {
      await supabase
        .from("settings")
        .update({ value: next, updated_by: actor.id, updated_at: new Date().toISOString() })
        .eq("key", f.key);
    }
  }

  revalidateTag("settings");
  redirect("/settings?saved=1");
}
