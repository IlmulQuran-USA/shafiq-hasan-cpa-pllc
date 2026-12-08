import { describe, expect, it } from "vitest";
import { FORM_ENV, formEnvProblems, TURNSTILE_TEST_KEY } from "@/lib/forms/launch-guard";

const real = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_live_value",
  RESEND_API_KEY: "re_live_value",
  LEADS_FROM_EMAIL: "Website <leads@mail.example.com>",
  LEADS_NOTIFY_EMAIL: "info@example.com",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAABkMYinukE8nzY",
  TURNSTILE_SECRET_KEY: "0x4AAAAAAABkMYinukE8nzYsecret",
};

describe("launch guard for the lead forms (production build)", () => {
  it("passes with every variable set to a real-looking value", () => {
    expect(formEnvProblems(real)).toEqual([]);
  });

  it("names each missing or blank variable, never a value", () => {
    for (const name of FORM_ENV) {
      const problems = formEnvProblems({ ...real, [name]: "  " });
      expect(problems).toEqual([`${name} is not set (lead forms).`]);
    }
    expect(formEnvProblems({})).toHaveLength(FORM_ENV.length);
  });

  it("refuses every documented Cloudflare Turnstile testing key", () => {
    const siteKeys = ["1x00000000000000000000AA", "2x00000000000000000000AB", "1x00000000000000000000BB", "2x00000000000000000000BB", "3x00000000000000000000FF"];
    const secrets = ["1x0000000000000000000000000000000AA", "2x0000000000000000000000000000000AA", "3x0000000000000000000000000000000AA"];
    for (const key of siteKeys) {
      expect(TURNSTILE_TEST_KEY.test(key)).toBe(true);
      const problems = formEnvProblems({ ...real, NEXT_PUBLIC_TURNSTILE_SITE_KEY: key });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/^NEXT_PUBLIC_TURNSTILE_SITE_KEY is a Cloudflare Turnstile testing key/);
      expect(problems[0]).not.toContain(key);
    }
    for (const key of secrets) {
      const problems = formEnvProblems({ ...real, TURNSTILE_SECRET_KEY: key });
      expect(problems).toHaveLength(1);
      expect(problems[0]).not.toContain(key);
    }
  });

  it("a real key is not mistaken for a testing key", () => {
    expect(TURNSTILE_TEST_KEY.test(real.NEXT_PUBLIC_TURNSTILE_SITE_KEY)).toBe(false);
  });
});
