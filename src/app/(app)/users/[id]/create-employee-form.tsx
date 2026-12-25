"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createEmployeeForUser } from "@/features/employees/actions";
import { Alert, Card, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function CreateEmployeeForm({ profileId }: { profileId: string }) {
  const t = useTranslations();
  const [state, action] = useActionState(createEmployeeForUser, undefined);
  return (
    <Card className="mt-6 max-w-2xl" title={t("users.employeeRecordTitle")}>
      <p className="mb-4 text-sm text-slate-500">{t("users.employeeRecordHint")}</p>
      <form action={action} className="space-y-4">
        <input type="hidden" name="profile_id" value={profileId} />
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("users.employeeCode")} required>
            <Input name="employee_code" required dir="ltr" maxLength={32} />
          </Field>
          <Field label={t("users.jobTitle")}>
            <Input name="job_title" maxLength={100} />
          </Field>
          <Field label={t("users.hireDate")}>
            <Input name="hire_date" type="date" />
          </Field>
        </div>
        <SubmitButton>{t("users.createEmployeeRecord")}</SubmitButton>
      </form>
    </Card>
  );
}
