import { describe, expect, it } from "vitest";
import {
  ADMIN_ENV,
  adminEnvProblems,
  FORM_ENV,
  formEnvProblems,
  JOB_ENV,
  jobEnvProblems,
  TURNSTILE_TEST_KEY,
} from "@/lib/forms/launch-guard";

const real = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  SUPABASE_SECRET_KEY: "stub-secret",
  RESEND_API_KEY: "re_live_value",
  LEADS_FROM_EMAIL: "Website <leads@mail.example.com>",
  LEADS_NOTIFY_EMAIL: "info@example.com",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAABkMYinukE8nzY",
  TURNSTILE_SECRET_KEY: "stub-secret",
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

describe("launch guard for the staff admin (production build)", () => {
  const admin = {
    ...real,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_live_value",
    NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY: "0x4AAAAAAABkMYinukE8nzZ",
  };

  it("passes with the admin variables set and a hosted project address", () => {
    expect(adminEnvProblems(admin)).toEqual([]);
    expect(adminEnvProblems({ ...admin, NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co/" })).toEqual([]);
  });

  it("names each missing admin variable, never a value", () => {
    for (const name of ADMIN_ENV) {
      expect(adminEnvProblems({ ...admin, [name]: " " })).toEqual([`${name} is not set (staff admin).`]);
    }
  });

  it("refuses a testing sitekey for the admin widget", () => {
    const problems = adminEnvProblems({ ...admin, NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY: "1x00000000000000000000AA" });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY is a Cloudflare Turnstile testing key/);
  });

  it("refuses a Supabase address that is not a hosted project (a local stand-in, http, another host)", () => {
    for (const url of [
      "http://127.0.0.1:54321",
      "http://abcdefghijklmnopqrst.supabase.co",
      "https://abcdefghijklmnopqrst.supabase.co.evil.test",
      "https://evil.test/abcdefghijklmnopqrst.supabase.co",
      "https://short.supabase.co",
    ]) {
      const problems = adminEnvProblems({ ...admin, NEXT_PUBLIC_SUPABASE_URL: url });
      expect(problems, url).toHaveLength(1);
      expect(problems[0]).not.toContain(url);
    }
  });
});

describe("launch guard for the daily job (production build)", () => {
  it("passes with CHAIN_HEAD_EMAIL set", () => {
    expect(jobEnvProblems({ CHAIN_HEAD_EMAIL: "owner@example.com" })).toEqual([]);
  });

  it("refuses the build while CHAIN_HEAD_EMAIL is missing or blank, naming it and no value", () => {
    expect(JOB_ENV).toEqual(["CHAIN_HEAD_EMAIL"]);
    for (const value of [undefined, "", "   "]) {
      expect(jobEnvProblems({ CHAIN_HEAD_EMAIL: value })).toEqual(["CHAIN_HEAD_EMAIL is not set (daily job)."]);
    }
  });
});
