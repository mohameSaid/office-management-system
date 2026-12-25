"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createDepartment } from "@/features/departments/actions";
import { Alert, Card, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function DeptForm() {
  const t = useTranslations();
  const [state, action] = useActionState(createDepartment, undefined);
  return (
    <Card className="mb-4 max-w-xl">
      <form action={action} className="space-y-4">
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("departments.nameAr")}><Input name="name_ar" required /></Field>
          <Field label={t("departments.nameEn")}><Input name="name_en" dir="ltr" required /></Field>
        </div>
        <SubmitButton>{t("departments.add")}</SubmitButton>
      </form>
    </Card>
  );
}
