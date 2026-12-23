import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

type Entry = {
  actorId?: string | null;
  actorUsername?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
};

/** App-level audit entry for events DB triggers cannot see (login, password reset, exports...). */
export async function logAudit(e: Entry) {
  const h = await headers();
  const admin = createAdminClient();
  const { error } = await admin.from("audit_logs").insert({
    actor_id: e.actorId ?? null,
    actor_username: e.actorUsername ?? null,
    action: e.action,
    entity_type: e.entityType,
    entity_id: e.entityId ?? null,
    old_values: e.oldValues ?? null,
    new_values: e.newValues ?? null,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    user_agent: h.get("user-agent"),
  });
  if (error) console.error("Audit log insert failed:", error.message);
}
