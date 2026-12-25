import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { must } from "@/lib/supabase/query";
import { isIsoDate, timeInTz, todayInTz } from "@/lib/time";
import { displayName, one } from "@/lib/utils";
import { PageHeader, Badge, Card, EmptyState, TableWrap, Input, Select } from "@/components/ui";
import { AttendanceEditForm } from "./attendance-edit-form";
import { DepartmentSelect, isUuid } from "@/components/department-select";
import { Clock } from "lucide-react";

export default async function AttendanceLogPage({
  searchParams,
}: {
  searchParams: Promise<{ date_from?: string; date_to?: string; status?: string; dept?: string }>;
}) {
  await requirePermission("attendance.view_all", "attendance.view_team");
  const [params, t, locale, tz, permissions, supabase] = await Promise.all([
    searchParams,
    getTranslations("attendance"),
    getLocale(),
    getOfficeTimezone(),
    getMyPermissions(),
    createClient(),
  ]);
  const canEdit = permissions.includes("attendance.edit");

  const today = todayInTz(tz);
  const dateFrom = params.date_from && isIsoDate(params.date_from) ? params.date_from : today;
  const dateTo = params.date_to && isIsoDate(params.date_to) ? params.date_to : today;
  const fmtTime = (iso: string | null) => (iso ? timeInTz(new Date(iso), tz) : "-");
  const dept = isUuid(params.dept) ? params.dept : null;

  let query = supabase
    .from("attendance_records")
    .select(`
      id, employee_id, date, check_in, check_out, status, late_minutes, early_leave_minutes, overtime_minutes, notes, source,
      employee:employees!inner(employee_code, department_id, profile:profiles(full_name_ar, full_name_en))
    `)
    .gte("date", dateFrom)
    .lte("date", dateTo)
    .order("date", { ascending: false })
    .limit(200);

  if (params.status && params.status !== "all") {
    query = query.eq("status", params.status);
  }
  if (dept) query = query.eq("employee.department_id", dept);

  const [records, editableEmployees] = await Promise.all([
    query.then((r) => must(r, "attendance log")),
    canEdit
      ? supabase
          .from("employees")
          .select("id, employee_code, profile:profiles(full_name_ar, full_name_en)")
          .neq("status", "terminated")
          .order("employee_code")
          .then((r) =>
            (r.data ?? []).map((e) => ({
              id: e.id,
              label: `${displayName(one(e.profile as unknown as { full_name_ar: string; full_name_en: string | null } | null), locale)} (${e.employee_code})`,
            })),
          )
      : Promise.resolve([]),
  ]);

  const statusTone = (s: string) => {
    if (s === "present" || s === "remote") return "green" as const;
    if (s === "late") return "amber" as const;
    if (s === "absent") return "red" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("log")} />

      <form className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">{t("from")}</label>
          <Input type="date" name="date_from" defaultValue={dateFrom} dir="ltr" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">{t("to")}</label>
          <Input type="date" name="date_to" defaultValue={dateTo} dir="ltr" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">{t("status")}</label>
          <Select name="status" defaultValue={params.status ?? "all"}>
            <option value="all">{t("allStatuses")}</option>
            {["present", "absent", "late", "half_day", "remote"].map((s) => (
              <option key={s} value={s}>{t(`statuses.${s}`)}</option>
            ))}
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">{t("department")}</label>
          <DepartmentSelect value={dept ?? undefined} />
        </div>
        <button type="submit" className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700">
          {t("filter")}
        </button>
      </form>

      {canEdit && (
        <details className="mb-6 max-w-2xl">
          <summary className="cursor-pointer text-sm font-medium text-primary-600">{t("addRecord")}</summary>
          <Card className="mt-3">
            <AttendanceEditForm employees={editableEmployees} date={dateTo} />
          </Card>
        </details>
      )}

      {!records || records.length === 0 ? (
        <EmptyState icon={Clock} title={t("noRecords")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("employee")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("checkInTime")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("checkOutTime")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("status")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("lateMinutes")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("overtime")}</th>
                {canEdit && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => {
                const emp = one(r.employee as unknown as { employee_code: string; profile: { full_name_ar: string; full_name_en: string | null } | null } | null);
                const name = displayName(one(emp?.profile), locale);
                return (
                  <tr key={r.id} className="align-top transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{r.date}</td>
                    <td className="px-4 py-3 text-slate-600">{name}</td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">{fmtTime(r.check_in)}</td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">{fmtTime(r.check_out)}</td>
                    <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{t(`statuses.${r.status}`)}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{r.late_minutes > 0 ? r.late_minutes : "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{r.overtime_minutes > 0 ? r.overtime_minutes : "-"}</td>
                    {canEdit && (
                      <td className="px-4 py-3">
                        <details>
                          <summary className="cursor-pointer text-sm font-medium text-primary-600">{t("edit")}</summary>
                          <div className="mt-3 w-[30rem] max-w-full">
                            <AttendanceEditForm
                              employeeId={r.employee_id}
                              date={r.date}
                              checkIn={r.check_in ? timeInTz(new Date(r.check_in), tz) : undefined}
                              checkOut={r.check_out ? timeInTz(new Date(r.check_out), tz) : undefined}
                              status={r.status}
                              notes={r.notes}
                            />
                          </div>
                        </details>
                      </td>
                    )}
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
