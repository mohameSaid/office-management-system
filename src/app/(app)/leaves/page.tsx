import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Badge, EmptyState, TableWrap, Card } from "@/components/ui";
import { CalendarDays } from "lucide-react";
import { LeaveRequestForm } from "./leave-request-form";

export default async function LeavesPage() {
  const actor = await requirePermission("leaves.request", "leaves.view_all");
  const [t, locale] = await Promise.all([getTranslations("leaves"), getLocale()]);
  const supabase = await createClient();

  const { data: leaveTypes } = await supabase.from("leave_types").select("id, name_ar, name_en").eq("is_active", true);

  const { data: employee } = await supabase.from("employees").select("id").eq("profile_id", actor.id).maybeSingle();

  let requests: { id: string; start_date: string; end_date: string; days: number; status: string; reason: string | null; created_at: string; leave_type: { name_ar: string; name_en: string } | null }[] = [];
  if (employee) {
    const { data } = await supabase
      .from("leave_requests")
      .select("id, start_date, end_date, days, status, reason, created_at, leave_type:leave_types(name_ar, name_en)")
      .eq("employee_id", employee.id)
      .order("created_at", { ascending: false })
      .limit(50);
    requests = (data ?? []) as unknown as typeof requests;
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
        <LeaveRequestForm leaveTypes={(leaveTypes ?? []).map((lt) => ({ id: lt.id, name: locale === "ar" ? lt.name_ar : lt.name_en }))} />
      </div>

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
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{r.leave_type ? (locale === "ar" ? r.leave_type.name_ar : r.leave_type.name_en) : "-"}</td>
                  <td className="px-4 py-3 text-slate-600">{r.start_date}</td>
                  <td className="px-4 py-3 text-slate-600">{r.end_date}</td>
                  <td className="px-4 py-3 text-slate-600">{r.days}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{t(`status.${r.status}`)}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
