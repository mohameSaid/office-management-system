/**
 * Time-zone helpers built on Intl only (no dependencies).
 * Calendar dates are plain "YYYY-MM-DD" strings; instants are Date objects (UTC inside).
 * Server code must never use Date#setHours / toISOString().slice(0, 10) for office dates:
 * the server usually runs in UTC while the office runs in e.g. Asia/Riyadh.
 */

export const DEFAULT_TIMEZONE = "Asia/Riyadh";

export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function partsIn(d: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(d);
  const v = (t: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { year: v("year"), month: v("month"), day: v("day"), hour: v("hour") % 24, minute: v("minute"), second: v("second") };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Calendar date (YYYY-MM-DD) of instant `d` in time zone `tz`. */
export function dateInTz(d: Date, tz: string): string {
  const p = partsIn(d, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Today's calendar date in `tz`. */
export function todayInTz(tz: string, now: Date = new Date()): string {
  return dateInTz(now, tz);
}

/** Wall-clock "HH:MM" of instant `d` in `tz`. */
export function timeInTz(d: Date, tz: string): string {
  const p = partsIn(d, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Offset of `tz` from UTC (ms) at instant `d`. Positive east of Greenwich. */
function offsetMs(d: Date, tz: string): number {
  const p = partsIn(d, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(d.getTime() / 1000) * 1000;
}

/** The UTC instant of wall-clock `date` (YYYY-MM-DD) + `time` (HH:MM) in `tz`. DST-safe. */
export function zonedToUtc(date: string, time: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh || 0, mm || 0);
  const first = offsetMs(new Date(guess), tz);
  let result = guess - first;
  const second = offsetMs(new Date(result), tz);
  if (second !== first) result = guess - second;
  return new Date(result);
}

/** Day of week (0 = Sunday) of a calendar date. Independent of any time zone. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Calendar arithmetic on YYYY-MM-DD strings. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Every calendar date from start to end inclusive (empty when end < start). */
export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end && out.length < 3700; d = addDays(d, 1)) out.push(d);
  return out;
}

/** First and last calendar date of a month (month is 1-12). */
export function monthBounds(year: number, month: number): { start: string; end: string } {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start: `${year}-${pad(month)}-01`, end: `${year}-${pad(month)}-${pad(last)}` };
}

/** Count of dates in [start, end] whose weekday is in `workingDays`. */
export function countWorkingDays(start: string, end: string, workingDays: number[]): number {
  return eachDate(start, end).filter((d) => workingDays.includes(weekdayOf(d))).length;
}

export const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
