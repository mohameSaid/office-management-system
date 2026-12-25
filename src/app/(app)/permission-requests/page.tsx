import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyEmployeeId, getMyPermissions, requirePermission } from "@/lib/auth/session";
import { cancelPermissionRequest } from "@/features/permission-requests/actions";
import { CancelRequestButton } from "@/components/cancel-request-button";
import { must } from "@/lib/supabase/query";
import { NoEmployeeNotice } from "@/components/no-employee-notice";
import { PageHeader, Badge, EmptyState, TableWrap } from "@/components/ui";
import { ClockAlert } from "lucide-react";
import { PermissionRequestForm } from "./permission-request-form";

export default async function PermissionRequestsPage() {
  await requirePermission("permissions_requests.request", "permissions_requests.view_all", "permissions_requests.view_team");
  const [t, tc, employeeId, permissions, supabase] = await Promise.all([
    getTranslations("permissionRequests"),
    getTranslations("common"),
    getMyEmployeeId(),
    getMyPermissions(),
    createClient(),
  ]);

  type Req = { id: string; date: string; start_time: string; end_time: string; duration_minutes: number; reason: string; status: string; created_at: string };
  const requests: Req[] = employeeId
    ? (must(
        await supabase
          .from("permission_requests")
          .select("id, date, start_time, end_time, duration_minutes, reason, status, created_at")
          .eq("employee_id", employeeId)
          .order("created_at", { ascending: false })
          .limit(50),
        "permission requests",
      ) ?? [])
    : [];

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

      {employeeId && permissions.includes("permissions_requests.request") && (
        <div className="mb-6 max-w-xl">
          <PermissionRequestForm />
        </div>
      )}

      {requests.length === 0 ? (
        <EmptyState icon={ClockAlert} title={t("noRequests")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("startTime")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("endTime")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("duration")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("reason")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{tc("status")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{r.date}</td>
                  <td className="px-4 py-3 text-slate-600" dir="ltr">{r.start_time.slice(0, 5)}</td>
                  <td className="px-4 py-3 text-slate-600" dir="ltr">{r.end_time.slice(0, 5)}</td>
                  <td className="px-4 py-3 text-slate-600">{r.duration_minutes}m</td>
                  <td className="px-4 py-3 text-slate-600 max-w-[200px] truncate">{r.reason}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{t(`status.${r.status}`)}</Badge></td>
                  <td className="px-4 py-3 text-end">{r.status === "pending" && <CancelRequestButton action={cancelPermissionRequest} id={r.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
