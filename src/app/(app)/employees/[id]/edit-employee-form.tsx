"use client";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { updateEmployee } from "@/features/employees/actions";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

type Dept = { id: string; name_ar: string; name_en: string };
type Manager = {
  id: string;
  employee_code: string;
  profile: { full_name_ar: string; full_name_en: string | null } | { full_name_ar: string; full_name_en: string | null }[] | null;
};

export function EditEmployeeForm({
  employee,
  departments,
  managers,
}: {
  employee: Record<string, unknown>;
  departments: Dept[];
  managers: Manager[];
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [state, action] = useActionState(updateEmployee, undefined);
  const e = employee as Record<string, string | null>;

  const statusLabel = (s: string) => {
    const labels: Record<string, string> = {
      active: locale === "ar" ? "نشط" : "Active",
      on_leave: locale === "ar" ? "في إجازة" : "On Leave",
      terminated: locale === "ar" ? "منتهي" : "Terminated",
    };
    return labels[s] ?? s;
  };

  const typeLabel = (s: string) => {
    const labels: Record<string, string> = {
      full_time: locale === "ar" ? "دوام كامل" : "Full-time",
      part_time: locale === "ar" ? "دوام جزئي" : "Part-time",
      contract: locale === "ar" ? "عقد" : "Contract",
      intern: locale === "ar" ? "متدرب" : "Intern",
    };
    return labels[s] ?? s;
  };

  return (
    <form action={action} className="max-w-2xl space-y-5">
      <input type="hidden" name="id" value={e.id!} />
      {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}

      <Card title={t("employees.personalInfo")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("employees.phone")}><Input name="phone" dir="ltr" defaultValue={e.phone ?? ""} /></Field>
          <Field label={t("employees.nationalId")}><Input name="national_id" dir="ltr" defaultValue={e.national_id ?? ""} /></Field>
          <Field label={t("employees.address")}><Input name="address" defaultValue={e.address ?? ""} /></Field>
          <Field label={t("employees.birthDate")}><Input name="birth_date" type="date" dir="ltr" defaultValue={e.birth_date ?? ""} /></Field>
        </div>
      </Card>

      <Card title={t("employees.employmentInfo")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("employees.jobTitle")}><Input name="job_title" defaultValue={e.job_title ?? ""} /></Field>
          <Field label={t("employees.department")}>
            <Select name="department_id" defaultValue={e.department_id ?? ""}>
              <option value="">—</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{locale === "ar" ? d.name_ar : d.name_en}</option>
              ))}
            </Select>
          </Field>
          <Field label={t("employees.manager")}>
            <Select name="manager_id" defaultValue={e.manager_id ?? ""}>
              <option value="">—</option>
              {managers.map((m) => {
                const p = Array.isArray(m.profile) ? m.profile[0] : m.profile;
                const label = p ? (locale === "ar" ? p.full_name_ar : p.full_name_en || p.full_name_ar) : m.employee_code;
                return <option key={m.id} value={m.id}>{label} ({m.employee_code})</option>;
              })}
            </Select>
          </Field>
          <Field label={t("employees.employmentType")}>
            <Select name="employment_type" required defaultValue={e.employment_type ?? "full_time"}>
              {["full_time", "part_time", "contract", "intern"].map((v) => (
                <option key={v} value={v}>{typeLabel(v)}</option>
              ))}
            </Select>
          </Field>
          <Field label={t("employees.status")}>
            <Select name="status" required defaultValue={e.status ?? "active"}>
              {["active", "on_leave", "terminated"].map((v) => (
                <option key={v} value={v}>{statusLabel(v)}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-4">
          <Field label={t("employees.notes")}>
            <Textarea name="notes" defaultValue={e.notes ?? ""} rows={3} />
          </Field>
        </div>
      </Card>

      <SubmitButton>{t("common.save")}</SubmitButton>
    </form>
  );
}
