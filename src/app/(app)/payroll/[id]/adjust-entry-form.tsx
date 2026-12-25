"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { adjustEntry, type FormState } from "@/features/payroll/actions";
import { Button, Input } from "@/components/ui";

export function AdjustEntryForm({ entryId, adjustments, notes }: { entryId: string; adjustments: number; notes: string | null }) {
  const t = useTranslations("payroll");
  const [state, action, pending] = useActionState<FormState, FormData>(adjustEntry, undefined);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="entry_id" value={entryId} />
      <div className="flex items-center gap-1">
        <Input name="adjustments" type="number" step="0.01" defaultValue={adjustments} className="w-24 text-xs" dir="ltr" aria-label={t("adjustments")} />
        <Input name="adjustment_notes" defaultValue={notes ?? ""} placeholder={t("adjustmentNotes")} className="w-32 text-xs" maxLength={500} />
        <Button type="submit" size="sm" variant="ghost" disabled={pending} loading={pending}>
          {t("save")}
        </Button>
      </div>
      {state?.error && <p className="text-xs text-red-600">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</p>}
    </form>
  );
}
