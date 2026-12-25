import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Users, UserCheck, Clock, CalendarDays, UserX, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, requireUser } from "@/lib/auth/session";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { must } from "@/lib/supabase/query";
import { timeInTz } from "@/lib/time";
import { displayName, localName, one } from "@/lib/utils";
import { getDepartmentStats, type TodayStatus } from "@/features/departments/stats";
import { Badge, Card, EmptyState, PageHeader, StatCard, TableWrap } from "@/components/ui";
import { EditDepartmentForm } from "./edit-department-form";

const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500";

const tone = (s: TodayStatus) =>
  s === "present" || s === "remote" || s === "half_day"
    ? ("green" as const)
    : s === "late"
      ? ("amber" as const)
      : s === "absent" || s === "not_checked_in"
        ? ("red" as const)
        : s === "on_leave"
          ? ("blue" as const)
          : ("slate" as const);

export default async function DepartmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const [{ id }, t, locale, ctx, tz, supabase] = await Promise.all([
    params,
    getTranslations(),
    getLocale(),
    getSessionContext(),
    getOfficeTimezone(),
    createClient(),
  ]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = ctx?.permissions ?? [];
  const isManager = (ctx?.managedDepartmentIds ?? []).includes(id);
  if (!isManager && !perms.includes("employees.view_all") && !perms.includes("employees.update")) redirect("/forbidden");
  const canEdit = perms.includes("employees.update");

  const [deptRes, stats, candidatesRes] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name_ar, name_en, is_active, manager_id, manager:employees!departments_manager_id_fkey(id, employee_code, profile:profiles(full_name_ar, full_name_en))")
      .eq("id", id)
      .maybeSingle(),
    getDepartmentStats([id]),
    canEdit
      ? supabase.from("employees").select("id, employee_code, profile:profiles(full_name_ar, full_name_en)").neq("status", "terminated").order("employee_code")
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const dept = must(deptRes, "department");
  if (!dept) notFound();

  const mgr = one(dept.manager as unknown as { id: string; employee_code: string; profile: unknown } | null);
  const mgrName = mgr ? displayName(one(mgr.profile as { full_name_ar: string; full_name_en: string | null } | null), locale) : null;
  const k = stats.byDepartment.get(id)!;
  const candidates = ((candidatesRes.data ?? []) as { id: string; employee_code: string; profile: unknown }[]).map((e) => ({
    id: e.id,
    label: `${displayName(one(e.profile as { full_name_ar: string; full_name_en: string | null } | null), locale)} (${e.employee_code})`,
  }));

  return (
    <>
      <PageHeader
        title={localName(dept, locale)}
        description={mgrName ? `${t("departments.manager")}: ${mgrName}` : t("departments.noManager")}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label={t("departments.headcount")} value={k.headcount} icon={Users} tone="primary" />
        <StatCard label={t("departments.presentToday")} value={k.present} icon={UserCheck} tone="green" />
        <StatCard label={t("departments.lateToday")} value={k.late} icon={Clock} tone="amber" />
        <StatCard label={t("departments.onLeaveToday")} value={k.onLeave} icon={CalendarDays} tone="blue" />
        <StatCard label={t("departments.notCheckedIn")} value={k.notCheckedIn} icon={UserX} tone="red" />
        <StatCard label={t("departments.pendingApprovals")} value={k.pendingApprovals} icon={CheckCircle2} tone="blue" />
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        {(perms.includes("attendance.view_team") || perms.includes("attendance.view_all")) && (
          <Link href={`/attendance/log?dept=${id}`} className="rounded-full bg-primary-50 px-4 py-2 font-medium text-primary-700 hover:bg-primary-100">
            {t("departments.viewAttendance")}
          </Link>
        )}
        {(perms.includes("leaves.view_team") || perms.includes("leaves.view_all")) && (
          <Link href={`/leaves/team?dept=${id}`} className="rounded-full bg-primary-50 px-4 py-2 font-medium text-primary-700 hover:bg-primary-100">
            {t("departments.viewLeaves")}
          </Link>
        )}
        {perms.includes("approvals.act") && (
          <Link href="/approvals" className="rounded-full bg-primary-50 px-4 py-2 font-medium text-primary-700 hover:bg-primary-100">
            {t("departments.viewApprovals")}
          </Link>
        )}
      </div>

      <h2 className="mb-3 text-lg font-semibold text-slate-900">
        {t("departments.membersToday")} <span className="text-sm font-normal text-slate-500" dir="ltr">{stats.today}</span>
      </h2>
      {stats.members.length === 0 ? (
        <EmptyState icon={Users} title={t("departments.noMembers")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className={th}>{t("employees.code")}</th>
                <th className={th}>{t("employees.name")}</th>
                <th className={th}>{t("employees.jobTitle")}</th>
                <th className={th}>{t("departments.todayStatus")}</th>
                <th className={th}>{t("attendance.checkInTime")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats.members.map((m) => (
                <tr key={m.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3" dir="ltr">
                    {perms.includes("employees.view_all") || perms.includes("employees.view_team") ? (
                      <Link href={`/employees/${m.id}`} className="font-medium text-primary-600 hover:underline">{m.employee_code}</Link>
                    ) : (
                      m.employee_code
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {displayName(m.profile, locale)}
                    {m.id === mgr?.id && (
                      <span className="ms-2">
                        <Badge tone="blue">{t("departments.manager")}</Badge>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{m.job_title ?? "-"}</td>
                  <td className="px-4 py-3">
                    <Badge tone={tone(m.today)} dot>
                      {t(`departments.todayStatuses.${m.today}`)}
                      {m.today === "late" && m.late_minutes > 0 ? ` (${m.late_minutes}m)` : ""}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-600" dir="ltr">{m.check_in ? timeInTz(new Date(m.check_in), tz) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}

      {canEdit && (
        <div id="edit" className="mt-8 max-w-2xl scroll-mt-6">
          <Card title={t("departments.editTitle")}>
            <EditDepartmentForm
              department={{ id: dept.id, name_ar: dept.name_ar, name_en: dept.name_en ?? "", manager_id: dept.manager_id }}
              candidates={candidates}
            />
          </Card>
        </div>
      )}
    </>
  );
}
