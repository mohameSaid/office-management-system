import { describe, expect, it } from "vitest";
import { parseField, type FieldDef } from "./fields";

function fd(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.append(k, v);
  return f;
}

describe("parseField", () => {
  describe("bilingual", () => {
    const field: FieldDef = { key: "general.office_name", group: "general", type: "bilingual" };

    it("returns { ar, en } from form data", () => {
      const result = parseField(field, fd({ "general.office_name.ar": "مكتب", "general.office_name.en": "Office" }));
      expect(result).toEqual({ ar: "مكتب", en: "Office" });
    });

    it("trims whitespace", () => {
      const result = parseField(field, fd({ "general.office_name.ar": "  مكتب  ", "general.office_name.en": "  Office  " }));
      expect(result).toEqual({ ar: "مكتب", en: "Office" });
    });

    it("returns empty strings when missing", () => {
      const result = parseField(field, fd({}));
      expect(result).toEqual({ ar: "", en: "" });
    });

    it("truncates to 200 chars", () => {
      const long = "a".repeat(250);
      const result = parseField(field, fd({ "general.office_name.ar": long, "general.office_name.en": long })) as { ar: string; en: string };
      expect(result.ar.length).toBe(200);
      expect(result.en.length).toBe(200);
    });
  });

  describe("number", () => {
    const field: FieldDef = { key: "security.password_min_length", group: "security", type: "number", min: 6, max: 64 };

    it("parses valid integer in range", () => {
      expect(parseField(field, fd({ "security.password_min_length": "8" }))).toBe(8);
    });

    it("accepts boundary values", () => {
      expect(parseField(field, fd({ "security.password_min_length": "6" }))).toBe(6);
      expect(parseField(field, fd({ "security.password_min_length": "64" }))).toBe(64);
    });

    it("rejects below min", () => {
      expect(parseField(field, fd({ "security.password_min_length": "5" }))).toBeUndefined();
    });

    it("rejects above max", () => {
      expect(parseField(field, fd({ "security.password_min_length": "65" }))).toBeUndefined();
    });

    it("rejects non-integer", () => {
      expect(parseField(field, fd({ "security.password_min_length": "8.5" }))).toBeUndefined();
    });

    it("rejects non-numeric", () => {
      expect(parseField(field, fd({ "security.password_min_length": "abc" }))).toBeUndefined();
    });
  });

  describe("select", () => {
    const field: FieldDef = { key: "general.default_locale", group: "general", type: "select", options: ["ar", "en"] };

    it("accepts valid option", () => {
      expect(parseField(field, fd({ "general.default_locale": "ar" }))).toBe("ar");
      expect(parseField(field, fd({ "general.default_locale": "en" }))).toBe("en");
    });

    it("rejects invalid option", () => {
      expect(parseField(field, fd({ "general.default_locale": "fr" }))).toBeUndefined();
    });

    it("rejects empty string", () => {
      expect(parseField(field, fd({ "general.default_locale": "" }))).toBeUndefined();
    });
  });

  describe("timezone", () => {
    const field: FieldDef = { key: "general.timezone", group: "general", type: "timezone" };

    it("accepts valid IANA timezone", () => {
      expect(parseField(field, fd({ "general.timezone": "Asia/Riyadh" }))).toBe("Asia/Riyadh");
    });

    it("accepts UTC", () => {
      expect(parseField(field, fd({ "general.timezone": "UTC" }))).toBe("UTC");
    });

    it("rejects invalid timezone", () => {
      expect(parseField(field, fd({ "general.timezone": "Invalid/Zone" }))).toBeUndefined();
    });
  });

  describe("text (currency)", () => {
    const field: FieldDef = { key: "general.currency", group: "general", type: "text" };

    it("uppercases and returns valid text", () => {
      expect(parseField(field, fd({ "general.currency": "sar" }))).toBe("SAR");
    });

    it("rejects empty string", () => {
      expect(parseField(field, fd({ "general.currency": "" }))).toBeUndefined();
    });

    it("rejects string longer than 8 chars", () => {
      expect(parseField(field, fd({ "general.currency": "ABCDEFGHI" }))).toBeUndefined();
    });
  });
});
