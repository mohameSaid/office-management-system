"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { addSalaryRecord } from "@/features/employees/salary-actions";
import { Alert, Card, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function SalaryForm({ employeeId }: { employeeId: string }) {
  const t = useTranslations();
  const [state, action] = useActionState(addSalaryRecord, undefined);
  return (
    <Card className="mb-5 max-w-xl border-t-2 border-t-primary-500">
      <form action={action} className="space-y-4">
        <input type="hidden" name="employee_id" value={employeeId} />
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("employees.baseSalary")}>
            <Input name="base_salary" type="text" inputMode="decimal" dir="ltr" required />
          </Field>
          <Field label={t("employees.effectiveFrom")}>
            <Input name="effective_from" type="date" dir="ltr" required />
          </Field>
          <Field label={t("employees.reason")}>
            <Input name="reason" />
          </Field>
        </div>
        <SubmitButton>{t("employees.addSalary")}</SubmitButton>
      </form>
    </Card>
  );
}
