import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Badge, EmptyState, TableWrap } from "@/components/ui";
import { Receipt } from "lucide-react";
import { ExpenseForm } from "./expense-form";

export default async function ExpensesPage() {
  const actor = await requirePermission("expenses.submit", "expenses.view_all");
  const [t, locale] = await Promise.all([getTranslations("expenses"), getLocale()]);
  const supabase = await createClient();

  const { data: expenseTypes } = await supabase.from("expense_types").select("id, name_ar, name_en").eq("is_active", true);

  const { data: employee } = await supabase.from("employees").select("id").eq("profile_id", actor.id).maybeSingle();

  type Expense = {
    id: string;
    amount: number;
    date: string;
    description: string;
    status: string;
    created_at: string;
    expense_type: { name_ar: string; name_en: string } | null;
  };
  let expenses: Expense[] = [];
  if (employee) {
    const { data } = await supabase
      .from("expenses")
      .select("id, amount, date, description, status, created_at, expense_type:expense_types(name_ar, name_en)")
      .eq("employee_id", employee.id)
      .order("created_at", { ascending: false })
      .limit(50);
    expenses = (data ?? []) as unknown as Expense[];
  }

  const statusTone = (s: string) => {
    if (s === "approved" || s === "reimbursed") return "green" as const;
    if (s === "rejected") return "red" as const;
    return "blue" as const;
  };

  return (
    <>
      <PageHeader title={t("title")} />

      <div className="mb-6 max-w-xl">
        <ExpenseForm
          expenseTypes={(expenseTypes ?? []).map((et) => ({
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
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">
                    {e.expense_type ? (locale === "ar" ? e.expense_type.name_ar : e.expense_type.name_en) : "-"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{Number(e.amount).toLocaleString(locale === "ar" ? "ar-EG" : "en-US")} {locale === "ar" ? "ر.س" : "SAR"}</td>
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
