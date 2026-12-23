import { describe, expect, it } from "vitest";
import { z } from "zod";
import { usernameSchema } from "../../lib/auth/username";

const optional = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

const updateSchema = z.object({
  id: z.string().uuid(),
  full_name_ar: z.string().trim().min(2).max(120),
  full_name_en: optional(120),
  role_id: z.string().uuid(),
});

const createSchema = z.object({
  username: usernameSchema,
  full_name_ar: z.string().trim().min(2).max(120),
  full_name_en: optional(120),
  role_id: z.string().uuid(),
  password: z.string().min(1).max(100),
  employee_code: optional(32),
  hire_date: optional(10),
  job_title: optional(100),
});

const UUID = "00000000-0000-0000-0000-000000000001";

describe("updateSchema", () => {
  it("accepts valid input", () => {
    const result = updateSchema.safeParse({
      id: UUID,
      full_name_ar: "أحمد",
      full_name_en: "Ahmed",
      role_id: UUID,
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing id", () => {
    expect(updateSchema.safeParse({ full_name_ar: "أحمد", role_id: UUID }).success).toBe(false);
  });

  it("rejects non-uuid id", () => {
    expect(updateSchema.safeParse({ id: "not-uuid", full_name_ar: "أحمد", role_id: UUID }).success).toBe(false);
  });

  it("rejects short full_name_ar", () => {
    expect(updateSchema.safeParse({ id: UUID, full_name_ar: "أ", role_id: UUID }).success).toBe(false);
  });

  it("allows omitted full_name_en", () => {
    const result = updateSchema.safeParse({ id: UUID, full_name_ar: "أحمد", role_id: UUID });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.full_name_en).toBeUndefined();
  });

  it("transforms empty full_name_en to undefined", () => {
    const result = updateSchema.safeParse({ id: UUID, full_name_ar: "أحمد", full_name_en: "", role_id: UUID });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.full_name_en).toBeUndefined();
  });
});

describe("createSchema", () => {
  const valid = {
    username: "ahmed.ali",
    full_name_ar: "أحمد",
    role_id: UUID,
    password: "secret123",
  };

  it("accepts valid input", () => {
    expect(createSchema.safeParse(valid).success).toBe(true);
  });

  it("normalizes username to lowercase", () => {
    const result = createSchema.safeParse({ ...valid, username: "Ahmed.Ali" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.username).toBe("ahmed.ali");
  });

  it("rejects empty password", () => {
    expect(createSchema.safeParse({ ...valid, password: "" }).success).toBe(false);
  });

  it("rejects password over 100 chars", () => {
    expect(createSchema.safeParse({ ...valid, password: "a".repeat(101) }).success).toBe(false);
  });

  it("accepts optional employee fields", () => {
    const result = createSchema.safeParse({ ...valid, employee_code: "EMP001", hire_date: "2024-01-01", job_title: "Dev" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.employee_code).toBe("EMP001");
      expect(result.data.hire_date).toBe("2024-01-01");
      expect(result.data.job_title).toBe("Dev");
    }
  });

  it("transforms empty optional fields to undefined", () => {
    const result = createSchema.safeParse({ ...valid, employee_code: "", hire_date: "", job_title: "" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.employee_code).toBeUndefined();
      expect(result.data.hire_date).toBeUndefined();
      expect(result.data.job_title).toBeUndefined();
    }
  });

  it("rejects invalid username with spaces", () => {
    expect(createSchema.safeParse({ ...valid, username: "has space" }).success).toBe(false);
  });
});
