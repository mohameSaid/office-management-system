import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { fetchAll } from "@/lib/supabase/query";
import { todayInTz } from "@/lib/time";
import { displayName, localName, one } from "@/lib/utils";
import { Button, PageHeader, EmptyState, TableWrap, Input } from "@/components/ui";
import { DepartmentSelect, isUuid } from "@/components/department-select";
import { CalendarDays } from "lucide-react";
import { AdjustBalanceForm, InitializeBalancesForm } from "./balance-forms";

const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500";

export default async function LeaveBalancesPage({ searchParams }: { searchParams: Promise<{ year?: string; dept?: string }> }) {
  await requirePermission("leaves.request", "leaves.view_all", "leaves.view_team", "leaves.manage_balances");
  const [sp, t, tc, locale, permissions, tz, supabase] = await Promise.all([
    searchParams,
    getTranslations("leaves"),
    getTranslations("common"),
    getLocale(),
    getMyPermissions(),
    getOfficeTimezone(),
    createClient(),
  ]);
  const currentYear = Number(todayInTz(tz).slice(0, 4));
  const y = Number(sp.year);
  const year = Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : currentYear;
  const dept = isUuid(sp.dept) ? sp.dept : null;
  const canManage = permissions.includes("leaves.manage_balances");
  const seesOthers = canManage || permissions.includes("leaves.view_all") || permissions.includes("leaves.view_team");

  type Row = { id: string; employee_id: string; leave_type_id: string; total: number; used: number; adjustment: number; leave_type: unknown; employee: unknown };
  const cols: string = `id, employee_id, leave_type_id, total, used, adjustment, leave_type:leave_types(name_ar, name_en),
    employee:employees${dept ? "!inner" : ""}(employee_code, department_id, profile:profiles(full_name_ar, full_name_en))`;
  const balances = await fetchAll<Row>((from, to) => {
    let q = supabase.from("leave_balances").select(cols).eq("year", year);
    if (dept) q = q.eq("employee.department_id", dept);
    return q.order("employee_id").order("leave_type_id").range(from, to) as unknown as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>;
  }, "leave balances");

  return (
    <>
      <PageHeader title={t("balances")} />

      {canManage && (
        <div className="mb-6 max-w-xl">
          <InitializeBalancesForm year={year} />
        </div>
      )}

      <form className="mb-5 flex flex-wrap items-center gap-3">
        <Input name="year" type="number" min={2020} max={2100} defaultValue={year} className="w-28" dir="ltr" aria-label={t("year")} />
        {seesOthers && <DepartmentSelect value={dept ?? undefined} />}
        <Button type="submit" variant="secondary">{tc("search")}</Button>
      </form>

      {balances.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("noBalances")} description={canManage ? t("noBalancesHint") : undefined} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                {seesOthers && <th className={th}>{tc("employee")}</th>}
                <th className={th}>{t("leaveType")}</th>
                <th className={th}>{t("total")}</th>
                <th className={th}>{t("used")}</th>
                <th className={th}>{t("adjustment")}</th>
                <th className={th}>{t("remaining")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {balances.map((b) => {
                const emp = one(b.employee as { employee_code: string; profile: unknown } | null);
                const remaining = Number(b.total) + Number(b.adjustment) - Number(b.used);
                return (
                  <tr key={b.id} className="transition-colors hover:bg-slate-50/50">
                    {seesOthers && (
                      <td className="px-4 py-3 font-medium">
                        {displayName(one(emp?.profile as { full_name_ar: string; full_name_en: string | null } | null), locale)}
                        <span className="block text-xs text-slate-400" dir="ltr">{emp?.employee_code}</span>
                      </td>
                    )}
                    <td className="px-4 py-3">{localName(one(b.leave_type as { name_ar: string; name_en: string } | null), locale)}</td>
                    <td className="px-4 py-3 text-slate-600">{b.total}</td>
                    <td className="px-4 py-3 text-slate-600">{b.used}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {canManage ? (
                        <AdjustBalanceForm employeeId={b.employee_id} leaveTypeId={b.leave_type_id} year={year} adjustment={Number(b.adjustment)} />
                      ) : (
                        b.adjustment
                      )}
                    </td>
                    <td className={`px-4 py-3 font-semibold ${remaining < 0 ? "text-red-600" : "text-slate-900"}`}>{remaining}</td>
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
