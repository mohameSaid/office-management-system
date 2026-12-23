export type FieldDef =
  | { key: string; group: "general" | "security" | "attendance" | "payroll"; type: "bilingual" }
  | { key: string; group: "general" | "security" | "attendance" | "payroll"; type: "text" | "timezone" | "time" }
  | { key: string; group: "general" | "security" | "attendance" | "payroll"; type: "select"; options: string[] }
  | { key: string; group: "general" | "security" | "attendance" | "payroll"; type: "number"; min: number; max: number }
  | { key: string; group: "general" | "security" | "attendance" | "payroll"; type: "boolean" }
  | { key: string; group: "general" | "security" | "attendance" | "payroll"; type: "weekdays" };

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
  { key: "attendance.working_days", group: "attendance", type: "weekdays" },
  { key: "attendance.start_time", group: "attendance", type: "time" },
  { key: "attendance.end_time", group: "attendance", type: "time" },
  { key: "attendance.grace_minutes", group: "attendance", type: "number", min: 0, max: 120 },
  { key: "attendance.max_late_minutes", group: "attendance", type: "number", min: 0, max: 480 },
  { key: "attendance.require_photo", group: "attendance", type: "boolean" },
  { key: "attendance.require_gps", group: "attendance", type: "boolean" },
  { key: "attendance.allow_remote", group: "attendance", type: "boolean" },
  { key: "payroll.automatic_deductions_enabled", group: "payroll", type: "boolean" },
];

const WEEKDAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export { WEEKDAY_NAMES_EN };

/** Parse one field from submitted form data. Returns undefined when invalid. */
export function parseField(f: FieldDef, formData: FormData): unknown {
  if (f.type === "bilingual") {
    const ar = String(formData.get(`${f.key}.ar`) ?? "").trim().slice(0, 200);
    const en = String(formData.get(`${f.key}.en`) ?? "").trim().slice(0, 200);
    return { ar, en };
  }
  if (f.type === "boolean") {
    return formData.get(f.key) === "on" || formData.get(f.key) === "true";
  }
  if (f.type === "weekdays") {
    const days = formData.getAll(f.key).map(Number).filter((n) => n >= 0 && n <= 6);
    return days.length > 0 ? days : undefined;
  }
  if (f.type === "time") {
    const raw = String(formData.get(f.key) ?? "").trim();
    return /^\d{2}:\d{2}$/.test(raw) ? raw : undefined;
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
