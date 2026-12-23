import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Card, Badge, EmptyState, TableWrap, StatCard } from "@/components/ui";
import { Clock } from "lucide-react";
import { CheckInOutForm } from "./checkin-form";

export default async function AttendancePage() {
  const actor = await requirePermission("attendance.checkin", "attendance.view_own");
  const [t, locale] = await Promise.all([getTranslations("attendance"), getLocale()]);
  const supabase = await createClient();

  const { data: employee } = await supabase
    .from("employees")
    .select("id")
    .eq("profile_id", actor.id)
    .maybeSingle();

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 7) + "-01";

  let todayRecord = null;
  let monthRecords: { date: string; check_in: string | null; check_out: string | null; status: string; late_minutes: number; overtime_minutes: number }[] = [];

  if (employee) {
    const { data: tr } = await supabase
      .from("attendance_records")
      .select("id, check_in, check_out, status, late_minutes")
      .eq("employee_id", employee.id)
      .eq("date", today)
      .maybeSingle();
    todayRecord = tr;

    const { data: mr } = await supabase
      .from("attendance_records")
      .select("date, check_in, check_out, status, late_minutes, overtime_minutes")
      .eq("employee_id", employee.id)
      .gte("date", monthStart)
      .order("date", { ascending: false });
    monthRecords = mr ?? [];
  }

  const totalPresent = monthRecords.filter((r) => ["present", "late", "remote"].includes(r.status)).length;
  const totalAbsent = monthRecords.filter((r) => r.status === "absent").length;
  const totalLate = monthRecords.filter((r) => r.status === "late").length;
  const totalOvertime = monthRecords.reduce((sum, r) => sum + r.overtime_minutes, 0);

  const statusTone = (s: string) => {
    if (s === "present" || s === "remote") return "green" as const;
    if (s === "late") return "amber" as const;
    if (s === "absent") return "red" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("title")} />

      <Card className="mb-6 max-w-md">
        <h3 className="mb-3 font-semibold text-slate-900">{t("today")}</h3>
        {todayRecord ? (
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <Badge tone={statusTone(todayRecord.status)}>{t(`statuses.${todayRecord.status}`)}</Badge>
            </div>
            <p className="text-slate-600">
              {t("checkedInAt")}: {todayRecord.check_in ? new Date(todayRecord.check_in).toLocaleTimeString() : "-"}
            </p>
            {!todayRecord.check_out && <CheckInOutForm mode="out" />}
            {todayRecord.check_out && (
              <p className="text-slate-600">
                {t("checkOutTime")}: {new Date(todayRecord.check_out).toLocaleTimeString()}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">{t("notCheckedIn")}</p>
            <CheckInOutForm mode="in" />
          </div>
        )}
      </Card>

      <h3 className="mb-3 text-lg font-semibold text-slate-900">{t("thisMonth")}</h3>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t("totalPresent")} value={totalPresent} tone="green" />
        <StatCard label={t("totalAbsent")} value={totalAbsent} tone="red" />
        <StatCard label={t("totalLate")} value={totalLate} tone="amber" />
        <StatCard label={t("totalOvertime")} value={`${totalOvertime}m`} tone="blue" />
      </div>

      {monthRecords.length === 0 ? (
        <EmptyState icon={Clock} title={t("noRecords")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("checkInTime")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("checkOutTime")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("status")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("lateMinutes")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthRecords.map((r) => (
                <tr key={r.date} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{r.date}</td>
                  <td className="px-4 py-3 text-slate-600">{r.check_in ? new Date(r.check_in).toLocaleTimeString() : "-"}</td>
                  <td className="px-4 py-3 text-slate-600">{r.check_out ? new Date(r.check_out).toLocaleTimeString() : "-"}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{t(`statuses.${r.status}`)}</Badge></td>
                  <td className="px-4 py-3 text-slate-600">{r.late_minutes > 0 ? r.late_minutes : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
