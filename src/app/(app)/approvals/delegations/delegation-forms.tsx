"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createDelegation, endDelegation, type FormState } from "@/features/approvals/delegation-actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

export function CreateDelegationForm({ people, today }: { people: { id: string; label: string }[]; today: string }) {
  const t = useTranslations("approvals");
  const te = useTranslations("errors");
  const [state, action, pending] = useActionState<FormState, FormData>(createDelegation, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert tone="red">{te.has(state.error) ? te(state.error) : te("generic")}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("delegate")} required>
          <Select name="delegate_id" required defaultValue="">
            <option value="" disabled>—</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("delegationScope")}>
          <Select name="entity_type" defaultValue="">
            <option value="">{t("allRequestTypes")}</option>
            {["leave_request", "expense", "permission_request"].map((e) => (
              <option key={e} value={e}>{t(`entities.${e}`)}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("from")} required>
          <Input name="start_date" type="date" required defaultValue={today} dir="ltr" />
        </Field>
        <Field label={t("to")} required>
          <Input name="end_date" type="date" required defaultValue={today} dir="ltr" />
        </Field>
      </div>
      <Button type="submit" disabled={pending} loading={pending}>{t("createDelegation")}</Button>
    </form>
  );
}

export function EndDelegationButton({ id }: { id: string }) {
  const t = useTranslations("approvals");
  const te = useTranslations("errors");
  const [state, action, pending] = useActionState<FormState, FormData>(endDelegation, undefined);
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} loading={pending}>{t("endDelegation")}</Button>
      {state?.error && <span className="text-xs text-red-600">{te.has(state.error) ? te(state.error) : te("generic")}</span>}
    </form>
  );
}
