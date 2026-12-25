import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CheckCircle2 } from "lucide-react";
import { getMyEmployeeId, getMyPermissions, requirePermission } from "@/lib/auth/session";
import { getOfficeTimezone, getSetting } from "@/lib/settings/get-setting";
import { dateInTz } from "@/lib/time";
import { cn, displayName, formatMoney, localName } from "@/lib/utils";
import { stepOf } from "@/features/approvals/engine";
import { loadAllRequests, loadEntityDetails, loadMyHistory, loadMyQueue, type EntityDetails, type QueueRequest } from "@/features/approvals/queue";
import { PageHeader, Badge, EmptyState, TableWrap } from "@/components/ui";
import { NoEmployeeNotice } from "@/components/no-employee-notice";
import { ApprovalActionForm } from "./approval-action-form";

const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500";

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requirePermission("approvals.act", "approvals.configure");
  const [{ view: viewParam }, t, locale, permissions, employeeId, tz, currency] = await Promise.all([
    searchParams,
    getTranslations("approvals"),
    getLocale(),
    getMyPermissions(),
    getMyEmployeeId(),
    getOfficeTimezone(),
    getSetting<string>("general.currency", "SAR"),
  ]);
  const canAct = permissions.includes("approvals.act");
  const canSeeAll = permissions.includes("approvals.configure");
  const view = (viewParam === "all" && canSeeAll) || !canAct ? "all" : "mine";

  let queue: QueueRequest[] = [];
  let second: (QueueRequest & { my_action?: string; acted_at?: string })[] = [];
  if (view === "mine") {
    if (employeeId) [queue, second] = await Promise.all([loadMyQueue(employeeId), loadMyHistory(employeeId)]);
  } else {
    [queue, second] = await Promise.all([loadAllRequests("pending"), loadAllRequests("decided")]);
  }
  const details = await loadEntityDetails([...queue, ...second]);

  const statusTone = (s: string) => (s === "approved" ? ("green" as const) : s === "rejected" ? ("red" as const) : s === "cancelled" ? ("slate" as const) : ("blue" as const));
  const day = (iso: string) => dateInTz(new Date(iso), tz);
  const requesterName = (r: QueueRequest) => displayName(r.requester, locale);
  const stepLabel = (r: QueueRequest) => {
    const step = stepOf(r.workflow?.steps ?? [], r.current_step);
    const type = step ? (step.type === "role" && step.role_key ? step.role_key : t(`stepTypes.${step.type}`)) : "";
    return `${t("stepN", { n: r.current_step })}${type ? ` · ${type}` : ""}`;
  };

  const renderDetails = (d: EntityDetails | undefined) => {
    if (!d) return <span className="text-slate-400">—</span>;
    if (d.kind === "leave_request")
      return (
        <span>
          <span className="font-medium text-slate-700">{localName(d.type, locale)}</span> · {d.start_date} → {d.end_date} · {t("daysN", { n: d.days })}
          {d.reason && <span className="block max-w-xs truncate text-xs text-slate-500">{d.reason}</span>}
        </span>
      );
    if (d.kind === "expense")
      return (
        <span>
          <span className="font-medium text-slate-700">{localName(d.type, locale)}</span> · {formatMoney(d.amount, locale, currency)} · {d.date}
          <span className="block max-w-xs truncate text-xs text-slate-500">{d.description}</span>
        </span>
      );
    return (
      <span>
        {d.date} · <span dir="ltr">{d.start_time.slice(0, 5)}–{d.end_time.slice(0, 5)}</span> · {t("minutesN", { n: d.duration_minutes })}
        <span className="block max-w-xs truncate text-xs text-slate-500">{d.reason}</span>
      </span>
    );
  };

  const tab = (key: "mine" | "all", label: string) => (
    <Link
      href={key === "all" ? "/approvals?view=all" : "/approvals"}
      className={cn(
        "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
        view === key ? "bg-primary-50 text-primary-700" : "text-slate-600 hover:bg-slate-100",
      )}
    >
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader title={t("title")} />

      {canAct && canSeeAll && (
        <div className="mb-6 flex gap-2">
          {tab("mine", t("myQueue"))}
          {tab("all", t("allRequests"))}
        </div>
      )}

      {view === "mine" && !employeeId && <NoEmployeeNotice />}

      <h2 className="mb-3 text-lg font-semibold text-slate-900">{view === "mine" ? t("waitingForYou") : t("pending")}</h2>
      {queue.length === 0 ? (
        <div className="mb-8">
          <EmptyState icon={CheckCircle2} title={t("noApprovals")} />
        </div>
      ) : (
        <div className="mb-8">
          <TableWrap>
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className={th}>{t("request")}</th>
                  <th className={th}>{t("requester")}</th>
                  <th className={th}>{t("details")}</th>
                  <th className={th}>{t("step")}</th>
                  <th className={th}>{t("submitted")}</th>
                  {view === "mine" && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queue.map((r) => (
                  <tr key={r.id} className="align-top transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{t.has(`entities.${r.entity_type}`) ? t(`entities.${r.entity_type}`) : r.entity_type}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {requesterName(r)}
                      {r.requester && <span className="block text-xs text-slate-400" dir="ltr">{r.requester.employee_code}</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{renderDetails(details.get(r.entity_id))}</td>
                    <td className="px-4 py-3"><Badge tone="blue">{stepLabel(r)}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{day(r.created_at)}</td>
                    {view === "mine" && (
                      <td className="px-4 py-3">
                        <ApprovalActionForm requestId={r.id} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </div>
      )}

      {second.length > 0 && (
        <>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">{view === "mine" ? t("myDecisions") : t("history")}</h2>
          <TableWrap>
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className={th}>{t("request")}</th>
                  <th className={th}>{t("requester")}</th>
                  <th className={th}>{t("details")}</th>
                  {view === "mine" && <th className={th}>{t("decision")}</th>}
                  <th className={th}>{t("statusLabel")}</th>
                  <th className={th}>{t("submitted")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {second.map((r) => (
                  <tr key={`${r.id}-${r.acted_at ?? ""}`} className="align-top transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{t.has(`entities.${r.entity_type}`) ? t(`entities.${r.entity_type}`) : r.entity_type}</td>
                    <td className="px-4 py-3 text-slate-600">{requesterName(r)}</td>
                    <td className="px-4 py-3 text-slate-600">{renderDetails(details.get(r.entity_id))}</td>
                    {view === "mine" && (
                      <td className="px-4 py-3 text-slate-600">
                        {r.my_action && (t.has(`actions.${r.my_action}`) ? t(`actions.${r.my_action}`) : r.my_action)}
                        {r.acted_at && <span className="block text-xs text-slate-400">{day(r.acted_at)}</span>}
                      </td>
                    )}
                    <td className="px-4 py-3"><Badge tone={statusTone(r.status)}>{t(`status.${r.status}`)}</Badge></td>
                    <td className="px-4 py-3 text-slate-600">{day(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </>
      )}
    </>
  );
}
