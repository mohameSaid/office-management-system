"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createPeriod, type FormState } from "@/features/payroll/actions";
import { Button, Input, Field, Card, Alert } from "@/components/ui";

export function PayrollCreateForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createPeriod, undefined);
  const t = useTranslations("payroll");
  const now = new Date();

  return (
    <Card>
      <h3 className="font-semibold text-slate-900 mb-4">{t("createPeriod")}</h3>
      {state?.error && <Alert tone="red" className="mb-4">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
      <form action={action} className="flex items-end gap-4">
        <Field label={t("month")}>
          <Input name="month" type="number" min={1} max={12} defaultValue={now.getMonth() + 1} required />
        </Field>
        <Field label={t("year")}>
          <Input name="year" type="number" min={2020} max={2099} defaultValue={now.getFullYear()} required />
        </Field>
        <Button type="submit" disabled={pending}>{pending ? t("creating") : t("create")}</Button>
      </form>
    </Card>
  );
}
