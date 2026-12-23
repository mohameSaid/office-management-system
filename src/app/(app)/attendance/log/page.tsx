import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Badge, EmptyState, TableWrap, Input, Select } from "@/components/ui";
import { Clock } from "lucide-react";

export default async function AttendanceLogPage({
  searchParams,
}: {
  searchParams: Promise<{ date_from?: string; date_to?: string; status?: string }>;
}) {
  await requirePermission("attendance.view_all", "attendance.view_team");
  const [params, t, locale] = await Promise.all([searchParams, getTranslations("attendance"), getLocale()]);
  const supabase = await createClient();

  const today = new Date().toISOString().slice(0, 10);
  const dateFrom = params.date_from || today;
  const dateTo = params.date_to || today;

  let query = supabase
    .from("attendance_records")
    .select(`
      id, date, check_in, check_out, status, late_minutes, early_leave_minutes, overtime_minutes, notes, source,
      employee:employees(employee_code, profiles:profiles(full_name_ar, full_name_en))
    `)
    .gte("date", dateFrom)
    .lte("date", dateTo)
    .order("date", { ascending: false })
    .limit(200);

  if (params.status && params.status !== "all") {
    query = query.eq("status", params.status);
  }

  const { data: records } = await query;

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
          <label className="mb-1 block text-xs font-medium text-slate-500">{locale === "ar" ? "من" : "From"}</label>
          <Input type="date" name="date_from" defaultValue={dateFrom} dir="ltr" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">{locale === "ar" ? "إلى" : "To"}</label>
          <Input type="date" name="date_to" defaultValue={dateTo} dir="ltr" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">{t("status")}</label>
          <Select name="status" defaultValue={params.status ?? "all"}>
            <option value="all">{locale === "ar" ? "الكل" : "All"}</option>
            {["present", "absent", "late", "half_day", "remote"].map((s) => (
              <option key={s} value={s}>{t(`statuses.${s}`)}</option>
            ))}
          </Select>
        </div>
        <button type="submit" className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700">
          {locale === "ar" ? "تصفية" : "Filter"}
        </button>
      </form>

      {!records || records.length === 0 ? (
        <EmptyState icon={Clock} title={locale === "ar" ? "لا توجد سجلات" : "No records"} />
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => {
                const emp = r.employee as unknown as { employee_code: string; profiles: { full_name_ar: string; full_name_en: string | null } } | null;
                const name = emp?.profiles ? (locale === "ar" ? emp.profiles.full_name_ar : emp.profiles.full_name_en || emp.profiles.full_name_ar) : "-";
                return (
                  <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{r.date}</td>
                    <td className="px-4 py-3 text-slate-600">{name}</td>
                    <td className="px-4 py-3 text-slate-600">{r.check_in ? new Date(r.check_in).toLocaleTimeString() : "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{r.check_out ? new Date(r.check_out).toLocaleTimeString() : "-"}</td>
                    <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{t(`statuses.${r.status}`)}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{r.late_minutes > 0 ? r.late_minutes : "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{r.overtime_minutes > 0 ? r.overtime_minutes : "-"}</td>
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
