"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { requestPermission, type FormState } from "@/features/permission-requests/actions";
import { Alert, Card, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function PermissionRequestForm() {
  const t = useTranslations("permissionRequests");
  const [state, action, pending] = useActionState<FormState, FormData>(requestPermission, undefined);

  return (
    <Card title={t("request")}>
      <form action={action} className="space-y-4">
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <Field label={t("date")} required>
          <Input name="date" type="date" required dir="ltr" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("startTime")} required>
            <Input name="start_time" type="time" required dir="ltr" />
          </Field>
          <Field label={t("endTime")} required>
            <Input name="end_time" type="time" required dir="ltr" />
          </Field>
        </div>
        <Field label={t("reason")} required>
          <Textarea name="reason" required maxLength={500} />
        </Field>
        <SubmitButton>{t("request")}</SubmitButton>
      </form>
    </Card>
  );
}
