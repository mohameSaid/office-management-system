import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { Badge, Button, PageHeader, Select, TableWrap } from "@/components/ui";

const PAGE = 50;
/** Every table with an audit trigger (0001 schema) plus app-level "auth" events. */
const ENTITIES = [
  "auth", "profiles", "employees", "salary_history", "roles", "role_permissions", "user_permission_overrides",
  "settings", "setting_versions", "departments", "employee_documents",
  "approval_workflows", "approval_requests", "approval_actions", "approval_delegations",
  "attendance_records", "leave_types", "leave_balances", "leave_requests", "permission_requests",
  "clients", "client_assignments", "work_proof_entries", "expense_types", "expenses",
  "payroll_periods", "payroll_entries",
];

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string; entity?: string }> }) {
  await requirePermission("audit.view");
  const [sp, t, locale, tz] = await Promise.all([searchParams, getTranslations("audit"), getLocale(), getOfficeTimezone()]);
  const page = Math.max(1, Number(sp.page) || 1);
  const entity = ENTITIES.includes(sp.entity ?? "") ? sp.entity : undefined;

  const supabase = await createClient();
  let q = supabase
    .from("audit_logs")
    .select("id, created_at, actor_username, action, entity_type, entity_id, diff, new_values, ip")
    .order("id", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE);
  if (entity) q = q.eq("entity_type", entity);
  const rows = must(await q, "audit") ?? [];
  const fmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", { dateStyle: "short", timeStyle: "medium", timeZone: tz });
  const hasNext = rows.length > PAGE;
  const qs = (p: number) => `?page=${p}${entity ? `&entity=${entity}` : ""}`;

  const actionTone = (a: string) => {
    if (a === "create" || a === "insert" || a.endsWith("_created")) return "green" as const;
    if (a === "delete" || a.endsWith("_deleted")) return "red" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("title")} />

      <form method="get" className="mb-5 flex flex-wrap items-center gap-2">
        <label htmlFor="entity" className="text-sm text-slate-500">{t("filter")}:</label>
        <Select id="entity" name="entity" defaultValue={entity ?? ""} className="w-64" dir="ltr">
          <option value="">{t("all")}</option>
          {ENTITIES.map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </Select>
        <Button type="submit" variant="secondary" size="sm">{t("apply")}</Button>
      </form>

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
                <td className="whitespace-nowrap px-4 py-3 text-slate-400" dir="ltr">{fmt.format(new Date(r.created_at))}</td>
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
