import "server-only";
import { getSetting } from "@/lib/settings/get-setting";

const truthy = (v: unknown) => v === true || v === "true";

/** Check-in proof rules from settings (attendance.require_photo / require_gps / allow_remote). */
export async function getCheckInRules() {
  const [requirePhoto, requireGps, allowRemote, maxMb] = await Promise.all([
    getSetting<boolean>("attendance.require_photo", false),
    getSetting<boolean>("attendance.require_gps", false),
    getSetting<boolean>("attendance.allow_remote", false),
    getSetting<number>("general.attachment_max_mb", 10),
  ]);
  return { requirePhoto: truthy(requirePhoto), requireGps: truthy(requireGps), allowRemote: truthy(allowRemote), maxMb: Number(maxMb) || 10 };
}
