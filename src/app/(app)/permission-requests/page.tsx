import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Badge, EmptyState, TableWrap } from "@/components/ui";
import { ClockAlert } from "lucide-react";
import { PermissionRequestForm } from "./permission-request-form";

export default async function PermissionRequestsPage() {
  const actor = await requirePermission("permissions_requests.request", "permissions_requests.view_all");
  const [t, locale] = await Promise.all([getTranslations("permissionRequests"), getLocale()]);
  const supabase = await createClient();

  const { data: employee } = await supabase.from("employees").select("id").eq("profile_id", actor.id).maybeSingle();

  let requests: { id: string; date: string; start_time: string; end_time: string; duration_minutes: number; reason: string; status: string; created_at: string }[] = [];
  if (employee) {
    const { data } = await supabase
      .from("permission_requests")
      .select("id, date, start_time, end_time, duration_minutes, reason, status, created_at")
      .eq("employee_id", employee.id)
      .order("created_at", { ascending: false })
      .limit(50);
    requests = data ?? [];
  }

  const statusTone = (s: string) => {
    if (s === "approved") return "green" as const;
    if (s === "rejected") return "red" as const;
    if (s === "cancelled") return "slate" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("title")} />

      <div className="mb-6 max-w-xl">
        <PermissionRequestForm />
      </div>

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
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{r.date}</td>
                  <td className="px-4 py-3 text-slate-600">{r.start_time}</td>
                  <td className="px-4 py-3 text-slate-600">{r.end_time}</td>
                  <td className="px-4 py-3 text-slate-600">{r.duration_minutes}m</td>
                  <td className="px-4 py-3 text-slate-600 max-w-[200px] truncate">{r.reason}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
