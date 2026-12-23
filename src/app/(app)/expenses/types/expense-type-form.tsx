"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { saveExpenseType, type FormState } from "@/features/expenses/type-actions";
import { Button, Input, Field, Card, Alert } from "@/components/ui";

export function ExpenseTypeForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(saveExpenseType, undefined);
  const t = useTranslations("expenses");

  return (
    <Card>
      <h3 className="font-semibold text-slate-900 mb-4">{t("addType")}</h3>
      {state?.error && <Alert tone="red" className="mb-4">{t(`errors.${state.error}`)}</Alert>}
      <form action={action} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label={t("nameAr")}>
            <Input name="name_ar" required />
          </Field>
          <Field label={t("nameEn")}>
            <Input name="name_en" required />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label={t("maxAmount")}>
            <Input name="max_amount" type="number" step="0.01" min="0" placeholder={t("noLimit")} />
          </Field>
          <Field label={t("requiresReceipt")}>
            <select name="requires_receipt" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="true">{t("yes")}</option>
              <option value="false">{t("no")}</option>
            </select>
          </Field>
        </div>
        <Button type="submit" disabled={pending}>{pending ? t("saving") : t("save")}</Button>
      </form>
    </Card>
  );
}
