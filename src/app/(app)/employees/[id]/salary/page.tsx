import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { Alert, PageHeader, TableWrap, EmptyState } from "@/components/ui";
import { SalaryForm } from "./salary-form";
import { DollarSign } from "lucide-react";

export default async function SalaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  await requirePermission("employees.view_salary");
  const [{ id }, { ok }, t, locale, perms] = await Promise.all([
    params,
    searchParams,
    getTranslations(),
    getLocale(),
    getMyPermissions(),
  ]);

  const supabase = await createClient();
  const [{ data: employee }, { data: records }] = await Promise.all([
    supabase.from("employees").select("id, employee_code, profile:profiles(full_name_ar, full_name_en)").eq("id", id).maybeSingle(),
    supabase.from("salary_history").select("*").eq("employee_id", id).order("effective_from", { ascending: false }),
  ]);
  if (!employee) notFound();

  const p = Array.isArray(employee.profile) ? employee.profile[0] : employee.profile;
  const name = p ? (locale === "ar" ? p.full_name_ar : p.full_name_en || p.full_name_ar) : employee.employee_code;
  const canManage = perms.includes("employees.manage_salary");

  return (
    <>
      <PageHeader title={`${t("employees.salaryHistory")} — ${name}`} />
      {ok && <Alert tone="green" className="mb-4">{t("common.saved")}</Alert>}

      {canManage && <SalaryForm employeeId={id} />}

      {(!records || records.length === 0) ? (
        <EmptyState icon={DollarSign} title={t("employees.noSalaryRecords")} />
      ) : (
        <TableWrap>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("employees.baseSalary")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("employees.effectiveFrom")}</th>
                <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t("employees.reason")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-mono font-medium text-slate-900" dir="ltr">{Number(r.base_salary).toLocaleString("en", { minimumFractionDigits: 2 })}</td>
                  <td className="px-4 py-3 text-slate-600" dir="ltr">{r.effective_from}</td>
                  <td className="px-4 py-3 text-slate-600">{r.reason ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
