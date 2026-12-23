"use client";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { updateEmployee } from "@/features/employees/actions";
import { Alert, Card, Field, Input, Select } from "@/components/ui";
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

  return (
    <Card className="max-w-2xl">
      <form action={action} className="space-y-5">
        <input type="hidden" name="id" value={e.id!} />
        {state?.error && <Alert>{t(`errors.${state.error}`)}</Alert>}

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold">{t("employees.personalInfo")}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("employees.phone")}><Input name="phone" dir="ltr" defaultValue={e.phone ?? ""} /></Field>
            <Field label={t("employees.nationalId")}><Input name="national_id" dir="ltr" defaultValue={e.national_id ?? ""} /></Field>
            <Field label={t("employees.address")}><Input name="address" defaultValue={e.address ?? ""} /></Field>
            <Field label={t("employees.birthDate")}><Input name="birth_date" type="date" dir="ltr" defaultValue={e.birth_date ?? ""} /></Field>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold">{t("employees.employmentInfo")}</legend>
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
                <option value="full_time">Full-time</option>
                <option value="part_time">Part-time</option>
                <option value="contract">Contract</option>
                <option value="intern">Intern</option>
              </Select>
            </Field>
            <Field label={t("employees.status")}>
              <Select name="status" required defaultValue={e.status ?? "active"}>
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="terminated">Terminated</option>
              </Select>
            </Field>
          </div>
          <Field label={t("employees.notes")}>
            <Input name="notes" defaultValue={e.notes ?? ""} />
          </Field>
        </fieldset>

        <SubmitButton>{t("common.save")}</SubmitButton>
      </form>
    </Card>
  );
}
