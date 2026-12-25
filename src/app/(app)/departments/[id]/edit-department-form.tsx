"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { updateDepartment } from "@/features/departments/actions";
import { Alert, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

type Dept = { id: string; name_ar: string; name_en: string; manager_id: string | null };

export function EditDepartmentForm({ department, candidates }: { department: Dept; candidates: { id: string; label: string }[] }) {
  const t = useTranslations();
  const [state, action] = useActionState(updateDepartment, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={department.id} />
      {state?.error && <Alert>{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : t("errors.generic")}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("departments.nameAr")} required>
          <Input name="name_ar" required minLength={2} maxLength={120} defaultValue={department.name_ar} />
        </Field>
        <Field label={t("departments.nameEn")} required>
          <Input name="name_en" dir="ltr" required minLength={2} maxLength={120} defaultValue={department.name_en} />
        </Field>
        <Field label={t("departments.manager")} description={t("departments.managerHint")}>
          <Select name="manager_id" defaultValue={department.manager_id ?? ""}>
            <option value="">{t("departments.noManager")}</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </Select>
        </Field>
      </div>
      <SubmitButton>{t("common.save")}</SubmitButton>
    </form>
  );
}
