import { describe, expect, it } from "vitest";
import { FIELD_LIMITS } from "@/lib/forms/limits";
import { fieldErrors, leadSchema } from "@/lib/forms/schema";
import { options, site, validCallback, validContact, validHome } from "./fixtures";

const schema = leadSchema(options);
const errorsOf = (input: unknown) => {
  const r = schema.safeParse(input);
  return r.success ? {} : fieldErrors(r.error.issues);
};

describe("lead schema (one schema, browser and server)", () => {
  it("accepts a valid lead of each variant", () => {
    for (const lead of [validContact, validHome, validCallback]) expect(schema.safeParse(lead).success).toBe(true);
  });

  it("options come from content/site.json: industry is Individual / Family, A–Z, Other", () => {
    expect(options.service).toEqual(site.form.service_options);
    expect(options.preferred).toEqual(["Phone", "Email", "Zoom"]);
    expect(options.bestTime).toEqual(["Any time", "Morning", "Afternoon"]);
    expect(options.industry[0]).toBe("Individual / Family");
    expect(options.industry.at(-1)).toBe("Other");
    const middle = options.industry.slice(1, -1);
    expect(middle).toEqual([...middle].sort((a, b) => a.localeCompare(b, "en")));
  });

  it("required fields: an empty or missing value is 'required' (or 'choose' for a choice)", () => {
    expect(errorsOf({ ...validContact, first_name: "  ", last_name: "", email: "", phone: "" })).toEqual({
      first_name: "required",
      last_name: "required",
      email: "required",
      phone: "required",
    });
    expect(errorsOf({ ...validHome, service: "", preferred_contact: "" })).toEqual({ service: "choose", preferred_contact: "choose" });
    const noName: Partial<typeof validCallback> = { ...validCallback };
    delete noName.name;
    expect(errorsOf(noName)).toEqual({ name: "required" });
  });

  it("every select and radio value must be one of the content options", () => {
    expect(errorsOf({ ...validContact, service: "Crypto mining" })).toEqual({ service: "choose" });
    expect(errorsOf({ ...validContact, preferred_contact: "WhatsApp" })).toEqual({ preferred_contact: "choose" });
    expect(errorsOf({ ...validContact, industry: "Unknown industry" })).toEqual({ industry: "choose" });
    expect(errorsOf({ ...validContact, heard_about: "TV" })).toEqual({ heard_about: "choose" });
    expect(errorsOf({ ...validCallback, best_time: "Midnight" })).toEqual({ best_time: "choose" });
    // Optional choices may be left empty.
    expect(errorsOf({ ...validContact, industry: "", heard_about: "" })).toEqual({});
    expect(errorsOf({ ...validCallback, best_time: "" })).toEqual({});
  });

  it("email and phone formats", () => {
    expect(errorsOf({ ...validHome, email: "not-an-email" })).toEqual({ email: "email" });
    // The address becomes Reply-To: no lists, quoted names or angle brackets.
    for (const bad of ["a,b@example.com", "a@example.com;b@x.co", "Name <a@example.com>", '"a"@example.com', "a@(x).com", String.raw`a\b@example.com`]) {
      expect(errorsOf({ ...validHome, email: bad })).toEqual({ email: "email" });
    }
    // Nothing a mailto: link would read as more headers or a body (owner decision, Phase 6).
    for (const bad of ["a?bcc=x@example.com", "a&b@example.com", "a=b@example.com", "a%40b@example.com", "a#b@example.com", "a@exam?ple.com", "a@example.com?bcc=b@x.co"]) {
      expect(errorsOf({ ...validHome, email: bad }), bad).toEqual({ email: "email" });
    }
    expect(errorsOf({ ...validHome, email: "first.last+tax@mail.example.co" })).toEqual({});
    expect(errorsOf({ ...validHome, email: "o'neil_j-r@sub-domain.example.com" })).toEqual({});
    expect(errorsOf({ ...validHome, phone: "call me" })).toEqual({ phone: "phone" });
    expect(errorsOf({ ...validHome, phone: "12345" })).toEqual({ phone: "phone" });
    expect(errorsOf({ ...validHome, phone: "1234567890123456" })).toEqual({ phone: "phone" });
    expect(errorsOf({ ...validHome, phone: "214.555.0100" })).toEqual({});
  });

  it("length limits from src/lib/forms/limits.ts, each within the table's check", () => {
    // Table checks: first/last name 100, company 150, email 200, phone 50, message 5000.
    expect(FIELD_LIMITS.name).toBeLessThanOrEqual(100);
    expect(FIELD_LIMITS.company).toBeLessThanOrEqual(150);
    expect(FIELD_LIMITS.email).toBeLessThanOrEqual(200);
    expect(FIELD_LIMITS.phone).toBeLessThanOrEqual(50);
    expect(FIELD_LIMITS.message).toBeLessThanOrEqual(5000);

    const long = (n: number) => "a".repeat(n);
    expect(errorsOf({ ...validContact, first_name: long(FIELD_LIMITS.name + 1) })).toEqual({ first_name: "too_long" });
    expect(errorsOf({ ...validContact, company: long(FIELD_LIMITS.company + 1) })).toEqual({ company: "too_long" });
    expect(errorsOf({ ...validContact, message: long(FIELD_LIMITS.message + 1) })).toEqual({ message: "too_long" });
    expect(errorsOf({ ...validContact, email: `${long(FIELD_LIMITS.email)}@example.com` })).toEqual({ email: "too_long" });
    expect(errorsOf({ ...validContact, message: long(FIELD_LIMITS.message) })).toEqual({});
  });

  it("one-line fields lose line breaks (header safety); the message keeps them", () => {
    const r = schema.safeParse({ ...validContact, first_name: " Ada\r\nBcc: x@evil.test ", message: "Line 1\r\nLine 2" });
    expect(r.success).toBe(true);
    if (!r.success || r.data.form !== "contact") return;
    expect(r.data.first_name).toBe("Ada Bcc: x@evil.test");
    expect(r.data.message).toBe("Line 1\nLine 2");
  });

  it("no extra fields: an SSN, date of birth, address or file field is refused", () => {
    for (const extra of ["ssn", "date_of_birth", "address", "file"]) {
      const r = schema.safeParse({ ...validContact, [extra]: "x" });
      expect(r.success).toBe(false);
    }
    // A field of another variant is refused too.
    expect(schema.safeParse({ ...validCallback, email: "a@b.co" }).success).toBe(false);
  });

  it("an unknown form name is refused", () => {
    expect(schema.safeParse({ ...validHome, form: "admin" }).success).toBe(false);
    expect(errorsOf({ ...validHome, form: "admin" })).toHaveProperty("form");
  });

  it("fieldErrors keeps the first error per field and maps unknown messages to 'required'", () => {
    expect(
      fieldErrors([
        { path: ["email"], message: "email" },
        { path: ["email"], message: "too_long" },
        { path: ["name"], message: "Invalid input" },
      ]),
    ).toEqual({ email: "email", name: "required" });
  });
});

describe("lead schema: hostile input", () => {
  it("a huge email-like value is refused quickly (no slow pattern before the spam check)", () => {
    const huge = `a@${".".repeat(200_000)} x`;
    const t0 = performance.now();
    expect(errorsOf({ ...validHome, email: huge, phone: `1${" 2".repeat(100_000)}` })).toEqual({ email: "too_long", phone: "too_long" });
    expect(performance.now() - t0).toBeLessThan(200);
  });

  it("control characters and direction overrides are removed; line breaks in a message are kept", () => {
    const r = schema.safeParse({ ...validContact, first_name: "Jo\u0000hn\u202E", message: "Line one\r\nLine\u0007 two" });
    expect(r.success).toBe(true);
    if (r.success && r.data.form === "contact") {
      expect(r.data.first_name).toBe("John");
      expect(r.data.message).toBe("Line one\nLine two");
    }
  });
});
