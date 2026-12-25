"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { updateProfile } from "@/features/profile/actions";
import { Alert, Card, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function ProfileForm({
  currentLocale,
  fullNameAr,
  fullNameEn,
}: {
  currentLocale: string;
  fullNameAr: string;
  fullNameEn: string | null;
}) {
  const t = useTranslations();
  const [state, action] = useActionState(updateProfile, undefined);
  return (
    <Card className="max-w-md">
      <form action={action} className="space-y-4">
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <Field label={t("profile.fullNameAr")} required>
          <Input name="full_name_ar" defaultValue={fullNameAr} required minLength={2} maxLength={120} />
        </Field>
        <Field label={t("profile.fullNameEn")}>
          <Input name="full_name_en" defaultValue={fullNameEn ?? ""} maxLength={120} dir="ltr" />
        </Field>
        <Field label={t("profile.language")}>
          <Select name="preferred_locale" defaultValue={currentLocale}>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </Select>
        </Field>
        <SubmitButton>{t("common.save")}</SubmitButton>
      </form>
    </Card>
  );
}
