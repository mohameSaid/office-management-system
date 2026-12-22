"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { login } from "@/features/auth/actions";
import { Alert, Card, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function LoginForm({ initialError }: { initialError?: string }) {
  const t = useTranslations();
  const [state, action] = useActionState(login, undefined);
  const error = state?.error ?? initialError;
  return (
    <Card>
      <form action={action} className="space-y-4">
        {error && <Alert>{t(`errors.${error}`)}</Alert>}
        <Field label={t("auth.username")}>
          <Input name="username" autoComplete="username" autoCapitalize="none" required dir="ltr" />
        </Field>
        <Field label={t("auth.password")}>
          <Input name="password" type="password" autoComplete="current-password" required dir="ltr" />
        </Field>
        <SubmitButton className="w-full">{t("auth.signIn")}</SubmitButton>
      </form>
    </Card>
  );
}
