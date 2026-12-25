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
      <form action={action} className="max-w-2xl space-y-5">
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}

        <Card title={locale === "ar" ? "معلومات المستخدم" : "User Information"}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("users.fullNameAr")} required><Input name="full_name_ar" required /></Field>
            <Field label={t("users.fullNameEn")}><Input name="full_name_en" dir="ltr" /></Field>
            <Field label={t("users.username")} required><Input name="username" required autoCapitalize="none" dir="ltr" /></Field>
            <Field label={t("users.tempPassword")} required><Input name="password" type="password" required dir="ltr" /></Field>
            <Field label={t("users.role")} required>
              <Select name="role_id" required defaultValue={roles.find((r) => r.key === "employee")?.id}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{locale === "ar" ? r.name_ar : r.name_en}</option>
                ))}
              </Select>
            </Field>
          </div>
        </Card>

        <Card title={t("users.employeeSection")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("users.employeeCode")}><Input name="employee_code" dir="ltr" /></Field>
            <Field label={t("users.hireDate")}><Input name="hire_date" type="date" dir="ltr" /></Field>
            <Field label={t("users.jobTitle")}><Input name="job_title" /></Field>
          </div>
        </Card>

        <SubmitButton>{t("common.create")}</SubmitButton>
      </form>
    </>
  );
}
