"use client";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { updateUser } from "@/features/users/actions";
import { Alert, Card, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

type Profile = { id: string; username: string; full_name_ar: string; full_name_en: string | null; role_id: string };
type Role = { id: string; key: string; name_ar: string; name_en: string };

export function EditUserForm({ profile, roles }: { profile: Profile; roles: Role[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const [state, action] = useActionState(updateUser, undefined);
  return (
    <Card className="max-w-2xl">
      <form action={action} className="space-y-4">
        <input type="hidden" name="id" value={profile.id} />
        {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("users.fullNameAr")}>
            <Input name="full_name_ar" required defaultValue={profile.full_name_ar} />
          </Field>
          <Field label={t("users.fullNameEn")}>
            <Input name="full_name_en" dir="ltr" defaultValue={profile.full_name_en ?? ""} />
          </Field>
          <Field label={t("users.username")}>
            <Input value={profile.username} disabled dir="ltr" />
          </Field>
          <Field label={t("users.role")}>
            <Select name="role_id" required defaultValue={profile.role_id}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{locale === "ar" ? r.name_ar : r.name_en}</option>
              ))}
            </Select>
          </Field>
        </div>
        <SubmitButton>{t("common.save")}</SubmitButton>
      </form>
    </Card>
  );
}
