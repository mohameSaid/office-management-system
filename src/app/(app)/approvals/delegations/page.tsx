import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyEmployeeId, getMyPermissions, requirePermission } from "@/lib/auth/session";
import { getOfficeTimezone } from "@/lib/settings/get-setting";
import { must } from "@/lib/supabase/query";
import { todayInTz } from "@/lib/time";
import { displayName, one } from "@/lib/utils";
import { Badge, Card, EmptyState, PageHeader, TableWrap } from "@/components/ui";
import { NoEmployeeNotice } from "@/components/no-employee-notice";
import { UserCheck } from "lucide-react";
import { CreateDelegationForm, EndDelegationButton } from "./delegation-forms";

const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500";

type Person = { employee_code: string; profile: unknown } | null;

export default async function DelegationsPage() {
  await requirePermission("approvals.delegate", "approvals.configure");
  const [t, locale, me, permissions, tz, supabase] = await Promise.all([
    getTranslations("approvals"),
    getLocale(),
    getMyEmployeeId(),
    getMyPermissions(),
    getOfficeTimezone(),
    createClient(),
  ]);
  const today = todayInTz(tz);
  const canCreate = permissions.includes("approvals.delegate") && !!me;
  const canEndAny = permissions.includes("approvals.configure");

  const [rows, people] = await Promise.all([
    // RLS: own delegations (either side), or all of them with approvals.configure
    supabase
      .from("approval_delegations")
      .select(
        "id, delegator_id, delegate_id, entity_type, start_date, end_date, is_active, delegator:employees!approval_delegations_delegator_id_fkey(employee_code, profile:profiles(full_name_ar, full_name_en)), delegate:employees!approval_delegations_delegate_id_fkey(employee_code, profile:profiles(full_name_ar, full_name_en))",
      )
      .order("start_date", { ascending: false })
      .limit(100)
      .then((r) => must(r, "delegations") ?? []),
    canCreate
      ? supabase
          .from("employees")
          .select("id, employee_code, profile:profiles(full_name_ar, full_name_en)")
          .neq("status", "terminated")
          .neq("id", me!)
          .order("employee_code")
          .then((r) => r.data ?? [])
      : Promise.resolve([]),
  ]);
  const name = (p: unknown) => {
    const e = one(p as Person | Person[]);
    return `${displayName(one(e?.profile as { full_name_ar: string; full_name_en: string | null } | null), locale)}`;
  };
  const state = (r: { is_active: boolean; start_date: string; end_date: string }) =>
    !r.is_active ? "ended" : r.end_date < today ? "expired" : r.start_date > today ? "scheduled" : "active";

  return (
    <>
      <PageHeader title={t("delegations")} description={t("delegationsHint")} />
      {!me && permissions.includes("approvals.delegate") && <NoEmployeeNotice />}

      {canCreate && (
        <Card className="mb-6 max-w-2xl" title={t("createDelegation")}>
          <CreateDelegationForm
            today={today}
            people={people.map((p) => ({
              id: p.id,
              label: `${displayName(one(p.profile as unknown as { full_name_ar: string; full_name_en: string | null } | null), locale)} (${p.employee_code})`,
            }))}
          />
        </Card>
      )}

      {rows.length === 0 ? (
        <EmptyState icon={UserCheck} title={t("noDelegations")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className={th}>{t("delegator")}</th>
                <th className={th}>{t("delegate")}</th>
                <th className={th}>{t("delegationScope")}</th>
                <th className={th}>{t("from")}</th>
                <th className={th}>{t("to")}</th>
                <th className={th}>{t("statusLabel")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const s = state(r);
                return (
                  <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{name(r.delegator)}</td>
                    <td className="px-4 py-3">{name(r.delegate)}</td>
                    <td className="px-4 py-3 text-slate-600">{r.entity_type ? t(`entities.${r.entity_type}`) : t("allRequestTypes")}</td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">{r.start_date}</td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">{r.end_date}</td>
                    <td className="px-4 py-3">
                      <Badge tone={s === "active" ? "green" : s === "scheduled" ? "blue" : "slate"}>{t(`delegationStates.${s}`)}</Badge>
                    </td>
                    <td className="px-4 py-3 text-end">
                      {r.is_active && r.end_date >= today && (canEndAny || r.delegator_id === me) && <EndDelegationButton id={r.id} />}
                    </td>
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
