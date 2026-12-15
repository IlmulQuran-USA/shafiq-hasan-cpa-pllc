import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The daily job (src/app/cron/daily/route.ts, src/lib/jobs/daily.ts; docs/admin-v2-plan.md
 * L1, G6). Stand-in values only: the database and Resend are a fetch stand-in, so no
 * request leaves the test.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));

const TOKEN = `stand-in-cron-token-${crypto.randomUUID()}`;
const PUBLISHABLE = `stand-in-publishable-${crypto.randomUUID()}`;
const RESEND_KEY = `re_stand_in_${crypto.randomUUID().replace(/-/g, "")}`;
const OWNER = "owner@example.test";
const SUPABASE = "https://abcdefghijklmnopqrst.supabase.co";
const AUDIT_HEAD = "a".repeat(32) + "0123456789abcdef".repeat(2);
const NOTES_HEAD = "b".repeat(32) + "fedcba9876543210".repeat(2);
const MONDAY = "2026-12-14";

type Db = {
  retention: Response | Error;
  run: Response | Error;
  numbers: Response | Error;
  mark: Response | Error;
  resend: Response | Error;
};
let db: Db;
const calls: {
  url: string;
  headers: Headers;
  body: Record<string, unknown>;
}[] = [];

const ok = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
const answer = (email: boolean, day = MONDAY) =>
  ok({
    day,
    deleted: { codes: 3, salts: 1 },
    email: email
      ? {
          audit: { seq: 1234, head: AUDIT_HEAD },
          notes: { seq: 56, head: NOTES_HEAD },
        }
      : null,
  });

/** The Monday's lead numbers (After v2, P1): counts and two dates only. */
const NUMBERS = {
  week: { from: "2026-12-07", to: "2026-12-13" },
  received: 1234,
  still_new: 2,
  new_late: 3,
  overdue: 4,
  unassigned: 5,
};

/** The retention rule's answer (After v2, P4): off, as after its migration; and on. */
const RULE_OFF = { on: false, months: null, deleted: 0, week: 0 };
const RULE_ON = { on: true, months: 12, deleted: 7, week: 1234 };

const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
  const req =
    input instanceof Request ? input : new Request(String(input), init);
  const url = req.url;
  const text = await req.clone().text();
  calls.push({ url, headers: req.headers, body: text ? JSON.parse(text) : {} });
  const reply = url.endsWith("/rest/v1/rpc/daily_job_retention")
    ? db.retention
    : url.endsWith("/rest/v1/rpc/run_daily_job")
      ? db.run
      : url.endsWith("/rest/v1/rpc/daily_job_lead_numbers")
        ? db.numbers
        : url.endsWith("/rest/v1/rpc/daily_job_email_sent")
          ? db.mark
          : url.startsWith("https://api.resend.com/")
            ? db.resend
            : new Response("not here", { status: 418 });
  if (reply instanceof Error) throw reply;
  return reply.clone();
});
const errors = vi.spyOn(console, "error").mockImplementation(() => {});

async function route() {
  vi.resetModules();
  return import("@/app/cron/daily/route");
}
const cron = (authorization?: string, method = "GET") =>
  new Request("https://www.shafiqhasancpa.com/cron/daily", {
    method,
    headers:
      authorization === undefined
        ? {}
        : { authorization, "user-agent": "vercel-cron/1.0" },
  });
async function notFound(fn: () => unknown) {
  await expect(Promise.resolve().then(fn)).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
}
const to = (path: string) =>
  calls.filter((c) => c.url.endsWith(path) || c.url.startsWith(path));

beforeEach(() => {
  db = {
    retention: ok(RULE_OFF),
    run: answer(false),
    numbers: ok(NUMBERS),
    mark: ok(true),
    resend: ok({ id: "stand-in" }),
  };
  calls.length = 0;
  fetchMock.mockClear();
  errors.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE);
  vi.stubEnv("RESEND_API_KEY", RESEND_KEY);
  vi.stubEnv("LEADS_FROM_EMAIL", "Website <leads@example.test>");
  vi.stubEnv("CHAIN_HEAD_EMAIL", OWNER);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  // Nothing the job logs ever carries a value: no token, key, address or fingerprint.
  const logged = errors.mock.calls.flat().map(String).join("\n");
  for (const value of [
    TOKEN,
    PUBLISHABLE,
    RESEND_KEY,
    OWNER,
    AUDIT_HEAD,
    NOTES_HEAD,
    "leads@example.test",
  ]) {
    expect(logged).not.toContain(value);
  }
  for (const line of errors.mock.calls)
    expect(String(line[0])).toMatch(/^\[jobs\] [a-z ,]+ \([a-z0-9:_ -]+\)$/i);
});

