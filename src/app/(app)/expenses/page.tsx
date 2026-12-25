import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyEmployeeId, requirePermission } from "@/lib/auth/session";
import { getSetting } from "@/lib/settings/get-setting";
import { must } from "@/lib/supabase/query";
import { NoEmployeeNotice } from "@/components/no-employee-notice";
import { CancelRequestButton } from "@/components/cancel-request-button";
import { cancelExpense } from "@/features/expenses/actions";
import { localName } from "@/lib/utils";
import { PageHeader, Badge, EmptyState, TableWrap } from "@/components/ui";
import { Receipt } from "lucide-react";
import { ExpenseForm } from "./expense-form";

export default async function ExpensesPage() {
  await requirePermission("expenses.submit");
  const [t, tc, locale, employeeId, currency, supabase] = await Promise.all([
    getTranslations("expenses"),
    getTranslations("common"),
    getLocale(),
    getMyEmployeeId(),
    getSetting<string>("general.currency", "SAR"),
    createClient(),
  ]);

  type Expense = {
    id: string;
    amount: number;
    date: string;
    description: string;
    status: string;
    created_at: string;
    expense_type: { name_ar: string; name_en: string } | null;
  };
  const [expenseTypes, expenses] = await Promise.all([
    supabase.from("expense_types").select("id, name_ar, name_en").eq("is_active", true).order("name_en").then((r) => must(r, "expense types") ?? []),
    employeeId
      ? supabase
          .from("expenses")
          .select("id, amount, date, description, status, created_at, expense_type:expense_types(name_ar, name_en)")
          .eq("employee_id", employeeId)
          .order("created_at", { ascending: false })
          .limit(50)
          .then((r) => (must(r, "expenses") ?? []) as unknown as Expense[])
      : Promise.resolve([] as Expense[]),
  ]);
  const money = (n: number) => `${Number(n).toLocaleString(locale === "ar" ? "ar-EG" : "en-US")} ${currency}`;

  const statusTone = (s: string) => {
    if (s === "approved" || s === "reimbursed") return "green" as const;
    if (s === "rejected") return "red" as const;
    if (s === "cancelled") return "slate" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("title")} />
      {!employeeId && <NoEmployeeNotice />}

      <div className="mb-6 max-w-xl">
        <ExpenseForm
          expenseTypes={expenseTypes.map((et) => ({
            id: et.id,
            name: locale === "ar" ? et.name_ar : et.name_en,
          }))}
        />
      </div>

      <h2 className="mb-3 text-lg font-semibold text-slate-900">{t("myExpenses")}</h2>
      {expenses.length === 0 ? (
        <EmptyState icon={Receipt} title={t("noExpenses")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("type")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("amount")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("date")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("description")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{tc("status")}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">
                    {localName(e.expense_type, locale)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{money(e.amount)}</td>
                  <td className="px-4 py-3 text-slate-600">{e.date}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{e.description}</td>
                  <td className="px-4 py-3"><Badge tone={statusTone(e.status)}>{t(`status.${e.status}`)}</Badge></td>
                  <td className="px-4 py-3 text-end">{e.status === "pending" && <CancelRequestButton action={cancelExpense} id={e.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
