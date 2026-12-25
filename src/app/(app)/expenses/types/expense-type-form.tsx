"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { saveExpenseType, type FormState } from "@/features/expenses/type-actions";
import { Button, Input, Field, Card, Alert, Select } from "@/components/ui";

type ExpenseType = { id: string; name_ar: string; name_en: string; requires_receipt: boolean; max_amount: number | null; is_active: boolean };

/** Create (no `type`) or edit an expense type. */
export function ExpenseTypeForm({ type }: { type?: ExpenseType }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveExpenseType, undefined);
  const t = useTranslations("expenses");
  const tc = useTranslations("common");

  const form = (
    <form action={action} className="space-y-4">
      {type && <input type="hidden" name="id" value={type.id} />}
      {state?.error && <Alert tone="red">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("nameAr")}>
          <Input name="name_ar" required maxLength={100} defaultValue={type?.name_ar} />
        </Field>
        <Field label={t("nameEn")}>
          <Input name="name_en" required maxLength={100} dir="ltr" defaultValue={type?.name_en} />
        </Field>
        <Field label={t("maxAmount")}>
          <Input name="max_amount" type="number" step="0.01" min="0" placeholder={t("noLimit")} defaultValue={type?.max_amount ?? ""} dir="ltr" />
        </Field>
        <Field label={t("requiresReceipt")}>
          <Select name="requires_receipt" defaultValue={String(type?.requires_receipt ?? true)}>
            <option value="true">{t("yes")}</option>
            <option value="false">{t("no")}</option>
          </Select>
        </Field>
        {type && (
          <Field label={tc("status")}>
            <Select name="is_active" defaultValue={String(type.is_active)}>
              <option value="true">{tc("active")}</option>
              <option value="false">{tc("inactive")}</option>
            </Select>
          </Field>
        )}
      </div>
      <Button type="submit" disabled={pending}>{pending ? t("saving") : t("save")}</Button>
    </form>
  );

  if (type) return form;
  return (
    <Card>
      <h3 className="mb-4 font-semibold text-slate-900">{t("addType")}</h3>
      {form}
    </Card>
  );
}
