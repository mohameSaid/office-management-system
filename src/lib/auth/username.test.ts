import { describe, expect, it } from "vitest";
import { usernameSchema, usernameToEmail } from "./username";

describe("username", () => {
  it("normalizes and validates", () => {
    expect(usernameSchema.parse("  Ahmed.Ali ")).toBe("ahmed.ali");
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("has space").success).toBe(false);
    expect(usernameSchema.safeParse("a@b.com").success).toBe(false);
  });
  it("maps to a hidden internal email", () => {
    expect(usernameToEmail("Sara", "users.internal")).toBe("sara@users.internal");
  });
});
