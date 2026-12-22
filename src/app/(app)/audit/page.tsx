import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { Badge, PageHeader, TableWrap } from "@/components/ui";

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

  return (
    <>
      <PageHeader title={t("title")} />
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <span className="text-slate-500">{t("filter")}:</span>
        <Link href="/audit" className={!entity ? "font-bold" : "text-indigo-600"}>{t("all")}</Link>
        {ENTITIES.map((e) => (
          <Link key={e} href={`/audit?entity=${e}`} className={entity === e ? "font-bold" : "text-indigo-600"}>{e}</Link>
        ))}
      </div>
      <TableWrap>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {[t("when"), t("who"), t("action"), t("entity"), t("details")].map((h) => (
                <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, PAGE).map((r) => (
              <tr key={r.id} className="border-t border-slate-100 align-top">
                <td className="whitespace-nowrap px-3 py-2" dir="ltr">{new Date(r.created_at).toLocaleString()}</td>
                <td className="px-3 py-2" dir="ltr">{r.actor_username ?? "system"}</td>
                <td className="px-3 py-2"><Badge>{r.action}</Badge></td>
                <td className="px-3 py-2" dir="ltr">{r.entity_type}{r.entity_id ? ` · ${String(r.entity_id).slice(0, 8)}` : ""}</td>
                <td className="px-3 py-2">
                  {(r.diff || r.new_values) && (
                    <details>
                      <summary className="cursor-pointer text-xs text-indigo-600">{t("details")}</summary>
                      <pre className="mt-1 max-w-md overflow-x-auto rounded bg-slate-50 p-2 text-xs" dir="ltr">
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
      <div className="mt-3 flex gap-3 text-sm">
        {page > 1 && <Link href={`/audit${qs(page - 1)}`} className="text-indigo-600">← </Link>}
        {hasNext && <Link href={`/audit${qs(page + 1)}`} className="text-indigo-600"> →</Link>}
      </div>
    </>
  );
}
