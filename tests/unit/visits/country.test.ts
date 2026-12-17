import { describe, expect, it } from "vitest";
import { countryOf, UNKNOWN_COUNTRY } from "@/lib/visits/country";

/*
 * The visitor's country (Admin v3, docs/admin-v3-plan.md decision 1): Vercel's
 * x-vercel-ip-country header, two capital letters, or "ZZ". A rough count only: the
 * database checks the code against its own ISO list (a well-formed but unknown code
 * such as "XK" becomes ZZ there).
 */
const h = (value?: string) => new Headers(value === undefined ? {} : { "x-vercel-ip-country": value });

describe("countryOf", () => {
  it("passes two capital letters through", () => {
    for (const c of ["US", "CA", "BD", "GB"]) expect(countryOf(h(c))).toBe(c);
  });

  it("is ZZ for a missing, empty, lower-case, too long, too short or odd value", () => {
    expect(UNKNOWN_COUNTRY).toBe("ZZ");
    for (const v of [undefined, "", "us", "Us", "USA", "U", "1A", "U$", "203.0.113.7", "US,CA"]) {
      expect(countryOf(h(v)), String(v)).toBe("ZZ");
    }
  });

  it("reads only that header: an address in another header changes nothing", () => {
    expect(countryOf(new Headers({ "x-real-ip": "203.0.113.7", "x-vercel-ip-country-region": "TX" }))).toBe("ZZ");
  });
});
