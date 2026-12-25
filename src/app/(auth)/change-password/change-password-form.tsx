"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { changePassword } from "@/features/auth/actions";
import { Alert, Card, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function ChangePasswordForm() {
  const t = useTranslations();
  const [state, action] = useActionState(changePassword, undefined);
  return (
    <Card title={t("auth.changePasswordTitle")}>
      <form action={action} className="space-y-4">
        <p className="text-sm text-slate-600">{t("auth.changePasswordHint")}</p>
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <Field label={t("auth.newPassword")}>
          <Input name="password" type="password" autoComplete="new-password" required dir="ltr" />
        </Field>
        <Field label={t("auth.confirmPassword")}>
          <Input name="confirm" type="password" autoComplete="new-password" required dir="ltr" />
        </Field>
        <SubmitButton className="w-full">{t("auth.update")}</SubmitButton>
      </form>
    </Card>
  );
}
