import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyEmployeeId, getMyPermissions, requirePermission } from "@/lib/auth/session";
import { localName } from "@/lib/utils";
import { cancelLeave } from "@/features/leaves/actions";
import { CancelRequestButton } from "@/components/cancel-request-button";
import { must } from "@/lib/supabase/query";
import { NoEmployeeNotice } from "@/components/no-employee-notice";
import { PageHeader, Badge, EmptyState, TableWrap } from "@/components/ui";
import { CalendarDays } from "lucide-react";
import { LeaveRequestForm } from "./leave-request-form";

export default async function LeavesPage() {
  await requirePermission("leaves.request", "leaves.view_all", "leaves.view_team");
  const [t, tc, locale, employeeId, permissions, supabase] = await Promise.all([
    getTranslations("leaves"),
    getTranslations("common"),
    getLocale(),
    getMyEmployeeId(),
    getMyPermissions(),
    createClient(),
  ]);
  const canRequest = permissions.includes("leaves.request");

  type Req = { id: string; start_date: string; end_date: string; days: number; status: string; reason: string | null; created_at: string; leave_type: { name_ar: string; name_en: string } | null };
  const [leaveTypes, requests] = await Promise.all([
    supabase.from("leave_types").select("id, name_ar, name_en").eq("is_active", true).order("name_en").then((r) => must(r, "leave types") ?? []),
    employeeId
      ? supabase
          .from("leave_requests")
          .select("id, start_date, end_date, days, status, reason, created_at, leave_type:leave_types(name_ar, name_en)")
          .eq("employee_id", employeeId)
          .order("created_at", { ascending: false })
          .limit(50)
          .then((r) => (must(r, "leave requests") ?? []) as unknown as Req[])
      : Promise.resolve([] as Req[]),
  ]);

  const statusTone = (s: string) => {
    if (s === "approved") return "green" as const;
    if (s === "rejected") return "red" as const;
    if (s === "cancelled") return "slate" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("title")} />
      {!employeeId && <NoEmployeeNotice />}

      {canRequest && employeeId && (
        <div className="mb-6 max-w-xl">
          <LeaveRequestForm leaveTypes={leaveTypes.map((lt) => ({ id: lt.id, name: localName(lt, locale) }))} />
        </div>
      )}

      <h2 className="mb-3 text-lg font-semibold text-slate-900">{t("myLeaves")}</h2>
      {requests.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("noLeaves")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("leaveType")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("startDate")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("endDate")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("days")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{tc("status")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{localName(r.leave_type, locale)}</td>
                  <td className="px-4 py-3 text-slate-600">{r.start_date}</td>
                  <td className="px-4 py-3 text-slate-600">{r.end_date}</td>
                  <td className="px-4 py-3 text-slate-600">{r.days}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{t(`status.${r.status}`)}</Badge></td>
                  <td className="px-4 py-3 text-end">{r.status === "pending" && <CancelRequestButton action={cancelLeave} id={r.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
