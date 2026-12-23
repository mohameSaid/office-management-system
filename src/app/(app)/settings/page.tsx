import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/session";
import { saveSettings } from "@/features/settings/actions";
import { SETTING_FIELDS, WEEKDAY_NAMES_EN } from "@/features/settings/fields";
import { Alert, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { Settings2, Clock, DollarSign } from "lucide-react";

const WEEKDAY_NAMES_AR = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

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
  const groups = ["general", "security", "attendance", "payroll"] as const;

  const groupIcons = {
    general: Settings2,
    security: Settings2,
    attendance: Clock,
    payroll: DollarSign,
  };

  const weekdayNames = locale === "ar" ? WEEKDAY_NAMES_AR : WEEKDAY_NAMES_EN;

  return (
    <>
      <PageHeader title={t("title")} />
      <div className="mb-4 space-y-3">
        {saved && <Alert tone="green">{locale === "ar" ? "تم الحفظ بنجاح" : "Saved successfully"}</Alert>}
        {error && <Alert>{t("invalidField")} {field}</Alert>}
        <Alert tone="amber">{t("deductionsNote")}</Alert>
      </div>

      <form action={saveSettings} className="max-w-3xl space-y-5">
        {groups.map((g) => {
          const Icon = groupIcons[g];
          const fields = SETTING_FIELDS.filter((f) => f.group === g);
          if (fields.length === 0) return null;
          return (
            <Card key={g}>
              <div className="mb-4 flex items-center gap-2">
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${g === "attendance" ? "bg-blue-50" : g === "payroll" ? "bg-emerald-50" : "bg-primary-50"}`}>
                  <Icon className={`h-4 w-4 ${g === "attendance" ? "text-blue-600" : g === "payroll" ? "text-emerald-600" : "text-primary-600"}`} />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">{t(g)}</h3>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {fields.map((f) => {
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
                  if (f.type === "boolean") {
                    const checked = v === true || v === "true";
                    return (
                      <Field key={f.key} label={label}>
                        <label className="inline-flex cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            name={f.key}
                            defaultChecked={checked}
                            className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                          />
                          <span className="text-sm text-slate-600">
                            {checked
                              ? (locale === "ar" ? "مفعّل" : "Enabled")
                              : (locale === "ar" ? "معطّل" : "Disabled")}
                          </span>
                        </label>
                      </Field>
                    );
                  }
                  if (f.type === "weekdays") {
                    const selectedDays = Array.isArray(v) ? (v as number[]) : [0, 1, 2, 3, 4];
                    return (
                      <div key={f.key} className="sm:col-span-2">
                        <Field label={label}>
                          <div className="flex flex-wrap gap-2">
                            {weekdayNames.map((name, i) => (
                              <label key={i} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm transition-colors has-[:checked]:border-primary-300 has-[:checked]:bg-primary-50 has-[:checked]:text-primary-700">
                                <input
                                  type="checkbox"
                                  name={f.key}
                                  value={i}
                                  defaultChecked={selectedDays.includes(i)}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                />
                                {name}
                              </label>
                            ))}
                          </div>
                        </Field>
                      </div>
                    );
                  }
                  if (f.type === "time") {
                    return (
                      <Field key={f.key} label={label}>
                        <Input name={f.key} type="time" defaultValue={String(v ?? "").replace(/"/g, "")} dir="ltr" />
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
          );
        })}

        <Card>
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50">
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">{locale === "ar" ? "جدولة" : "Scheduling"}</h3>
          </div>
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
          <ul className="space-y-2 text-sm">
            {scheduled!.map((s, i) => (
              <li key={i} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2" dir="ltr">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-medium">{new Date(s.effective_from).toLocaleString()}</span>
                <span className="text-slate-400">·</span>
                <span>{s.setting_key} = {JSON.stringify(s.value)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