describe("bearerToken", () => {
  it("takes only `Bearer <32 to 128 visible characters>`", async () => {
    const { bearerToken } = await import("@/lib/jobs/daily");
    expect(bearerToken(`Bearer ${TOKEN}`)).toBe(TOKEN);
    expect(bearerToken(`Bearer ${"x".repeat(32)}`)).toBe("x".repeat(32));
    expect(bearerToken(`Bearer ${"x".repeat(128)}`)).toBe("x".repeat(128));
    for (const bad of [
      null,
      "",
      TOKEN,
      `bearer ${TOKEN}`,
      `Basic ${TOKEN}`,
      `Bearer  ${TOKEN}`,
      `Bearer ${"x".repeat(31)}`,
      `Bearer ${"x".repeat(129)}`,
      `Bearer ${TOKEN} more`,
      `Bearer ${"é".repeat(40)}`,
    ]) {
      expect(bearerToken(bad), String(bad)).toBeNull();
    }
  });
});

describe("/cron/daily: only Vercel's call runs the job", () => {
  it("a missing or malformed header is Not Found, and nothing is called", async () => {
    const { GET } = await route();
    for (const h of [
      undefined,
      "",
      TOKEN,
      `Basic ${TOKEN}`,
      `Bearer ${"x".repeat(31)}`,
    ])
      await notFound(() => GET(cron(h)));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a token the database refuses is Not Found, and nothing else is called", async () => {
    const { GET } = await route();
    for (const status of [401, 403]) {
      // The first call (the retention rule, P4) already carries the token: refused there.
      db.retention = new Response(JSON.stringify({ code: "42501" }), {
        status,
      });
      db.run = new Response(JSON.stringify({ code: "42501" }), { status });
      await notFound(() => GET(cron(`Bearer ${TOKEN}`)));
    }
    expect(to("/rest/v1/rpc/daily_job_retention")).toHaveLength(2);
    expect(to("/rest/v1/rpc/run_daily_job")).toEqual([]);
    expect(to("https://api.resend.com/")).toEqual([]);
    expect(errors.mock.calls.map((c) => c[0])).toEqual([
      "[jobs] daily job refused (http:401)",
      "[jobs] daily job refused (http:403)",
    ]);
  });

  it("HEAD never runs it", async () => {
    const { HEAD } = await route();
    await notFound(() => HEAD());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("calls the retention rule, then run_daily_job, with the publishable key and the header's token only (never a secret key)", async () => {
    const { GET } = await route();
    const res = await GET(cron(`Bearer ${TOKEN}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true });
    expect(calls.map((c) => c.url)).toEqual([
      `${SUPABASE}/rest/v1/rpc/daily_job_retention`,
      `${SUPABASE}/rest/v1/rpc/run_daily_job`,
    ]);
    for (const call of calls) {
      expect(call.headers.get("apikey")).toBe(PUBLISHABLE);
      expect(call.headers.get("authorization")).toBeNull();
      expect(call.body).toEqual({ p_token: TOKEN });
    }
    // Not a Monday (or already sent): no email, nothing marked.
    expect(calls).toHaveLength(2);
  });
});

describe("Monday: the record email", () => {
  it("sends the two fingerprints and their numbers once, to the owner's address, then marks the day", async () => {
    db.run = answer(true);
    const { GET } = await route();
    const res = await GET(cron(`Bearer ${TOKEN}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const [email] = to("https://api.resend.com/");
    expect(email.headers.get("idempotency-key")).toBe(`chain-heads-${MONDAY}`);
    expect(email.body.to).toEqual([OWNER]);
    expect(email.body.subject).toBe(
      "Shafiq Hasan CPA P.L.L.C.: the admin's record on Monday, December 14, 2026",
    );
    const text = String(email.body.text);
    expect(text).toContain(`Audit log, entry 1,234: ${AUDIT_HEAD}`);
    expect(text).toContain(`Notes, note 56: ${NOTES_HEAD}`);
    expect(text).toContain(
      'choose "Check the record", and enter these numbers under "Compare a fingerprint"',
    );
    // Fingerprints and numbers only: no address, no lead data, no HTML.
    expect(text).not.toMatch(/@|<|https?:/);
    expect(email.body.html).toBeUndefined();
    const [mark] = to("/rest/v1/rpc/daily_job_email_sent");
    expect(mark.body).toEqual({ p_token: TOKEN, p_day: MONDAY });
    expect(mark.headers.get("apikey")).toBe(PUBLISHABLE);
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual([
      "/rest/v1/rpc/daily_job_retention",
      "/rest/v1/rpc/run_daily_job",
      "/rest/v1/rpc/daily_job_lead_numbers",
      "/emails",
      "/rest/v1/rpc/daily_job_email_sent",
    ]);
  });

  it('"Leads last week": the counts only, after the fingerprints, from the job\'s own path with the office-time cutoff', async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T14:00:00Z")); // Monday 8:00 am Central
    try {
      db.run = answer(true);
      const { GET } = await route();
      expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
    const [call] = to("/rest/v1/rpc/daily_job_lead_numbers");
    expect(call.headers.get("apikey")).toBe(PUBLISHABLE);
    expect(call.headers.get("authorization")).toBeNull();
    // 8 office hours back from Monday 8:00 am (office 9 to 5, Monday to Friday): Friday 9:00 am Central.
    expect(call.body).toEqual({
      p_token: TOKEN,
      p_new_before: "2026-12-11T15:00:00.000Z",
    });
    const text = String(to("https://api.resend.com/")[0].body.text);
    const part = text.slice(text.indexOf("Leads last week"));
    expect(text.indexOf("Leads last week")).toBeGreaterThan(
      text.indexOf("Keep this email."),
    );
    expect(part).toContain(
      "Leads last week (December 7 to December 13, 2026):",
    );
    expect(part).toContain("- Received: 1,234 (spam not counted)");
    expect(part).toContain("- Of those, still New: 2");
    expect(part).toContain("- New for more than one business day: 3");
    expect(part).toContain("- Follow-ups overdue: 4");
    expect(part).toContain("- Not given to anyone: 5");
    expect(text).not.toMatch(/@|<|https?:/);
  });

  it("numbers that cannot be read: the email still goes with one line saying so, and the failure is logged with a code", async () => {
    db.run = answer(true);
    const { GET } = await route();
    for (const reply of [
      new Response("{}", { status: 500 }),
      new TypeError("fetch failed"),
      ok(null),
      ok({ ...NUMBERS, received: -1 }),
      ok({ ...NUMBERS, name: "Avery", received: "3" }),
    ]) {
      db.numbers = reply;
      expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(200);
    }
    const sent = to("https://api.resend.com/").map((e) => String(e.body.text));
    expect(sent).toHaveLength(5);
    for (const text of sent) {
      expect(text).toContain(
        "Leads last week: the numbers could not be read today. The Dashboard shows them.",
      );
      expect(text).toContain(`Audit log, entry 1,234: ${AUDIT_HEAD}`);
      expect(text).not.toMatch(/Avery|Received:/);
    }
    expect(errors.mock.calls.map((c) => c[0])).toEqual([
      "[jobs] lead numbers failed (http:500)",
      "[jobs] lead numbers failed (network)",
      "[jobs] lead numbers failed (answer)",
      "[jobs] lead numbers failed (answer)",
      "[jobs] lead numbers failed (answer)",
    ]);
  });

  it("with no notes yet, says so", async () => {
    db.run = ok({
      day: MONDAY,
      deleted: { codes: 0, salts: 0 },
      email: {
        audit: { seq: 3, head: AUDIT_HEAD },
        notes: { seq: 0, head: "0".repeat(64) },
      },
    });
    const { GET } = await route();
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(200);
    const text = String(to("https://api.resend.com/")[0].body.text);
    expect(text).toContain("Notes: none yet.");
    expect(text).not.toContain("0".repeat(64));
  });

  it("a Resend failure answers 500 with a code, and the day is not marked (tomorrow's run is not Monday; the next Monday sends)", async () => {
    db.run = answer(true);
    db.resend = new Response(
      JSON.stringify({ name: "rate_limit_exceeded", message: "stub" }),
      { status: 429 },
    );
    const { GET } = await route();
    const res = await GET(cron(`Bearer ${TOKEN}`));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false });
    expect(to("/rest/v1/rpc/daily_job_email_sent")).toEqual([]);
    expect(errors.mock.calls.map((c) => c[0])).toEqual([
      "[jobs] record email failed (resend:rate_limit_exceeded)",
    ]);
  });

  it("without the owner's address (CHAIN_HEAD_EMAIL) nothing is sent, and it says which kind of thing is missing", async () => {
    vi.stubEnv("CHAIN_HEAD_EMAIL", "");
    db.run = answer(true);
    const { GET } = await route();
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(500);
    expect(to("https://api.resend.com/")).toEqual([]);
    expect(errors.mock.calls.map((c) => c[0])).toEqual([
      "[jobs] record email not configured (missing variable)",
    ]);
  });

  it("sent but not marked: 500 with a code (a second run the same day sends nothing more: Resend's idempotency key)", async () => {
    db.run = answer(true);
    db.mark = new Response("{}", { status: 503 });
    const { GET } = await route();
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(500);
    expect(errors.mock.calls.map((c) => c[0])).toEqual([
      "[jobs] record email sent, not marked (http:503)",
    ]);
  });
});

describe("failures are logged with a code, never a value", () => {
  it("the database down, unreachable or slow, an odd answer, a missing variable", async () => {
    const { GET } = await route();
    db.run = new Response("{}", { status: 500 });
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(500);
    db.run = new TypeError("fetch failed");
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(500);
    db.run = Object.assign(new Error("slow"), { name: "TimeoutError" });
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(500);
    db.run = ok({ nothing: true });
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(500);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(500);
    expect(errors.mock.calls.map((c) => c[0])).toEqual([
      "[jobs] daily job failed (http:500)",
      "[jobs] daily job failed (network)",
      "[jobs] daily job failed (timeout)",
      "[jobs] daily job failed (answer)",
      "[jobs] daily job not configured (missing variable)",
    ]);
  });
});

describe("the retention rule (After v2, P4)", () => {
  it("off (as after its migration): the Monday email has no line for it", async () => {
    db.run = answer(true);
    const { GET } = await route();
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(200);
    const text = String(to("https://api.resend.com/")[0].body.text);
    expect(text).not.toMatch(/retention/i);
    expect(errors).not.toHaveBeenCalled();
  });

  it('on: one line on Monday with the coming week\'s number only, after "Leads last week"; other days no email', async () => {
    db.retention = ok(RULE_ON);
    db.run = answer(true);
    const { GET } = await route();
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(200);
    const text = String(to("https://api.resend.com/")[0].body.text);
    const line =
      "Retention rule, leads to be deleted in the coming week: 1,234 (if the setting stays as it is).";
    expect(text).toContain(line);
    expect(text.indexOf(line)).toBeGreaterThan(
      text.indexOf("- Not given to anyone: 5"),
    );
    expect(text).not.toMatch(/@|<|https?:/);
    db.run = answer(false, "2026-12-15");
    calls.length = 0;
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(200);
    expect(to("https://api.resend.com/")).toEqual([]);
  });

  it("not there yet (404, its migration not pushed): skipped with one code, the rest of the job runs and answers 200", async () => {
    db.retention = new Response(JSON.stringify({ code: "PGRST202" }), {
      status: 404,
    });
    db.run = answer(true);
    const { GET } = await route();
    expect((await GET(cron(`Bearer ${TOKEN}`))).status).toBe(200);
    const text = String(to("https://api.resend.com/")[0].body.text);
    expect(text).not.toMatch(/retention/i);
    expect(to("/rest/v1/rpc/daily_job_email_sent")).toHaveLength(1);
    expect(errors.mock.calls.map((c) => c[0])).toEqual([
      "[jobs] retention not available (http:404)",
    ]);
  });

  it("a failure or an odd answer: logged with a code, the rest still runs (email with one line), then 500", async () => {
    const { GET } = await route();
    for (const reply of [
      new Response("{}", { status: 500 }),
      new TypeError("fetch failed"),
      ok({ on: true, deleted: -1, week: 3 }),
      ok({ on: "yes", deleted: 1, week: 3, name: "Avery" }),
    ]) {
      db.retention = reply;
      db.run = answer(true);
      const res = await GET(cron(`Bearer ${TOKEN}`));
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ ok: false });
    }
    const sent = to("https://api.resend.com/").map((e) => String(e.body.text));
    expect(sent).toHaveLength(4);
    for (const text of sent) {
      expect(text).toContain(
        "Retention rule: the number could not be read today.",
      );
      expect(text).not.toContain("Avery");
    }
    expect(to("/rest/v1/rpc/run_daily_job")).toHaveLength(4);
    expect(to("/rest/v1/rpc/daily_job_email_sent")).toHaveLength(4);
    expect(errors.mock.calls.map((c) => c[0])).toEqual([
      "[jobs] retention failed (http:500)",
      "[jobs] retention failed (network)",
      "[jobs] retention failed (answer)",
      "[jobs] retention failed (answer)",
    ]);
  });
});
