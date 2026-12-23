import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, Badge, TableWrap, EmptyState } from "@/components/ui";
import { CalendarDays } from "lucide-react";

export default async function LeaveTypesPage() {
  await requirePermission("leaves.manage_types");
  const [t, locale] = await Promise.all([getTranslations("leaves"), getLocale()]);
  const supabase = await createClient();

  const { data: types } = await supabase.from("leave_types").select("*").order("created_at");

  return (
    <>
      <PageHeader title={t("types")} />

      {!types || types.length === 0 ? (
        <EmptyState icon={CalendarDays} title={locale === "ar" ? "لا توجد أنواع" : "No leave types"} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الاسم" : "Name"}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("annualBalance")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("isPaid")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("requiresApproval")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {types.map((lt) => (
                <tr key={lt.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium">{locale === "ar" ? lt.name_ar : lt.name_en}</td>
                  <td className="px-4 py-3 text-slate-600">{lt.annual_balance}</td>
                  <td className="px-4 py-3"><Badge tone={lt.is_paid ? "green" : "slate"}>{lt.is_paid ? (locale === "ar" ? "نعم" : "Yes") : (locale === "ar" ? "لا" : "No")}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={lt.requires_approval ? "blue" : "slate"}>{lt.requires_approval ? (locale === "ar" ? "نعم" : "Yes") : (locale === "ar" ? "لا" : "No")}</Badge></td>
                  <td className="px-4 py-3"><Badge tone={lt.is_active ? "green" : "slate"}>{lt.is_active ? (locale === "ar" ? "نشط" : "Active") : (locale === "ar" ? "معطل" : "Inactive")}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
