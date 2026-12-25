import { describe, expect, it } from "vitest";
import { addDays, countWorkingDays, dateInTz, eachDate, monthBounds, timeInTz, todayInTz, weekdayOf, zonedToUtc } from "./time";

describe("time helpers", () => {
  it("dateInTz uses the office calendar date, not UTC", () => {
    // 22:30 UTC on Jan 31 is already Feb 1 01:30 in Riyadh (UTC+3)
    const d = new Date("2026-01-31T22:30:00Z");
    expect(dateInTz(d, "UTC")).toBe("2026-01-31");
    expect(dateInTz(d, "Asia/Riyadh")).toBe("2026-02-01");
    expect(todayInTz("Asia/Riyadh", d)).toBe("2026-02-01");
  });

  it("zonedToUtc converts office wall-clock time to an instant", () => {
    expect(zonedToUtc("2026-03-10", "09:00", "Asia/Riyadh").toISOString()).toBe("2026-03-10T06:00:00.000Z");
    expect(zonedToUtc("2026-03-10", "09:00", "UTC").toISOString()).toBe("2026-03-10T09:00:00.000Z");
  });

  it("zonedToUtc handles DST zones", () => {
    // New York: EST (UTC-5) in January, EDT (UTC-4) in July
    expect(zonedToUtc("2026-01-15", "09:00", "America/New_York").toISOString()).toBe("2026-01-15T14:00:00.000Z");
    expect(zonedToUtc("2026-07-15", "09:00", "America/New_York").toISOString()).toBe("2026-07-15T13:00:00.000Z");
  });

  it("timeInTz formats wall-clock time with a 24h clock", () => {
    expect(timeInTz(new Date("2026-03-10T21:05:00Z"), "Asia/Riyadh")).toBe("00:05");
  });

  it("calendar arithmetic is time-zone independent", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(weekdayOf("2026-12-25")).toBe(5); // Friday
    expect(eachDate("2026-01-30", "2026-02-02")).toEqual(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
    expect(eachDate("2026-02-02", "2026-01-30")).toEqual([]);
  });

  it("monthBounds returns the real last day", () => {
    expect(monthBounds(2026, 2)).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(monthBounds(2028, 2)).toEqual({ start: "2028-02-01", end: "2028-02-29" });
    expect(monthBounds(2026, 12)).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });

  it("countWorkingDays counts Sun-Thu weeks", () => {
    // Dec 2026: Sun-Thu working days
    expect(countWorkingDays("2026-12-01", "2026-12-31", [0, 1, 2, 3, 4])).toBe(23);
  });
});
