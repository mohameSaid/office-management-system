"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { saveClient, type FormState } from "@/features/clients/actions";
import { Alert, Card, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function ClientForm({ client }: { client?: { id: string; name_ar: string; name_en: string | null; contact_person: string | null; phone: string | null; email: string | null; address: string | null; notes: string | null } }) {
  const t = useTranslations("clients");
  const tc = useTranslations("common");
  const [state, action] = useActionState<FormState, FormData>(saveClient, undefined);

  return (
    <Card className="max-w-2xl">
      <form action={action} className="space-y-4">
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        {client && <input type="hidden" name="id" value={client.id} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("nameAr")} required>
            <Input name="name_ar" defaultValue={client?.name_ar ?? ""} required />
          </Field>
          <Field label={t("nameEn")}>
            <Input name="name_en" defaultValue={client?.name_en ?? ""} dir="ltr" />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("contactPerson")}>
            <Input name="contact_person" defaultValue={client?.contact_person ?? ""} />
          </Field>
          <Field label={t("phone")}>
            <Input name="phone" defaultValue={client?.phone ?? ""} dir="ltr" />
          </Field>
        </div>
        <Field label={t("email")}>
          <Input name="email" type="email" defaultValue={client?.email ?? ""} dir="ltr" />
        </Field>
        <Field label={t("address")}>
          <Textarea name="address" defaultValue={client?.address ?? ""} />
        </Field>
        <Field label={t("notes")}>
          <Textarea name="notes" defaultValue={client?.notes ?? ""} maxLength={1000} />
        </Field>
        <SubmitButton>{tc("save")}</SubmitButton>
      </form>
    </Card>
  );
}
