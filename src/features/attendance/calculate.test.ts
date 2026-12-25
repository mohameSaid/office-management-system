import { describe, expect, it } from "vitest";
import { calculateAttendance } from "./calculate";

const settings = { start_time: "09:00", end_time: "17:00", grace_minutes: 15, max_late_minutes: 120 };
const TZ = "Asia/Riyadh"; // UTC+3, office 09:00 = 06:00 UTC

describe("calculateAttendance (office time zone)", () => {
  it("on time within grace is present", () => {
    const r = calculateAttendance(new Date("2026-03-10T06:10:00Z"), null, settings, TZ);
    expect(r).toMatchObject({ late_minutes: 0, status: "present" });
  });

  it("counts lateness against the office clock, not the server clock", () => {
    // 09:40 Riyadh = 06:40 UTC -> 40 minutes late
    const r = calculateAttendance(new Date("2026-03-10T06:40:00Z"), null, settings, TZ);
    expect(r).toMatchObject({ late_minutes: 40, status: "late" });
  });

  it("beyond max late is absent", () => {
    const r = calculateAttendance(new Date("2026-03-10T09:30:00Z"), null, settings, TZ);
    expect(r.status).toBe("absent");
  });

  it("computes overtime and early leave in office time", () => {
    const inAt = new Date("2026-03-10T06:00:00Z");
    expect(calculateAttendance(inAt, new Date("2026-03-10T15:30:00Z"), settings, TZ).overtime_minutes).toBe(90); // 18:30 local
    expect(calculateAttendance(inAt, new Date("2026-03-10T13:00:00Z"), settings, TZ).early_leave_minutes).toBe(60); // 16:00 local
  });
});
