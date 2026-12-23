import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, TableWrap, EmptyState, Card } from "@/components/ui";
import { Receipt } from "lucide-react";
import { ExpenseTypeForm } from "./expense-type-form";

export default async function ExpenseTypesPage() {
  await requirePermission("expenses.configure");
  const [t, locale] = await Promise.all([getTranslations("expenses"), getLocale()]);
  const supabase = await createClient();

  const { data: types } = await supabase.from("expense_types").select("*").order("created_at");

  return (
    <>
      <PageHeader title={t("expenseTypes")} />

      <div className="mb-6 max-w-xl">
        <ExpenseTypeForm />
      </div>

      {!types || types.length === 0 ? (
        <EmptyState icon={Receipt} title={t("noTypes")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الاسم (عربي)" : "Name (AR)"}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الاسم (إنجليزي)" : "Name (EN)"}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("requiresReceipt")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("maxAmount")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {types.map((typ) => (
                <tr key={typ.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{typ.name_ar}</td>
                  <td className="px-4 py-3">{typ.name_en}</td>
                  <td className="px-4 py-3 text-slate-600">{typ.requires_receipt ? "✓" : "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{typ.max_amount ? Number(typ.max_amount).toLocaleString() : "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{typ.is_active ? (locale === "ar" ? "نشط" : "Active") : (locale === "ar" ? "معطل" : "Inactive")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
