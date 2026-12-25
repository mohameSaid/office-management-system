"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { submitWorkProof, type FormState } from "@/features/workproof/actions";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function WorkProofForm({ clients, today }: { clients: { id: string; name: string }[]; today: string }) {
  const t = useTranslations("workproof");
  const [state, action] = useActionState<FormState, FormData>(submitWorkProof, undefined);

  return (
    <Card title={t("submit")}>
      <form action={action} className="space-y-4">
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("date")} required>
            <Input name="date" type="date" required defaultValue={today} dir="ltr" />
          </Field>
          <Field label={t("hours")} required>
            <Input name="hours" type="number" step="0.5" min="0.5" max="24" required dir="ltr" />
          </Field>
        </div>
        <Field label={t("client")}>
          <Select name="client_id">
            <option value="">-</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("description")} required>
          <Textarea name="description" required maxLength={1000} />
        </Field>
        <SubmitButton>{t("submit")}</SubmitButton>
      </form>
    </Card>
  );
}
