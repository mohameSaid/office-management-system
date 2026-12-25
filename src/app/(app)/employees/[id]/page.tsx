import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, requirePermission } from "@/lib/auth/session";
import { Alert, Card, PageHeader } from "@/components/ui";
import { EditEmployeeForm } from "./edit-employee-form";
import { FileText, DollarSign } from "lucide-react";

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  await requirePermission("employees.view_all", "employees.view_team");
  const [{ id }, { ok }, t, locale, perms] = await Promise.all([
    params,
    searchParams,
    getTranslations(),
    getLocale(),
    getMyPermissions(),
  ]);

  const supabase = await createClient();
  const canEdit = perms.includes("employees.update");
  // The department and manager pick lists are only needed by the edit form
  const empty = Promise.resolve({ data: [] as never[] });
  const [{ data: employee }, { data: departments }, { data: managers }] = await Promise.all([
    supabase
      .from("employees")
      .select("*, profile:profiles(full_name_ar, full_name_en)")
      .eq("id", id)
      .maybeSingle(),
    canEdit ? supabase.from("departments").select("id, name_ar, name_en").eq("is_active", true).order("name_en") : empty,
    canEdit
      ? supabase.from("employees").select("id, employee_code, profile:profiles(full_name_ar, full_name_en)").neq("id", id).neq("status", "terminated").order("employee_code")
      : empty,
  ]);

  if (!employee) notFound();
  const p = Array.isArray(employee.profile) ? employee.profile[0] : employee.profile;
  const name = p ? (locale === "ar" ? p.full_name_ar : p.full_name_en || p.full_name_ar) : employee.employee_code;

  return (
    <>
      <PageHeader title={`${name} — ${employee.employee_code}`} />
      {ok && <Alert tone="green" className="mb-4">{t("common.saved")}</Alert>}

      <div className="mb-6 flex gap-3">
        {perms.includes("employees.view_salary") && (
          <Link
            href={`/employees/${id}/salary`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-all hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700"
          >
            <DollarSign className="h-4 w-4" />
            {t("employees.salaryHistory")}
          </Link>
        )}
        <Link
          href={`/employees/${id}/documents`}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-xs transition-all hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700"
        >
          <FileText className="h-4 w-4" />
          {t("employees.documents")}
        </Link>
      </div>

      {canEdit ? (
        <EditEmployeeForm
          employee={employee}
          departments={departments ?? []}
          managers={(managers ?? []) as ManagerRow[]}
        />
      ) : (
        <ReadOnlyView employee={employee} locale={locale} t={t} />
      )}
    </>
  );
}

type ManagerRow = {
  id: string;
  employee_code: string;
  profile: { full_name_ar: string; full_name_en: string | null } | { full_name_ar: string; full_name_en: string | null }[] | null;
};

function ReadOnlyView({ employee, locale, t }: { employee: Record<string, unknown>; locale: string; t: (key: string) => string }) {
  const e = employee as Record<string, string | null>;
  const fields = [
    ["employees.jobTitle", e.job_title],
    ["employees.phone", e.phone],
    ["employees.nationalId", e.national_id],
    ["employees.address", e.address],
    ["employees.birthDate", e.birth_date],
    ["employees.employmentType", e.employment_type],
    ["employees.status", e.status],
    ["employees.hireDate", e.hire_date],
    ["employees.notes", e.notes],
  ] as const;
  return (
    <Card className="max-w-2xl">
      <div className="divide-y divide-slate-100">
        {fields.map(([key, val]) => (
          <div key={key} className="flex gap-4 py-3 text-sm">
            <span className="w-40 shrink-0 font-medium text-slate-500">{t(key)}</span>
            <span className="text-slate-900">{val ?? "-"}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
