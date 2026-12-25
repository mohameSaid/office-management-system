"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { adjustBalance, initializeBalances, type FormState } from "@/features/leaves/balance-actions";
import { Alert, Button, Card, Input } from "@/components/ui";

export function InitializeBalancesForm({ year }: { year: number }) {
  const t = useTranslations("leaves");
  const [state, action, pending] = useActionState<FormState, FormData>(initializeBalances, undefined);
  return (
    <Card>
      <form action={action} className="flex flex-wrap items-end gap-3">
        <div>
          <p className="mb-1 text-sm font-medium text-slate-700">{t("initializeTitle")}</p>
          <p className="mb-2 text-xs text-slate-500">{t("initializeHint")}</p>
          <Input name="year" type="number" min={2020} max={2100} defaultValue={year} className="w-28" dir="ltr" aria-label={t("year")} />
        </div>
        <Button type="submit" disabled={pending} loading={pending}>{t("initialize")}</Button>
      </form>
      {state?.error && <Alert tone="red" className="mt-3">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
    </Card>
  );
}

export function AdjustBalanceForm({ employeeId, leaveTypeId, year, adjustment }: { employeeId: string; leaveTypeId: string; year: number; adjustment: number }) {
  const t = useTranslations("leaves");
  const [state, action, pending] = useActionState<FormState, FormData>(adjustBalance, undefined);
  return (
    <form action={action} className="flex items-center gap-1">
      <input type="hidden" name="employee_id" value={employeeId} />
      <input type="hidden" name="leave_type_id" value={leaveTypeId} />
      <input type="hidden" name="year" value={year} />
      <Input name="adjustment" type="number" step="0.5" min={-365} max={365} defaultValue={adjustment} className="w-20 text-xs" dir="ltr" aria-label={t("adjustment")} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} loading={pending}>{t("save")}</Button>
      {state?.error && <span className="text-xs text-red-600">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</span>}
    </form>
  );
}
