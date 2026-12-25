"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { saveLeaveType, type FormState } from "@/features/leaves/type-actions";
import { Button, Input, Field, Card, Alert, Select } from "@/components/ui";

type LeaveType = {
  id: string;
  name_ar: string;
  name_en: string;
  annual_balance: number;
  is_paid: boolean;
  requires_approval: boolean;
  max_consecutive_days: number | null;
  is_active: boolean;
};

/** Create (no `type`) or edit a leave type. */
export function LeaveTypeForm({ type }: { type?: LeaveType }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveLeaveType, undefined);
  const t = useTranslations("leaves");
  const tc = useTranslations("common");

  const yesNo = (name: string, value: boolean) => (
    <Select name={name} defaultValue={String(value)}>
      <option value="true">{t("yes")}</option>
      <option value="false">{t("no")}</option>
    </Select>
  );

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
        <Field label={t("annualBalance")}>
          <Input name="annual_balance" type="number" min="0" max="365" step="0.5" required defaultValue={type?.annual_balance ?? 0} dir="ltr" />
        </Field>
        <Field label={t("maxConsecutiveDays")} hint={t("noLimitHint")}>
          <Input name="max_consecutive_days" type="number" min="0" max="365" defaultValue={type?.max_consecutive_days ?? ""} dir="ltr" />
        </Field>
        <Field label={t("isPaid")}>{yesNo("is_paid", type?.is_paid ?? true)}</Field>
        <Field label={t("requiresApproval")}>{yesNo("requires_approval", type?.requires_approval ?? true)}</Field>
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
