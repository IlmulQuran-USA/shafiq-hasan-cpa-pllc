import { describe, expect, it } from "vitest";
import type { FieldValues, ResolverOptions } from "react-hook-form";
import { leadResolver } from "@/lib/forms/resolver";
import { leadSchema } from "@/lib/forms/schema";
import { options, validCallback, validHome } from "./fixtures";

const resolver = leadResolver<FieldValues>(leadSchema(options));
const run = (values: FieldValues) => resolver(values, undefined, {} as ResolverOptions<FieldValues>);

describe("lead resolver (the browser check, same schema as the server)", () => {
  it("valid: the parsed values (spaces trimmed and collapsed), no errors", async () => {
    const r = await run({ ...validHome, name: "  Jane   Doe " });
    expect(r.errors).toEqual({});
    expect(r.values).toMatchObject({ form: "home", name: "Jane Doe" });
  });

  it("invalid: one error per field, its message an error code, no values", async () => {
    const r = await run({ ...validHome, name: "", email: "not-an-email", service: "Something else" });
    expect(r.values).toEqual({});
    expect(r.errors).toEqual({
      name: { type: "validate", message: "required" },
      email: { type: "validate", message: "email" },
      service: { type: "validate", message: "choose" },
    });
  });

  it("a field the variant does not have is refused, not passed on", async () => {
    const r = await run({ ...validCallback, preferred_contact: undefined });
    expect(Object.keys(r.errors)).not.toHaveLength(0);
  });
});
