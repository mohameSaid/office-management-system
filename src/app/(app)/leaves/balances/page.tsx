import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { PageHeader, EmptyState, TableWrap, Card } from "@/components/ui";
import { CalendarDays } from "lucide-react";

export default async function LeaveBalancesPage() {
  await requirePermission("leaves.request", "leaves.view_all", "leaves.manage_balances");
  const [t, locale] = await Promise.all([getTranslations("leaves"), getLocale()]);
  const supabase = await createClient();

  const year = new Date().getFullYear();

  const { data: balances } = await supabase
    .from("leave_balances")
    .select(`
      id, total, used, adjustment, year,
      leave_type:leave_types(name_ar, name_en),
      employee:employees(employee_code, profiles:profiles(full_name_ar, full_name_en))
    `)
    .eq("year", year)
    .order("employee_id");

  return (
    <>
      <PageHeader title={t("balances")} />

      {!balances || balances.length === 0 ? (
        <EmptyState icon={CalendarDays} title={locale === "ar" ? "لا توجد أرصدة" : "No balances found"} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{locale === "ar" ? "الموظف" : "Employee"}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("leaveType")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("total")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("used")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("adjustment")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("remaining")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {balances.map((b) => {
                const lt = b.leave_type as unknown as { name_ar: string; name_en: string } | null;
                const emp = b.employee as unknown as { employee_code: string; profiles: { full_name_ar: string; full_name_en: string | null } } | null;
                const name = emp?.profiles ? (locale === "ar" ? emp.profiles.full_name_ar : emp.profiles.full_name_en || emp.profiles.full_name_ar) : "-";
                const remaining = Number(b.total) + Number(b.adjustment) - Number(b.used);
                return (
                  <tr key={b.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium">{name}</td>
                    <td className="px-4 py-3 text-slate-600">{lt ? (locale === "ar" ? lt.name_ar : lt.name_en) : "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{b.total}</td>
                    <td className="px-4 py-3 text-slate-600">{b.used}</td>
                    <td className="px-4 py-3 text-slate-600">{Number(b.adjustment) !== 0 ? b.adjustment : "-"}</td>
                    <td className="px-4 py-3 font-medium">{remaining}</td>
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
