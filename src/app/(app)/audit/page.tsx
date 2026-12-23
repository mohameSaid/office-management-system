import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { Badge, PageHeader, TableWrap } from "@/components/ui";
import { cn } from "@/lib/utils";

const PAGE = 50;
const ENTITIES = ["auth", "profiles", "employees", "roles", "role_permissions", "settings", "setting_versions", "salary_history", "departments"];

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string; entity?: string }> }) {
  await requirePermission("audit.view");
  const [sp, t] = await Promise.all([searchParams, getTranslations("audit")]);
  const page = Math.max(1, Number(sp.page) || 1);
  const entity = ENTITIES.includes(sp.entity ?? "") ? sp.entity : undefined;

  const supabase = await createClient();
  let q = supabase
    .from("audit_logs")
    .select("id, created_at, actor_username, action, entity_type, entity_id, diff, new_values, ip")
    .order("id", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE);
  if (entity) q = q.eq("entity_type", entity);
  const { data } = await q;
  const rows = data ?? [];
  const hasNext = rows.length > PAGE;
  const qs = (p: number) => `?page=${p}${entity ? `&entity=${entity}` : ""}`;

  const actionTone = (a: string) => {
    if (a === "create") return "green" as const;
    if (a === "delete") return "red" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("title")} />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500">{t("filter")}:</span>
        <Link
          href="/audit"
          className={cn(
            "rounded-full px-3 py-1 text-sm font-medium transition-colors",
            !entity ? "bg-primary-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200",
          )}
        >
          {t("all")}
        </Link>
        {ENTITIES.map((e) => (
          <Link
            key={e}
            href={`/audit?entity=${e}`}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium transition-colors",
              entity === e ? "bg-primary-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200",
            )}
          >
            {e}
          </Link>
        ))}
      </div>

      <TableWrap>
        <table className="w-full text-sm">
          <thead className="bg-slate-50/80">
            <tr>
              {[t("when"), t("who"), t("action"), t("entity"), t("details")].map((h) => (
                <th key={h} className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, PAGE).map((r) => (
              <tr key={r.id} className="align-top transition-colors hover:bg-slate-50/50">
                <td className="whitespace-nowrap px-4 py-3 text-slate-400" dir="ltr">{new Date(r.created_at).toLocaleString()}</td>
                <td className="px-4 py-3 font-medium" dir="ltr">{r.actor_username ?? "system"}</td>
                <td className="px-4 py-3"><Badge tone={actionTone(r.action)}>{r.action}</Badge></td>
                <td className="px-4 py-3 text-slate-600" dir="ltr">{r.entity_type}{r.entity_id ? ` · ${String(r.entity_id).slice(0, 8)}` : ""}</td>
                <td className="px-4 py-3">
                  {(r.diff || r.new_values) && (
                    <details>
                      <summary className="cursor-pointer text-xs font-medium text-primary-600">{t("details")}</summary>
                      <pre className="mt-2 max-w-md overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700" dir="ltr">
                        {JSON.stringify(r.diff ?? r.new_values, null, 2)}
                      </pre>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>

      <div className="mt-4 flex gap-3 text-sm">
        {page > 1 && (
          <Link href={`/audit${qs(page - 1)}`} className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 transition-colors hover:bg-slate-50">
            ←
          </Link>
        )}
        {hasNext && (
          <Link href={`/audit${qs(page + 1)}`} className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 transition-colors hover:bg-slate-50">
            →
          </Link>
        )}
      </div>
    </>
  );
}
