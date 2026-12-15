import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { STUB_JOB_TOKEN, STUB_LOG } from "./form-env";

/*
 * Admin v2, Stage 8: the daily job's endpoint, /cron/daily (docs/admin-v2-plan.md L1, G6),
 * against the production build with the stand-in database (the real migrations on
 * PGlite) and the Resend stand-in (tests/e2e/stubs/outside-services.mjs). Only the token
 * the stand-in database knows (its SHA-256) runs the job, as Vercel's cron call would.
 *
 * Whether today is a Monday in Central time decides whether an email is due; the
 * database decides it, so this test expects one email on a Monday and none otherwise.
 * The Monday path itself is tested on a fixed Monday in tests/db/daily-job.test.ts, and
 * the email in tests/unit/jobs/daily.test.ts.
 */

type Entry = { kind: string; subject?: string; to?: string[]; idempotencyKey?: string | null };
/** This server's entries in the stand-ins' log (after its last start). */
function thisRun(): Entry[] {
  const all = readFileSync(STUB_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Entry);
  const start = all.map((e) => e.kind).lastIndexOf("server-start");
  return all.slice(start + 1);
}
const recordEmails = () => thisRun().filter((e) => e.kind === "email" && e.to?.includes("owner@example.test"));
const mondayInCentral = () =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "long" }).format(new Date()) === "Monday";

test.describe("the daily job (/cron/daily)", () => {
  test("without Vercel's token, or with any other, it is Not Found, the same answer every time", async ({
    request,
  }) => {
    const answers = new Set<string>();
    for (const authorization of [
      undefined,
      "",
      `Bearer ${"x".repeat(40)}`,
      `Bearer ${STUB_JOB_TOKEN.slice(0, 31)}`,
      `Bearer ${STUB_JOB_TOKEN}x`,
      STUB_JOB_TOKEN,
      `Basic ${STUB_JOB_TOKEN}`,
      `bearer ${STUB_JOB_TOKEN}`,
    ]) {
      const res = await request.get("/cron/daily", authorization === undefined ? {} : { headers: { authorization } });
      expect(res.status(), String(authorization)).toBe(404);
      expect(res.headers()["set-cookie"], String(authorization)).toBeUndefined();
      const body = await res.text();
      expect(body, String(authorization)).not.toMatch(/"ok"/);
      answers.add(`${res.headers()["content-type"] ?? ""}|${body}`);
    }
    // Nothing tells a wrong token from a missing one (Next.js's notFound(): a bare 404).
    expect(answers.size).toBe(1);
    // HEAD never runs the job, even with the token; other methods are not allowed.
    const head = await request.head("/cron/daily", { headers: { authorization: `Bearer ${STUB_JOB_TOKEN}` } });
    expect(head.status()).toBe(404);
    for (const method of ["POST", "PUT", "DELETE"]) {
      const res = await request.fetch("/cron/daily", {
        method,
        headers: { authorization: `Bearer ${STUB_JOB_TOKEN}` },
      });
      expect(res.status(), method).toBe(405);
    }
  });

  test("Vercel's call runs it, never cached; running it again the same day sends no second email", async ({
    request,
  }) => {
    for (let run = 1; run <= 2; run++) {
      const res = await request.get("/cron/daily", { headers: { authorization: `Bearer ${STUB_JOB_TOKEN}` } });
      expect(res.status(), `run ${run}`).toBe(200);
      expect(res.headers()["cache-control"], `run ${run}`).toContain("no-store");
      expect(res.headers()["set-cookie"], `run ${run}`).toBeUndefined();
      expect(await res.json(), `run ${run}`).toEqual({ ok: true });
    }
    // Every test of every browser runs it: over the whole run, one email on a Monday, none on other days.
    const emails = recordEmails();
    expect(emails).toHaveLength(mondayInCentral() ? 1 : 0);
    for (const email of emails) {
      expect(email.idempotencyKey).toMatch(/^chain-heads-\d{4}-\d{2}-\d{2}$/);
      expect(email.to).toEqual(["owner@example.test"]);
      expect(email.subject).toMatch(/^Shafiq Hasan CPA P\.L\.L\.C\.: the admin's record on Monday, /);
    }
  });
});
