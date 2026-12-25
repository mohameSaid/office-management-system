import { getLocale, getTranslations } from "next-intl/server";
import { ClockAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { displayName, one } from "@/lib/utils";
import { Badge, Button, EmptyState, PageHeader, Select, TableWrap } from "@/components/ui";
import { DepartmentSelect, isUuid } from "@/components/department-select";

const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500";
const STATUSES = ["pending", "approved", "rejected", "cancelled"];

/** Permission requests of the people the user may see (RLS: team / department / everyone). */
export default async function TeamPermissionRequestsPage({ searchParams }: { searchParams: Promise<{ dept?: string; status?: string }> }) {
  await requirePermission("permissions_requests.view_team", "permissions_requests.view_all");
  const [sp, t, tc, locale, me, supabase] = await Promise.all([
    searchParams,
    getTranslations("permissionRequests"),
    getTranslations("common"),
    getLocale(),
    getMyEmployeeId(),
    createClient(),
  ]);
  const dept = isUuid(sp.dept) ? sp.dept : null;
  const status = STATUSES.includes(sp.status ?? "") ? sp.status! : null;

  let query = supabase
    .from("permission_requests")
    .select(
      "id, date, start_time, end_time, duration_minutes, reason, status, employee:employees!permission_requests_employee_id_fkey!inner(employee_code, department_id, profile:profiles(full_name_ar, full_name_en))",
    )
    .order("date", { ascending: false })
    .limit(200);
  if (me) query = query.neq("employee_id", me);
  if (dept) query = query.eq("employee.department_id", dept);
  if (status) query = query.eq("status", status);
  type Row = { id: string; date: string; start_time: string; end_time: string; duration_minutes: number; reason: string; status: string; employee: unknown };
  const rows = must(await query, "permission_requests.team") as unknown as Row[];

  const tone = (s: string) => (s === "approved" ? ("green" as const) : s === "rejected" ? ("red" as const) : s === "cancelled" ? ("slate" as const) : ("blue" as const));

  return (
    <>
      <PageHeader title={t("teamRequests")} />
      <form className="mb-5 flex flex-wrap items-center gap-3">
        <Select name="status" defaultValue={status ?? ""} className="w-40" aria-label={tc("status")}>
          <option value="">{tc("all")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{t(`status.${s}`)}</option>
          ))}
        </Select>
        <DepartmentSelect value={dept ?? undefined} />
        <Button type="submit" variant="secondary">{tc("search")}</Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState icon={ClockAlert} title={t("noRequests")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className={th}>{tc("employee")}</th>
                <th className={th}>{t("date")}</th>
                <th className={th}>{t("startTime")}</th>
                <th className={th}>{t("endTime")}</th>
                <th className={th}>{t("duration")}</th>
                <th className={th}>{t("reason")}</th>
                <th className={th}>{tc("status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const emp = one(r.employee as { employee_code: string; profile: unknown } | null);
                return (
                  <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">
                      {displayName(one(emp?.profile as { full_name_ar: string; full_name_en: string | null } | null), locale)}
                      <span className="block text-xs text-slate-400" dir="ltr">{emp?.employee_code}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.date}</td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">{r.start_time.slice(0, 5)}</td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">{r.end_time.slice(0, 5)}</td>
                    <td className="px-4 py-3 text-slate-600">{r.duration_minutes}</td>
                    <td className="max-w-xs truncate px-4 py-3 text-slate-600">{r.reason}</td>
                    <td className="px-4 py-3"><Badge tone={tone(r.status)}>{t(`status.${r.status}`)}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
