import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(req: NextRequest) {
  const secret = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!secret || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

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
    const { data: current } = await admin
      .from("settings")
      .select("value")
      .eq("key", sv.setting_key)
      .single();

    if (current && JSON.stringify(current.value) !== JSON.stringify(sv.value)) {
      await admin
        .from("settings")
        .update({ value: sv.value, updated_at: now })
        .eq("key", sv.setting_key);
      applied++;
    }

    await admin
      .from("setting_versions")
      .update({ effective_to: now })
      .eq("id", sv.id);
  }

  return NextResponse.json({ ok: true, applied, checked: pending?.length ?? 0 });
}
