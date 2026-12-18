import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Admin v3, pull request C: status counts on the Leads page
 * (supabase/migrations/20261217161123_leads_status_counts.sql, docs/admin-v3-plan.md §9).
 * admin_leads only gains the key by_status: every other key is unchanged (compared with a
 * copy of the function as it was, zz_v2_leads), the log row is the same one row, and each
 * status count is what that status's filter would show. PGlite locally and in "check"; the
 * Supabase image in "database".
 */

const OWNER = crypto.randomUUID();
const STAFF = crypto.randomUUID();
const S_OWNER = crypto.randomUUID();
const S_STAFF = crypto.randomUUID();
const ownerMfa: Identity = { role: "authenticated", sub: OWNER, session: S_OWNER, aal: "aal2" };
const staffMfa: Identity = { role: "authenticated", sub: STAFF, session: S_STAFF, aal: "aal2" };
const staffNoCode: Identity = { role: "authenticated", sub: STAFF, session: S_STAFF, aal: "aal1" };
const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";
const SIG = "text, public.lead_status, text, text, uuid, boolean, date, date, text, text, text, integer, integer";
const STATUSES = ["new", "contacted", "booked", "closed", "spam"] as const;

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

/** The function as the applied migration left it, under another name. */
const V2 = (() => {
  const sql = fs.readFileSync(
    path.join(process.cwd(), "supabase/migrations/20261211100512_admin_v2_delete_export.sql"),
    "utf8",
  );
  const start = sql.indexOf("create or replace function public.admin_leads(");
  return sql
    .slice(start, sql.indexOf("$$;", start) + 3)
    .replace("create or replace function public.admin_leads(", "create function public.zz_v2_leads(");
})();

async function seed(tx: Tx) {
  await tx.as({ role: "postgres" });
  await tx.q("delete from public.leads");
  await tx.q(`insert into auth.users (id, email) values ($1, 'owner@example.test'), ($2, 'staff@example.test')`, [
    OWNER,
    STAFF,
  ]);
  await tx.q(`insert into auth.sessions (id, user_id, created_at) values ($1, $3, now()), ($2, $4, now())`, [
    S_OWNER,
    S_STAFF,
    OWNER,
    STAFF,
  ]);
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner'), ($2, 'Staff Two', 'staff')`,
    [OWNER, STAFF],
  );
  // Ten leads: 4 new (one assigned to staff), 2 contacted, 1 booked, 2 closed, 1 spam; three on the home form.
  await tx.q(
    `insert into public.leads (created_at, form, first_name, email, service, status, assigned_to) values
       (now() - interval '1 hour',  'contact',  'Avery',  'a@example.test', 'Tax Preparation', 'new',       null),
       (now() - interval '2 hours', 'home',     'Blake',  'b@example.test', 'Payroll',         'new',       $1),
       (now() - interval '3 hours', 'callback', 'Casey',  'c@example.test', null,              'new',       null),
       (now() - interval '4 hours', 'contact',  'Devon',  'd@example.test', 'Bookkeeping',     'new',       null),
       (now() - interval '5 hours', 'home',     'Emery',  'e@example.test', 'Payroll',         'contacted', $1),
       (now() - interval '6 hours', 'contact',  'Finley', 'f@example.test', null,              'contacted', null),
       (now() - interval '7 hours', 'contact',  'Gray',   'g@example.test', 'Tax Preparation', 'booked',    null),
       (now() - interval '8 hours', 'home',     'Harper', 'h@example.test', null,              'closed',    null),
       (now() - interval '9 hours', 'callback', 'Indy',   'i@example.test', 'Payroll',         'closed',    null),
       (now() - interval '10 hours','contact',  'Jules',  'j@example.test', null,              'spam',      null)`,
    [STAFF],
  );
  await tx.q(V2);
  await tx.q("grant create on schema public to lead_admin");
  await tx.q(`alter function public.zz_v2_leads(${SIG}) owner to lead_admin`);
  await tx.q("revoke create on schema public from lead_admin");
  await tx.q(`grant execute on function public.zz_v2_leads(${SIG}) to authenticated`);
}

