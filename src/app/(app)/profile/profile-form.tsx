"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { updateProfile } from "@/features/profile/actions";
import { Card, Field, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function ProfileForm({ currentLocale }: { currentLocale: string }) {
  const t = useTranslations();
  const [, action] = useActionState(updateProfile, undefined);
  return (
    <Card className="max-w-md">
      <form action={action} className="space-y-4">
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
