"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { assignEmployee, type FormState } from "@/features/clients/actions";
import { Alert, Button, Field, Select } from "@/components/ui";

export function AssignEmployeeForm({ clientId, people }: { clientId: string; people: { id: string; label: string }[] }) {
  const t = useTranslations("clients");
  const [state, action, pending] = useActionState<FormState, FormData>(assignEmployee, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="client_id" value={clientId} />
      {state?.error && <Alert tone="red">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("employee")} required>
          <Select name="employee_id" required defaultValue="" className="w-64">
            <option value="" disabled>—</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("role")}>
          <Select name="role" defaultValue="member" className="w-36">
            {["lead", "member", "support"].map((r) => (
              <option key={r} value={r}>{t(`roles.${r}`)}</option>
            ))}
          </Select>
        </Field>
        <Button type="submit" disabled={pending} loading={pending}>{t("assign")}</Button>
      </div>
    </form>
  );
}