type Answer = Record<string, unknown> & { total: number; by_status: Record<string, number> };
async function call(tx: Tx, fn: "admin_leads" | "zz_v2_leads", args = "") {
  const [{ a }] = await tx.q<{ a: Answer }>(`select public.${fn}(${args}) as a`);
  return a;
}
const lastLogId = async (tx: Tx) => {
  await tx.as({ role: "postgres" });
  const [{ id }] = await tx.q<{ id: string | number }>("select coalesce(max(id), 0) as id from public.audit_log");
  return Number(id);
};

const FILTERS = [
  "",
  "p_status => 'new'",
  "p_form => 'home'",
  "p_service => 'Payroll'",
  "p_view => 'mine'",
  "p_view => 'unassigned'",
  "p_search => 'a'",
  "p_status => 'closed', p_form => 'home', p_sort => 'name', p_dir => 'asc', p_size => 10",
];

describe(`Admin v3 C: admin_leads only adds by_status (${ENGINE})`, () => {
  it("every other key is unchanged, for the owner and for staff, with and without filters", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (const who of [ownerMfa, staffMfa]) {
        for (const args of FILTERS) {
          await tx.as(who);
          const a = await call(tx, "admin_leads", args);
          const b = await call(tx, "zz_v2_leads", args);
          expect(Object.keys(a).sort(), args).toEqual([...Object.keys(b), "by_status"].sort());
          const rest: Record<string, unknown> = { ...a };
          delete rest.by_status;
          expect(rest, args).toEqual(b);
        }
      }
    });
  });

  it("writes the same one log row as before, and nothing more", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (const args of FILTERS) {
        const from = await lastLogId(tx);
        await tx.as(staffMfa);
        await call(tx, "admin_leads", args);
        const mid = await lastLogId(tx);
        await tx.as(staffMfa);
        await call(tx, "zz_v2_leads", args);
        await tx.as({ role: "postgres" });
        const rows = await tx.q<{ id: number; action: string; detail: unknown; user_id: string }>(
          "select id, action, detail, user_id from public.audit_log where id > $1 order by id",
          [from],
        );
        expect(rows, args).toHaveLength(2);
        expect(Number(rows[0].id)).toBe(mid);
        expect(rows[0].action).toBe("view_list");
        expect({ ...rows[0], id: 0 }).toEqual({ ...rows[1], id: 0 });
      }
    });
  });

  it("each status's count is what that status's filter shows; with no status filter they add up to the total", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      const all = await call(tx, "admin_leads");
      expect(all.by_status).toEqual({ new: 4, contacted: 2, booked: 1, closed: 2, spam: 1 });
      expect(Object.values(all.by_status).reduce((n, v) => n + v, 0)).toBe(all.total);
      for (const extra of ["", "p_form => 'home'", "p_service => 'Payroll'", "p_view => 'mine'", "p_search => 'e'"]) {
        const base = await call(tx, "admin_leads", extra);
        for (const s of STATUSES) {
          const one = await call(tx, "admin_leads", [extra, `p_status => '${s}'`].filter(Boolean).join(", "));
          expect(base.by_status[s] ?? 0, `${extra} ${s}`).toBe(one.total);
          // The status filter does not change the counts: they leave the status out.
          expect(one.by_status, `${extra} ${s}`).toEqual(base.by_status);
        }
      }
    });
  });

  it("an empty match gives an empty object, and the rights are as before", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect((await call(tx, "admin_leads", "p_search => 'nobody-matches'")).by_status).toEqual({});
      await tx.as(staffNoCode);
      expect(await tx.code("select public.admin_leads()")).toBe("42501");
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.admin_leads()")).toBe("42501");
      await tx.as({ role: "postgres" });
      const [r] = await tx.q<{ owner: string; definer: boolean; anon: boolean; staff: boolean; service: boolean }>(
        `select pg_get_userbyid(p.proowner) as owner, p.prosecdef as definer,
                has_function_privilege('anon', p.oid, 'execute') as anon,
                has_function_privilege('authenticated', p.oid, 'execute') as staff,
                has_function_privilege('service_role', p.oid, 'execute') as service
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = 'admin_leads'`,
      );
      expect(r).toEqual({ owner: "lead_admin", definer: true, anon: false, staff: true, service: false });
    });
  });
});
