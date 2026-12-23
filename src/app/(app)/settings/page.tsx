import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { saveSettings } from "@/features/settings/actions";
import { SETTING_FIELDS } from "@/features/settings/fields";
import { Alert, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; field?: string }>;
}) {
  await requirePermission("settings.view");
  const [{ saved, error, field }, t, locale] = await Promise.all([searchParams, getTranslations("settings"), getLocale()]);
  const supabase = await createClient();

  const [{ data: rows }, { data: scheduled }] = await Promise.all([
    supabase.from("settings").select("key, value").in("key", SETTING_FIELDS.map((f) => f.key)),
    supabase
      .from("setting_versions")
      .select("setting_key, value, effective_from, reason")
      .gt("effective_from", new Date().toISOString())
      .order("effective_from"),
  ]);
  const values = new Map<string, unknown>((rows ?? []).map((r) => [r.key as string, r.value]));
  const groups = ["general", "security"] as const;

  return (
    <>
      <PageHeader title={t("title")} />
      <div className="mb-3 space-y-2">
        {saved && <Alert tone="green">{locale === "ar" ? "تم الحفظ بنجاح" : "Saved successfully"}</Alert>}
        {error && <Alert>{t("invalidField")} {field}</Alert>}
        <Alert tone="amber">{t("deductionsNote")}</Alert>
      </div>

      <form action={saveSettings} className="max-w-3xl space-y-4">
        {groups.map((g) => (
          <Card key={g} title={t(g)}>
            <div className="grid gap-4 sm:grid-cols-2">
              {SETTING_FIELDS.filter((f) => f.group === g).map((f) => {
                const label = t(`fields.${f.key}`);
                const v = values.get(f.key);
                if (f.type === "bilingual") {
                  const bi = v as { ar?: string; en?: string } | undefined;
                  return (
                    <div key={f.key} className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                      <Field label={`${label} (AR)`}><Input name={`${f.key}.ar`} defaultValue={bi?.ar ?? ""} /></Field>
                      <Field label={`${label} (EN)`}><Input name={`${f.key}.en`} defaultValue={bi?.en ?? ""} dir="ltr" /></Field>
                    </div>
                  );
                }
                if (f.type === "select") {
                  return (
                    <Field key={f.key} label={label}>
                      <Select name={f.key} defaultValue={String(v ?? f.options[0])}>
                        {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                      </Select>
                    </Field>
                  );
                }
                return (
                  <Field key={f.key} label={label}>
                    <Input
                      name={f.key}
                      type={f.type === "number" ? "number" : "text"}
                      defaultValue={String(v ?? "")}
                      min={f.type === "number" ? f.min : undefined}
                      max={f.type === "number" ? f.max : undefined}
                      dir="ltr"
                    />
                  </Field>
                );
              })}
            </div>
          </Card>
        ))}

        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("effectiveFrom")} hint={t("effectiveHint")}>
              <Input name="effective_from" type="datetime-local" dir="ltr" />
            </Field>
            <Field label={t("reason")}><Input name="reason" maxLength={300} /></Field>
          </div>
        </Card>
        <SubmitButton>{locale === "ar" ? "حفظ" : "Save"}</SubmitButton>
      </form>

      {(scheduled?.length ?? 0) > 0 && (
        <Card title={t("scheduled")} className="mt-6 max-w-3xl">
          <ul className="space-y-1 text-sm">
            {scheduled!.map((s, i) => (
              <li key={i} dir="ltr">
                {new Date(s.effective_from).toLocaleString()} · {s.setting_key} = {JSON.stringify(s.value)}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
