import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { getSetting } from "@/lib/settings/get-setting";
import { must } from "@/lib/supabase/query";
import { displayName, formatMoney, localName, one } from "@/lib/utils";
import { PageHeader, Badge, EmptyState, TableWrap, Button, Select } from "@/components/ui";
import { DepartmentSelect, isUuid } from "@/components/department-select";
import { Receipt } from "lucide-react";

export default async function ExpenseReviewPage({ searchParams }: { searchParams: Promise<{ dept?: string; status?: string }> }) {
  await requirePermission("expenses.view_all", "expenses.view_team");
  const [sp, t, tc, locale, currency, supabase] = await Promise.all([
    searchParams,
    getTranslations("expenses"),
    getTranslations("common"),
    getLocale(),
    getSetting<string>("general.currency", "SAR"),
    createClient(),
  ]);

  type Row = {
    id: string;
    amount: number;
    date: string;
    description: string;
    status: string;
    created_at: string;
    expense_type: { name_ar: string; name_en: string } | null;
    employee: { employee_code: string; profile: { full_name_ar: string; full_name_en: string | null } | null } | null;
  };

  const dept = isUuid(sp.dept) ? sp.dept : null;
  const STATUSES = ["pending", "approved", "rejected", "reimbursed", "cancelled"];
  const status = STATUSES.includes(sp.status ?? "") ? sp.status! : null;

  // expenses has two FKs to employees (employee_id, approved_by): name the one we mean
  let query = supabase
    .from("expenses")
    .select(
      "id, amount, date, description, status, created_at, expense_type:expense_types(name_ar, name_en), employee:employees!expenses_employee_id_fkey!inner(employee_code, department_id, profile:profiles(full_name_ar, full_name_en))",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (dept) query = query.eq("employee.department_id", dept);
  if (status) query = query.eq("status", status);
  const expenses = must(await query, "expenses.review") as unknown as Row[];

  const statusTone = (s: string) => {
    if (s === "approved" || s === "reimbursed") return "green" as const;
    if (s === "rejected") return "red" as const;
    if (s === "cancelled") return "slate" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("review")} />

      <form className="mb-5 flex flex-wrap items-center gap-3">
        <Select name="status" defaultValue={status ?? ""} className="w-40" aria-label={tc("status")}>
          <option value="">{tc("all")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{t(`status.${s}`)}</option>
          ))}
        </Select>
        <DepartmentSelect value={dept ?? undefined} />
        <Button type="submit" variant="secondary">{tc("search")}</Button>
      </form>
      {expenses.length === 0 ? (
        <EmptyState icon={Receipt} title={t("noExpenses")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{tc("employee")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("type")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("amount")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("description")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{tc("status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">
                    {displayName(one(one(e.employee)?.profile), locale)}
                  </td>
                  <td className="px-4 py-3">{localName(one(e.expense_type), locale)}</td>
                  <td className="px-4 py-3 text-slate-600">{formatMoney(e.amount, locale, currency)}</td>
                  <td className="px-4 py-3 text-slate-600">{e.date}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{e.description}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(e.status)}>{t(`status.${e.status}`)}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
