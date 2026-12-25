"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { login } from "@/features/auth/actions";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function LoginForm({ initialError }: { initialError?: string }) {
  const t = useTranslations();
  const [state, action] = useActionState(login, undefined);
  const error = state?.error ?? initialError;
  return (
    <div>
      <h2 className="mb-1 text-2xl font-bold tracking-tight text-slate-900">
        {t("auth.signIn")}
      </h2>
      <p className="mb-6 text-sm text-slate-500">
        {t("common.appName")}
      </p>
      <form action={action} className="space-y-5">
        {error && <Alert>{t.has(`errors.${error}`) ? t(`errors.${error}`) : t("errors.generic")}</Alert>}
        <Field label={t("auth.username")}>
          <Input name="username" autoComplete="username" autoCapitalize="none" required dir="ltr" className="py-2.5" />
        </Field>
        <Field label={t("auth.password")}>
          <Input name="password" type="password" autoComplete="current-password" required dir="ltr" className="py-2.5" />
        </Field>
        <SubmitButton className="w-full" size="lg">{t("auth.signIn")}</SubmitButton>
      </form>
    </div>
  );
}
