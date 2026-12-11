import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/*
 * Two owners changing each other at the same moment (docs/admin-v2-plan.md C9; Stage 5
 * review point 6): the Stage 2 trigger stays the last word. It needs two real
 * connections, so it runs on the Supabase image only (the "database" job, where the
 * test files run one after another). PGlite has a single connection: there it is
 * skipped, and says so.
 *
 * The rows are committed (two connections cannot see each other's uncommitted rows), so
 * the test connects as the local stack's superuser, only ever on 127.0.0.1 or localhost,
 * and removes its rows at the end (the log keeps its rows, as it always does).
 */

const URL_ = process.env.DB_TEST_URL;
const ENGINE = URL_ ? "Supabase image" : "PGlite";

type Client = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  end: () => Promise<void>;
};

async function connect(): Promise<Client> {
  const { default: pg } = await import("pg");
  const u = new URL(URL_!);
  if (u.hostname !== "127.0.0.1" && u.hostname !== "localhost") throw new Error("local stack only");
  u.username = "supabase_admin";
  const c = new pg.Client({ connectionString: u.toString() });
  await c.connect();
  return c as unknown as Client;
}

const A = crypto.randomUUID();
const B = crypto.randomUUID();
const SA = crypto.randomUUID();
const SB = crypto.randomUUID();

/** Starts a transaction as an owner at aal2 with a code from just now. */
async function begin(c: Client, sub: string, sid: string) {
  await c.query("begin");
  await c.query("set local role authenticated");
  await c.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({
      sub,
      role: "authenticated",
      aal: "aal2",
      session_id: sid,
      amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) }],
    }),
  ]);
}
const codeOf = (r: PromiseSettledResult<unknown>) =>
  r.status === "fulfilled" ? "ok" : String((r.reason as { code?: string }).code);

let admin: Client;
let one: Client;
let two: Client;

async function waitForLock(n: number) {
  for (let i = 0; i < 100; i++) {
    const { rows } = await admin.query(
      "select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()",
    );
    if (Number(rows[0].n) >= n) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("the second owner's change never waited");
}

async function owners() {
  const { rows } = await admin.query(
    "select user_id, role::text as role from public.staff where user_id = any($1::uuid[]) order by user_id",
    [[A, B]],
  );
  return rows.filter((r) => r.role === "owner").map((r) => r.user_id);
}

async function seed() {
  await admin.query("insert into auth.users (id, email) values ($1, $3), ($2, $4) on conflict (id) do nothing", [
    A,
    B,
    `owner-a-${A.slice(0, 8)}@example.test`,
    `owner-b-${B.slice(0, 8)}@example.test`,
  ]);
  await admin.query(
    "insert into auth.sessions (id, user_id, created_at) values ($1, $3, now()), ($2, $4, now()) on conflict (id) do nothing",
    [SA, SB, A, B],
  );
  await admin.query("set session_replication_role = replica");
  await admin.query("delete from public.staff where user_id = any($1::uuid[])", [[A, B]]);
  await admin.query("set session_replication_role = origin");
  await admin.query(
    "insert into public.staff (user_id, full_name, role) values ($1, 'Owner A', 'owner'), ($2, 'Owner B', 'owner')",
    [A, B],
  );
}

beforeAll(async () => {
  if (!URL_) return;
  admin = await connect();
  one = await connect();
  two = await connect();
}, 60_000);

afterAll(async () => {
  if (!URL_) return;
  // Only this test's rows. Under `replica` the triggers (the last owner's among them) and
  // the foreign keys are off for this one statement each: the test's two owners go together.
  await admin.query("set session_replication_role = replica");
  await admin.query("delete from public.staff where user_id = any($1::uuid[])", [[A, B]]);
  await admin.query("delete from public.people where user_id = any($1::uuid[])", [[A, B]]);
  await admin.query("delete from auth.sessions where user_id = any($1::uuid[])", [[A, B]]);
  await admin.query("delete from auth.users where id = any($1::uuid[])", [[A, B]]);
  await admin.query("set session_replication_role = origin");
  await Promise.all([admin, one, two].map((c) => c.end()));
});

describe(`two owners at the same moment (C9, ${ENGINE})`, () => {
  it("each demotes the other: the second waits for the first, then is refused (23514); one owner stays", async (ctx) => {
    if (!URL_) {
      console.log("[C9] two owners at once: needs two connections, runs on the Supabase image only");
      ctx.skip();
      return;
    }
    await seed();
    await begin(one, A, SA);
    await begin(two, B, SB);
    await one.query("select public.team_set_role($1, 'staff')", [B]);
    const second = two.query("select public.team_set_role($1, 'staff')", [A]);
    await waitForLock(1);
    await one.query("commit");
    const [result] = await Promise.allSettled([second]);
    await two.query("rollback");
    expect(codeOf(result)).toBe("23514");
    expect(await owners()).toEqual([A]);
  });

  it("caught between the row lock and the trigger's lock, one of them gets 40P01 (the screen: refused, try again); one owner stays", async (ctx) => {
    if (!URL_) {
      console.log("[C9] two owners at once: needs two connections, runs on the Supabase image only");
      ctx.skip();
      return;
    }
    await seed();
    // A's change has taken B's row (as the update does before its trigger runs) ...
    await one.query("begin");
    await one.query("select 1 from public.staff where user_id = $1 for update", [B]);
    await one.query("set local role authenticated");
    await one.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({
        sub: A,
        role: "authenticated",
        aal: "aal2",
        session_id: SA,
        amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) }],
      }),
    ]);
    // ... when B demotes A: B takes A's row, and its trigger waits for B's row.
    await begin(two, B, SB);
    const fromB = two.query("select public.team_set_role($1, 'staff')", [A]);
    await waitForLock(1);
    // A goes on: its trigger needs A's row, which B holds. Postgres ends one of them.
    const fromA = one.query("select public.team_set_role($1, 'staff')", [B]);
    const results = await Promise.allSettled([fromA, fromB]);
    const codes = results.map(codeOf).sort();
    for (const c of [one, two]) await c.query(codes.includes("ok") ? "commit" : "rollback").catch(() => undefined);
    await one.query("rollback").catch(() => undefined);
    await two.query("rollback").catch(() => undefined);
    expect(codes).toEqual(["40P01", "ok"]);
    expect((await owners()).length).toBe(1);
  });
});
