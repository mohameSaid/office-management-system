"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { runPayroll, approvePayroll, closePayroll, type FormState } from "@/features/payroll/actions";
import { Button, Alert } from "@/components/ui";

export function PayrollActionForm({
  periodId,
  status,
  canRun,
  canApprove,
  canClose,
}: {
  periodId: string;
  status: string;
  canRun: boolean;
  canApprove: boolean;
  canClose: boolean;
}) {
  const t = useTranslations("payroll");
  const [runState, runAction, runPending] = useActionState<FormState, FormData>(runPayroll, undefined);
  const [approveState, approveAction, approvePending] = useActionState<FormState, FormData>(approvePayroll, undefined);
  const [closeState, closeAction, closePending] = useActionState<FormState, FormData>(closePayroll, undefined);

  const error = runState?.error || approveState?.error || closeState?.error;

  return (
    <div className="flex items-center gap-2">
      {error && <Alert tone="red" className="text-sm">{t.has(`errors.${error}`) ? t(`errors.${error}`) : t("errors.generic")}</Alert>}

      {canRun && (status === "draft" || status === "calculated") && (
        <form action={runAction}>
          <input type="hidden" name="period_id" value={periodId} />
          <Button type="submit" disabled={runPending} variant="primary" size="sm">
            {runPending ? t("calculating") : t("runPayroll")}
          </Button>
        </form>
      )}

      {canApprove && status === "calculated" && (
        <form action={approveAction}>
          <input type="hidden" name="period_id" value={periodId} />
          <Button type="submit" disabled={approvePending} variant="primary" size="sm">
            {approvePending ? t("approving") : t("approve")}
          </Button>
        </form>
      )}

      {canClose && status === "approved" && (
        <form action={closeAction}>
          <input type="hidden" name="period_id" value={periodId} />
          <Button type="submit" disabled={closePending} variant="primary" size="sm">
            {closePending ? t("closing") : t("close")}
          </Button>
        </form>
      )}
    </div>
  );
}
