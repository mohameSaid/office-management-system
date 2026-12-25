import "server-only";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_TIMEZONE, isValidTimeZone } from "@/lib/time";

/** Resolve a setting as of a point in time: newest effective version, else the base value. */
export async function getSettingAt<T>(key: string, at: Date, fallback: T): Promise<T> {
  const admin = createAdminClient();
  const { data: version } = await admin
    .from("setting_versions")
    .select("value")
    .eq("setting_key", key)
    .lte("effective_from", at.toISOString())
    .order("effective_from", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (version) return version.value as T;
  const { data: base } = await admin.from("settings").select("value").eq("key", key).maybeSingle();
  return (base?.value ?? fallback) as T;
}

/** Current value, cached for 60s and invalidated with revalidateTag("settings") on change. */
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const read = unstable_cache(async () => getSettingAt<T | null>(key, new Date(), null), ["setting", key], {
    tags: ["settings"],
    revalidate: 60,
  });
  return ((await read()) ?? fallback) as T;
}

/** Office time zone from settings (general.timezone), validated. */
export async function getOfficeTimezone(): Promise<string> {
  const tz = await getSetting<string>("general.timezone", DEFAULT_TIMEZONE);
  return isValidTimeZone(tz) ? tz : DEFAULT_TIMEZONE;
}
