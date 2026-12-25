"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { submitExpense, type FormState } from "@/features/expenses/actions";
import { Button, Input, Select, Textarea, Field, Card, Alert } from "@/components/ui";
import { Receipt } from "lucide-react";

export function ExpenseForm({ expenseTypes }: { expenseTypes: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitExpense, undefined);
  const t = useTranslations("expenses");

  return (
    <Card>
      <div className="flex items-center gap-2 mb-4">
        <Receipt className="h-5 w-5 text-primary-600" />
        <h3 className="font-semibold text-slate-900">{t("submitExpense")}</h3>
      </div>
      {state?.error && <Alert tone="red" className="mb-4">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
      <form action={action} className="space-y-4">
        <Field label={t("type")}>
          <Select name="expense_type_id" required>
            <option value="">{t("selectType")}</option>
            {expenseTypes.map((et) => (
              <option key={et.id} value={et.id}>{et.name}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label={t("amount")}>
            <Input name="amount" type="number" step="0.01" min="0.01" required />
          </Field>
          <Field label={t("date")}>
            <Input name="date" type="date" required defaultValue={new Date().toISOString().split("T")[0]} />
          </Field>
        </div>
        <Field label={t("description")}>
          <Textarea name="description" required rows={2} />
        </Field>
        <Button type="submit" disabled={pending}>{pending ? t("submitting") : t("submit")}</Button>
      </form>
    </Card>
  );
}
