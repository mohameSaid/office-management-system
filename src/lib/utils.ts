import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** PostgREST returns embedded rows as an object or a one-element array depending on the FK. */
export const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

type Named = { full_name_ar: string; full_name_en?: string | null };

/** Localized person name: Arabic name in "ar", English (falling back to Arabic) otherwise. */
export function displayName(p: Named | null | undefined, locale: string, fallback = "-"): string {
  if (!p) return fallback;
  return locale === "ar" ? p.full_name_ar : p.full_name_en || p.full_name_ar;
}

/** Localized name for rows with name_ar / name_en (departments, clients, types...). */
export function localName(r: { name_ar: string; name_en?: string | null } | null | undefined, locale: string, fallback = "-"): string {
  if (!r) return fallback;
  return locale === "ar" ? r.name_ar : r.name_en || r.name_ar;
}

/**
 * Make a free-text search term safe to embed in a PostgREST `or=(...)` / ilike filter.
 * Commas, parentheses, quotes and wildcards would otherwise break the filter syntax.
 */
export function sanitizeSearch(q: string | undefined | null): string {
  return (q ?? "").replace(/[,()"'%*\:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 64);
}

const numberLocale = (locale: string) => (locale === "ar" ? "ar-EG" : "en-US");

/** Amount with two decimals, optionally followed by the currency code. */
export function formatMoney(n: number | string | null | undefined, locale: string, currency?: string): string {
  const s = Number(n ?? 0).toLocaleString(numberLocale(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${s} ${currency}` : s;
}

/** "March 2026" / "مارس 2026" for a payroll month (1-12), independent of the server time zone. */
export function monthLabel(year: number, month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 15)),
  );
}
