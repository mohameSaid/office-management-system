"use client";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createUser } from "@/features/users/actions";
import { Alert, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

type Role = { id: string; key: string; name_ar: string; name_en: string };

export function NewUserForm({ roles }: { roles: Role[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const [state, action] = useActionState(createUser, undefined);
  return (
    <>
      <PageHeader title={t("users.new")} />
      <Card className="max-w-2xl">
        <form action={action} className="space-y-4">
          {state?.error && <Alert>{t(`errors.${state.error}`)}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("users.fullNameAr")}><Input name="full_name_ar" required /></Field>
            <Field label={t("users.fullNameEn")}><Input name="full_name_en" dir="ltr" /></Field>
            <Field label={t("users.username")}><Input name="username" required autoCapitalize="none" dir="ltr" /></Field>
            <Field label={t("users.tempPassword")}><Input name="password" type="password" required dir="ltr" /></Field>
            <Field label={t("users.role")}>
              <Select name="role_id" required defaultValue={roles.find((r) => r.key === "employee")?.id}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{locale === "ar" ? r.name_ar : r.name_en}</option>
                ))}
              </Select>
            </Field>
          </div>
          <fieldset className="space-y-4 rounded-md border border-slate-200 p-3">
            <legend className="px-1 text-sm font-medium">{t("users.employeeSection")}</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t("users.employeeCode")}><Input name="employee_code" dir="ltr" /></Field>
              <Field label={t("users.hireDate")}><Input name="hire_date" type="date" dir="ltr" /></Field>
              <Field label={t("users.jobTitle")}><Input name="job_title" /></Field>
            </div>
          </fieldset>
          <SubmitButton>{t("common.create")}</SubmitButton>
        </form>
      </Card>
    </>
  );
}
