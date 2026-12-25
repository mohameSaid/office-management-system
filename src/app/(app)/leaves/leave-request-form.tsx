"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { requestLeave, type FormState } from "@/features/leaves/actions";
import { Alert, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function LeaveRequestForm({ leaveTypes }: { leaveTypes: { id: string; name: string }[] }) {
  const t = useTranslations("leaves");
  const [state, action, pending] = useActionState<FormState, FormData>(requestLeave, undefined);

  return (
    <Card title={t("requestLeave")}>
      <form action={action} className="space-y-4">
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <Field label={t("leaveType")} required>
          <Select name="leave_type_id" required>
            <option value="">{t("leaveType")}</option>
            {leaveTypes.map((lt) => (
              <option key={lt.id} value={lt.id}>{lt.name}</option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("startDate")} required>
            <Input name="start_date" type="date" required dir="ltr" />
          </Field>
          <Field label={t("endDate")} required>
            <Input name="end_date" type="date" required dir="ltr" />
          </Field>
        </div>
        <Field label={t("reason")}>
          <Textarea name="reason" maxLength={500} />
        </Field>
        <SubmitButton>{t("requestLeave")}</SubmitButton>
      </form>
    </Card>
  );
}
