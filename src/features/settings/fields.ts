export type FieldDef =
  | { key: string; group: "general" | "security"; type: "bilingual" }
  | { key: string; group: "general" | "security"; type: "text" | "timezone" }
  | { key: string; group: "general" | "security"; type: "select"; options: string[] }
  | { key: string; group: "general" | "security"; type: "number"; min: number; max: number };

export const SETTING_FIELDS: FieldDef[] = [
  { key: "general.office_name", group: "general", type: "bilingual" },
  { key: "general.currency", group: "general", type: "text" },
  { key: "general.timezone", group: "general", type: "timezone" },
  { key: "general.default_locale", group: "general", type: "select", options: ["ar", "en"] },
  { key: "general.date_format", group: "general", type: "select", options: ["yyyy-MM-dd", "dd/MM/yyyy", "MM/dd/yyyy"] },
  { key: "general.attachment_max_mb", group: "general", type: "number", min: 1, max: 100 },
  { key: "general.retention_months", group: "general", type: "number", min: 1, max: 600 },
  { key: "security.password_min_length", group: "security", type: "number", min: 6, max: 64 },
  { key: "security.max_failed_attempts", group: "security", type: "number", min: 3, max: 20 },
  { key: "security.lockout_minutes", group: "security", type: "number", min: 1, max: 1440 },
];

/** Parse one field from submitted form data. Returns undefined when invalid. */
export function parseField(f: FieldDef, formData: FormData): unknown {
  if (f.type === "bilingual") {
    const ar = String(formData.get(`${f.key}.ar`) ?? "").trim().slice(0, 200);
    const en = String(formData.get(`${f.key}.en`) ?? "").trim().slice(0, 200);
    return { ar, en };
  }
  const raw = String(formData.get(f.key) ?? "").trim();
  if (f.type === "number") {
    const n = Number(raw);
    return Number.isInteger(n) && n >= f.min && n <= f.max ? n : undefined;
  }
  if (f.type === "select") return f.options.includes(raw) ? raw : undefined;
  if (f.type === "timezone") {
    try {
      new Intl.DateTimeFormat("en", { timeZone: raw });
      return raw;
    } catch {
      return undefined;
    }
  }
  return raw.length > 0 && raw.length <= 8 ? raw.toUpperCase() : undefined;
}
