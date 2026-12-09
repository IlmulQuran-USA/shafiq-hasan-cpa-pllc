import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/*
 * The Phase 4 lead insert, end to end through the Data API, after the Phase 5
 * migration took every right but INSERT from the form's server key. Runs only in the
 * CI job "database", against the local Supabase stack on the runner (its API URL and
 * local demo key are set by the job; never the remote project).
 */
const local = process.env.DB_TEST_URL && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY;

describe.runIf(local)("the lead form's insert through the local Supabase API", () => {
  it("storeLead() still stores a lead with insert-only rights", async () => {
    const { storeLead } = await import("@/lib/forms/store");
    const email = `ci-${Date.now()}@example.test`;
    const result = await storeLead({
      form: "home",
      name: "CI Check",
      email,
      phone: "214-555-0199",
      preferred_contact: "Email",
      service: "Tax Preparation",
      message: "",
    } as Parameters<typeof storeLead>[0]);
    expect(result).toEqual({ ok: true });

    const { default: pg } = await import("pg");
    const client = new pg.Client({ connectionString: process.env.DB_TEST_URL });
    await client.connect();
    try {
      const { rows } = await client.query("select form, first_name, status from public.leads where email = $1", [email]);
      expect(rows).toEqual([{ form: "home", first_name: "CI Check", status: "new" }]);
      await client.query("delete from public.leads where email = $1", [email]);
    } finally {
      await client.end();
    }
  });
});
