import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { localName } from "@/lib/utils";
import { Select } from "@/components/ui";

export const isUuid = (v: string | undefined | null): v is string => !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** "All departments" + active departments, for GET filter forms (name="dept"). */
export async function DepartmentSelect({ value, className }: { value?: string; className?: string }) {
  const [t, locale, supabase] = await Promise.all([getTranslations("employees"), getLocale(), createClient()]);
  const { data } = await supabase.from("departments").select("id, name_ar, name_en").eq("is_active", true).order("name_en");
  if (!data || data.length === 0) return null;
  return (
    <Select name="dept" defaultValue={isUuid(value) ? value : ""} className={className ?? "w-48"} aria-label={t("department")}>
      <option value="">{t("allDepartments")}</option>
      {data.map((d) => (
        <option key={d.id} value={d.id}>{localName(d, locale)}</option>
      ))}
    </Select>
  );
}
