import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Card, Badge, EmptyState, TableWrap } from "@/components/ui";
import { CheckCircle2 } from "lucide-react";
import { ApprovalActionForm } from "./approval-action-form";

export default async function ApprovalsPage() {
  const actor = await requirePermission("approvals.act");
  const [t, locale] = await Promise.all([getTranslations("approvals"), getLocale()]);
  const supabase = await createClient();

  const { data: requests } = await supabase
    .from("approval_requests")
    .select(`
      id, entity_type, entity_id, current_step, status, created_at,
      requester:employees!approval_requests_requester_id_fkey(id, profile_id, profiles:profiles(full_name_ar, full_name_en)),
      workflow:approval_workflows(name_ar, name_en, steps)
    `)
    .order("created_at", { ascending: false })
    .limit(50);

  const pending = (requests ?? []).filter((r) => r.status === "pending");
  const history = (requests ?? []).filter((r) => r.status !== "pending");

  const statusTone = (s: string) => {
    if (s === "approved") return "green" as const;
    if (s === "rejected") return "red" as const;
    return "blue" as const;
  };

  const getRequesterName = (r: typeof requests extends (infer T)[] | null ? T : never) => {
    const req = r.requester as unknown as { profiles: { full_name_ar: string; full_name_en: string | null } } | null;
    if (!req?.profiles) return "-";
    return locale === "ar" ? req.profiles.full_name_ar : req.profiles.full_name_en || req.profiles.full_name_ar;
  };

  return (
    <>
      <PageHeader title={t("title")} />

      <h2 className="mb-3 text-lg font-semibold text-slate-900">{t("pending")}</h2>
      {pending.length === 0 ? (
        <EmptyState icon={CheckCircle2} title={t("noApprovals")} />
      ) : (
        <div className="mb-8"><TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("workflow")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "مقدم الطلب" : "Requester"}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("stepN", { n: "" })}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "التاريخ" : "Date"}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pending.map((r) => {
                const wf = r.workflow as unknown as { name_ar: string; name_en: string; steps: unknown[] } | null;
                return (
                  <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{wf ? (locale === "ar" ? wf.name_ar : wf.name_en) : r.entity_type}</td>
                    <td className="px-4 py-3 text-slate-600">{getRequesterName(r)}</td>
                    <td className="px-4 py-3"><Badge tone="blue">{t("stepN", { n: r.current_step })}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{new Date(r.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <ApprovalActionForm requestId={r.id} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap></div>
      )}

      {history.length > 0 && (
        <>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">{t("history")}</h2>
          <TableWrap>
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("workflow")}</th>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "مقدم الطلب" : "Requester"}</th>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الحالة" : "Status"}</th>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "التاريخ" : "Date"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((r) => {
                  const wf = r.workflow as unknown as { name_ar: string; name_en: string } | null;
                  return (
                    <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-medium">{wf ? (locale === "ar" ? wf.name_ar : wf.name_en) : r.entity_type}</td>
                      <td className="px-4 py-3 text-slate-600">{getRequesterName(r)}</td>
                      <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{t(`status.${r.status}`)}</Badge></td>
                      <td className="px-4 py-3 text-slate-600">{new Date(r.created_at).toLocaleDateString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </>
      )}
    </>
  );
}
