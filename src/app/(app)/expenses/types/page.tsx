import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { must } from "@/lib/supabase/query";
import { formatMoney } from "@/lib/utils";
import { PageHeader, TableWrap, EmptyState, Badge } from "@/components/ui";
import { Receipt } from "lucide-react";
import { ExpenseTypeForm } from "./expense-type-form";

const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500";

export default async function ExpenseTypesPage() {
  await requirePermission("expenses.configure");
  const [t, tc, locale, supabase] = await Promise.all([getTranslations("expenses"), getTranslations("common"), getLocale(), createClient()]);
  const types = must(await supabase.from("expense_types").select("*").order("created_at"), "expense types") ?? [];

  return (
    <>
      <PageHeader title={t("expenseTypes")} />

      <div className="mb-6 max-w-xl">
        <ExpenseTypeForm />
      </div>

      {types.length === 0 ? (
        <EmptyState icon={Receipt} title={t("noTypes")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className={th}>{t("nameAr")}</th>
                <th className={th}>{t("nameEn")}</th>
                <th className={th}>{t("requiresReceipt")}</th>
                <th className={th}>{t("maxAmount")}</th>
                <th className={th}>{tc("status")}</th>
                <th className={th}>{tc("actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {types.map((typ) => (
                <tr key={typ.id} className="align-top transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{typ.name_ar}</td>
                  <td className="px-4 py-3">{typ.name_en}</td>
                  <td className="px-4 py-3 text-slate-600">{typ.requires_receipt ? t("yes") : t("no")}</td>
                  <td className="px-4 py-3 text-slate-600">{typ.max_amount ? formatMoney(typ.max_amount, locale) : t("noLimit")}</td>
                  <td className="px-4 py-3">
                    <Badge tone={typ.is_active ? "green" : "slate"}>{typ.is_active ? tc("active") : tc("inactive")}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-primary-600">{tc("edit")}</summary>
                      <div className="mt-3 w-[28rem] max-w-full">
                        <ExpenseTypeForm type={typ} />
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
