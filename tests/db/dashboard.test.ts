import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Admin v2, Stage 7: the Dashboard (supabase/migrations/20261211205529_admin_v2_dashboard.sql,
 * docs/admin-v2-plan.md C11, F, H, L5; checklist A rows 4.1 to 4.8). Runs on PGlite
 * locally and in "check", and on the Supabase image in the "database" job.
 */

const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";

const id = () => crypto.randomUUID();
const OWNER = id();
const STAFF = id();
const session = new Map([OWNER, STAFF].map((u) => [u, id()]));
const as = (sub: string, aal: "aal1" | "aal2"): Identity => ({
  role: "authenticated",
  sub,
  session: session.get(sub)!,
  aal,
});

// This week's leads (L) and the week before's (M).
const [L1, L2, L3, L4, L5, L6, M1, M2, M3] = Array.from({ length: 9 }, id);

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

let logBefore = 0;

/** Monday 00:00 of this week, Central time, as an instant (SQL). */
const WEEK = `(date_trunc('week', now() at time zone 'America/Chicago') at time zone 'America/Chicago')`;
const TODAY = `(now() at time zone 'America/Chicago')::date`;

async function seed(tx: Tx) {
  await tx.as({ role: "postgres" });
  // A clean slate inside this test's transaction (rolled back afterwards).
  await tx.q("delete from public.leads");
  await tx.q("delete from public.visits_daily");
  await tx.q("delete from public.visit_days");
  await tx.q(`insert into auth.users (id, email) select u, e from unnest($1::uuid[], $2::text[]) as t(u, e)`, [
    [OWNER, STAFF],
    ["owner@example.test", "staff@example.test"],
  ]);
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) select s, u, now() from unnest($1::uuid[], $2::uuid[]) as t(s, u)`,
    [[...session.values()], [...session.keys()]],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner'), ($2, 'Staff One', 'staff')`,
    [OWNER, STAFF],
  );
  for (const user of [OWNER, STAFF]) {
    await tx.q(
      `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
       values ($1, $2, $3, 'totp', 'verified', now(), now())`,
      [id(), user, `phone-${user.slice(0, 8)}`],
    );
  }
  await tx.q(
    `insert into public.leads
       (id, created_at, form, first_name, last_name, email, service, heard_from, status, outcome, assigned_to, follow_up_on)
     values
       ($1, ${WEEK} + interval '1 second', 'contact',  'Avery',  'Stone', 'l1@example.test', 'Tax Preparation', 'Google', 'new',       null,       null, null),
       ($2, ${WEEK} + interval '2 seconds', 'home',    'Blake',  null,    'l2@example.test', 'Payroll',         'Google', 'contacted', null,       $11,  ${TODAY} - 1),
       ($3, ${WEEK} + interval '3 seconds', 'callback','Casey',  'Reed',  'l3@example.test', null,              null,     'booked',    null,       $10,  ${TODAY}),
       ($4, ${WEEK} + interval '4 seconds', 'contact', 'Devon',  'Hale',  'l4@example.test', 'Tax Preparation', null,     'closed',    'client',   $11,  null),
       ($5, ${WEEK} + interval '5 seconds', 'contact', 'Emery',  null,    'l5@example.test', ' ',               null,     'closed',    'not_fit',  null, null),
       ($6, ${WEEK} + interval '6 seconds', 'home',    'Finley', null,    'l6@example.test', 'Payroll',         null,     'spam',      null,       null, null),
       ($7, ${WEEK} - interval '2 days',   'contact',  'Gray',   'Moss',  'm1@example.test', null,              null,     'new',       null,       null, null),
       ($8, ${WEEK} - interval '2 days' + interval '1 second', 'contact', 'Harper', null, 'm2@example.test', null, null, 'contacted', null, $11, null),
       ($9, ${WEEK} - interval '2 days' + interval '2 seconds', 'home',   'Indy',   null, 'm3@example.test', null, null, 'spam',      null,       null, null)`,
    [L1, L2, L3, L4, L5, L6, M1, M2, M3, OWNER, STAFF],
  );
  await tx.q(
    `insert into public.visits_daily (day, path, source, views, entries) values (${TODAY}, '/', 'google', 5, 3)`,
  );
  await tx.q(`insert into public.visit_days (day, people) values (${TODAY}, 2)`);
  // One contact by the staff member, now (this week): the first contact of L2.
  await tx.as(as(STAFF, "aal2"));
  await tx.q("select public.admin_log_contact($1, 'spoke')", [L2]);
  await tx.as({ role: "postgres" });
  const [{ last }] = await tx.q<{ last: string | number }>("select coalesce(max(id), 0) as last from public.audit_log");
  logBefore = Number(last);
}

type Counts = Record<"new" | "contacted" | "booked" | "closed" | "clients" | "spam" | "total", number>;
type Item = { id: string; name: string; at?: string; on?: string; person?: string | null };
type List = { count: number; items: Item[] };
type Answer = {
  today: string;
  any_leads: boolean;
  cards: { this: Counts; last: Counts };
  attention: { new_late: List; overdue: List; unassigned: List };
  days: { day: string; leads: number; visits: number; people: number }[];
  by_form: { key: string; count: number }[];
  by_status: { key: string; count: number }[];
  by_service: { key: string | null; count: number }[];
  by_heard: { key: string | null; count: number }[];
  first_contact: { week: "this" | "last"; received: string; contacted: string | null }[];
  people: { id: string; name: string; open: number; overdue: number; due_today: number }[] | null;
  mine: { open: number; overdue: number; due_today: number; contacts_this: number; contacts_last: number };
  recent: { id: string; name: string; form: string; status: string; service: string | null; person: string | null }[];
  recent_total: number;
};

type Filter = { form?: string; service?: string; heard?: string };
const ARGS = `${WEEK}::date, ${WEEK}::date + 6, least(now(), ${WEEK} + interval '10 seconds'), ${TODAY} - 29`;

async function dash(tx: Tx, who: Identity, f: Filter = {}) {
  await tx.as(who);
  const [{ a }] = await tx.q<{ a: Answer }>(`select public.admin_dashboard(${ARGS}, $1, $2, $3) as a`, [
    f.form ?? null,
    f.service ?? null,
    f.heard ?? null,
  ]);
  return a;
}

async function newLog(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<{ user_id: string; action: string; detail: Record<string, unknown> }>(
    "select user_id, action, detail from public.audit_log where id > $1 order by id",
    [logBefore],
  );
}

describe(`C11, 4.1 to 4.8: the Dashboard (admin_dashboard) (${ENGINE})`, () => {
  it("cards: this week's leads by where they are now, against the week before (4.1)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = await dash(tx, as(OWNER, "aal2"));
      expect(a.any_leads).toBe(true);
      expect(a.cards.this).toEqual({ new: 1, contacted: 1, booked: 1, closed: 2, clients: 1, spam: 1, total: 5 });
      expect(a.cards.last).toEqual({ new: 1, contacted: 1, booked: 0, closed: 0, clients: 0, spam: 1, total: 2 });
    });
  });

  it("needs attention: New before the app's cutoff, overdue follow-ups, unassigned; oldest first (4.2, 4.3)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = await dash(tx, as(STAFF, "aal2"));
      expect(a.attention.new_late.count).toBe(2);
      expect(a.attention.new_late.items.map((i) => i.name)).toEqual(["Gray Moss", "Avery Stone"]);
      expect(a.attention.overdue).toMatchObject({ count: 1, items: [{ id: L2, name: "Blake", person: "Staff One" }] });
      expect(a.attention.unassigned.count).toBe(2);
      expect(a.attention.unassigned.items.map((i) => i.id)).toEqual([M1, L1]);
    });
  });

  it("the cutoff comes from the app: a later cutoff makes no lead late", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(as(STAFF, "aal2"));
      const [{ a }] = await tx.q<{ a: Answer }>(
        `select public.admin_dashboard(${WEEK}::date, ${WEEK}::date + 6, ${WEEK} - interval '3 days', ${TODAY} - 29) as a`,
      );
      expect(a.attention.new_late).toEqual({ count: 0, items: [] });
    });
  });

  it("the charts' series over the range: per day (leads, visits, people), by form, status, service, heard-from (4.4, 4.5)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = await dash(tx, as(STAFF, "aal2"));
      expect(a.days).toHaveLength(30);
      expect(a.days.reduce((s, d) => s + d.leads, 0)).toBe(7);
      expect(a.days.at(-1)).toMatchObject({ day: a.today, visits: 3, people: 2 });
      expect(a.by_form).toEqual([
        { key: "contact", count: 5 },
        { key: "home", count: 1 },
        { key: "callback", count: 1 },
      ]);
      expect(a.by_status).toEqual([
        { key: "new", count: 2 },
        { key: "contacted", count: 2 },
        { key: "booked", count: 1 },
        { key: "closed", count: 2 },
        { key: "spam", count: 2 },
      ]);
      expect(a.by_service).toEqual([
        { key: null, count: 4 },
        { key: "Tax Preparation", count: 2 },
        { key: "Payroll", count: 1 },
      ]);
      expect(a.by_heard).toEqual([
        { key: null, count: 5 },
        { key: "Google", count: 2 },
      ]);
    });
  });

  it("time to first contact: received and first contact of each lead of the two weeks, spam left out (L5)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = await dash(tx, as(STAFF, "aal2"));
      expect(a.first_contact).toHaveLength(7);
      expect(a.first_contact.filter((f) => f.week === "this")).toHaveLength(5);
      const contacted = a.first_contact.filter((f) => f.contacted !== null);
      expect(contacted).toHaveLength(1);
      expect(new Date(contacted[0].contacted!).getTime()).toBeGreaterThan(new Date(contacted[0].received).getTime());
    });
  });

  it("the per-person table goes to the owner only; staff get null (4.6, F)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const owner = await dash(tx, as(OWNER, "aal2"));
      expect(owner.people).toEqual([
        { id: OWNER, name: "Owner One", open: 1, overdue: 0, due_today: 1 },
        { id: STAFF, name: "Staff One", open: 2, overdue: 1, due_today: 0 },
      ]);
      const staff = await dash(tx, as(STAFF, "aal2"));
      expect(staff.people).toBeNull();
    });
  });

  it("my numbers are the caller's own (4.8)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      expect((await dash(tx, as(STAFF, "aal2"))).mine).toEqual({
        open: 2,
        overdue: 1,
        due_today: 0,
        contacts_this: 1,
        contacts_last: 0,
      });
      expect((await dash(tx, as(OWNER, "aal2"))).mine).toEqual({
        open: 1,
        overdue: 0,
        due_today: 1,
        contacts_this: 0,
        contacts_last: 0,
      });
    });
  });

  it("recent leads: the ten newest without spam; a chart's filter narrows them (4.7, H)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const who = as(STAFF, "aal2");
      const all = await dash(tx, who);
      expect(all.recent.map((r) => r.id)).toEqual([L5, L4, L3, L2, L1, M2, M1]);
      expect(all.recent_total).toBe(7);
      expect(all.recent[2]).toMatchObject({ form: "callback", status: "booked", person: "Owner One", service: null });
      expect((await dash(tx, who, { form: "callback" })).recent.map((r) => r.id)).toEqual([L3]);
      const notGiven = await dash(tx, who, { service: "" });
      expect(notGiven.recent.map((r) => r.id)).toEqual([L5, L3, M2, M1]);
      expect(notGiven.recent_total).toBe(4);
      expect((await dash(tx, who, { heard: "Google" })).recent.map((r) => r.id)).toEqual([L2, L1]);
    });
  });

  it("each view is logged as view_dashboard with its week, range and filter; nothing else changes", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      const before = await tx.q("select id, status, assigned_to, follow_up_on, outcome from public.leads order by id");
      await dash(tx, as(OWNER, "aal2"));
      await dash(tx, as(STAFF, "aal2"), { form: "callback" });
      const log = await newLog(tx);
      expect(log.map((r) => [r.user_id, r.action])).toEqual([
        [OWNER, "view_dashboard"],
        [STAFF, "view_dashboard"],
      ]);
      expect(Object.keys(log[0].detail).sort()).toEqual(["from", "week"]);
      expect(log[1].detail).toMatchObject({ form: "callback" });
      expect(await tx.q("select id, status, assigned_to, follow_up_on, outcome from public.leads order by id")).toEqual(
        before,
      );
    });
  });

  it("no leads at all: any_leads false, every list empty, every count 0", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("delete from public.leads");
      const a = await dash(tx, as(STAFF, "aal2"));
      expect(a.any_leads).toBe(false);
      expect(a.cards.this.total + a.cards.last.total).toBe(0);
      expect(a.recent).toEqual([]);
      expect(a.by_service).toEqual([]);
      expect(a.attention.new_late).toEqual({ count: 0, items: [] });
    });
  });

  it("is refused, with nothing logged, signed out, at aal1, as the API's service role, and for a removed member", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (const who of [
        { role: "anon" } as Identity,
        as(STAFF, "aal1"),
        as(OWNER, "aal1"),
        { role: "service_role" } as Identity,
      ]) {
        await tx.as(who);
        expect(await tx.code(`select public.admin_dashboard(${ARGS})`)).toBe("42501");
      }
      expect(await newLog(tx)).toEqual([]);
      // Removing a member writes its own log row (staff_removed); the refused read adds none.
      await tx.as({ role: "postgres" });
      await tx.q("delete from public.staff where user_id = $1", [STAFF]);
      const [{ last }] = await tx.q<{ last: string | number }>("select max(id) as last from public.audit_log");
      logBefore = Number(last);
      await tx.as(as(STAFF, "aal2"));
      expect(await tx.code(`select public.admin_dashboard(${ARGS})`)).toBe("42501");
      expect(await newLog(tx)).toEqual([]);
    });
  });

  it("refuses a bad week, range or filter, with nothing logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(as(OWNER, "aal2"));
      const T = TODAY;
      for (const args of [
        `${T}, ${T} - 1, now(), ${T} - 29`, // the week ends before it starts
        `${T} - 7, ${T}, now(), ${T} - 29`, // eight days
        `${T} + 1, ${T} + 7, now(), ${T} - 29`, // a week in the future
        `${T}, ${T} + 6, now() + interval '1 hour', ${T} - 29`, // a cutoff in the future
        `${T}, ${T} + 6, now(), ${T} + 1`, // a range starting tomorrow
        `${T}, ${T} + 6, now(), ${T} - 401`, // over 400 days
        `null, ${T} + 6, now(), ${T} - 29`,
        `${T}, ${T} + 6, null, ${T} - 29`,
        `${T}, ${T} + 6, now(), ${T} - 29, 'webinar'`, // no such form
        `${T}, ${T} + 6, now(), ${T} - 29, null, repeat('x', 201)`,
        `${T}, ${T} + 6, now(), ${T} - 29, null, null, repeat('x', 201)`,
      ]) {
        expect(await tx.code(`select public.admin_dashboard(${args})`), args).toBe("22023");
      }
      expect(await newLog(tx)).toEqual([]);
    });
  });
});

/*
 * Admin v3, pull request B (supabase/migrations/20261217074955_dashboard_v3.sql): the
 * function only adds keys. The Stage 7 function is created again under another name, in
 * this test's transaction (rolled back), and both answer for the same rows: every old
 * key is identical.
 */
const V3_KEYS = [
  "before",
  "contacts",
  "countries",
  "follow_ups",
  "grid",
  "pages",
  "people_status",
  "range_cards",
  "sources_days",
  "status_days",
];
const STAGE7 = (() => {
  const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/20261211205529_admin_v2_dashboard.sql"), "utf8");
  return sql
    .slice(sql.indexOf("create or replace function public.admin_dashboard("), sql.indexOf("$$;") + 3)
    .replace("create or replace function public.admin_dashboard(", "create function public.zz_stage7_dashboard(");
})();

async function withStage7(tx: Tx) {
  await tx.as({ role: "postgres" });
  await tx.q(STAGE7);
  await tx.q("grant create on schema public to lead_admin");
  await tx.q("alter function public.zz_stage7_dashboard(date, date, timestamptz, date, text, text, text) owner to lead_admin");
  await tx.q("revoke create on schema public from lead_admin");
  await tx.q("grant execute on function public.zz_stage7_dashboard(date, date, timestamptz, date, text, text, text) to authenticated");
}

type V3 = Answer & {
  range_cards: { this: Counts; before: Counts };
  before: { day: string; leads: number; visits: number; people: number }[];
  status_days: { day: string; new: number; contacted: number; booked: number; closed: number }[];
  contacts: { period: "this" | "before"; received: string; contacted: string | null }[];
  countries: { country: string; views: number; entries: number; people: number; leads: number }[];
  sources_days: { day: string; source: string; visits: number }[];
  pages: { path: string; views: number }[];
  grid: { dow: number; block: number; count: number }[];
  follow_ups: { on: string; count: number }[];
  people_status: { id: string; name: string; new: number; contacted: number; booked: number; closed: number }[] | null;
};

describe(`Admin v3 B: admin_dashboard only adds keys (${ENGINE})`, () => {
  it("every key of the Stage 7 answer is unchanged, for the owner and for staff, with and without a filter", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await withStage7(tx);
      for (const who of [as(OWNER, "aal2"), as(STAFF, "aal2")]) {
        for (const f of [{}, { form: "contact" }, { service: "Payroll" }, { heard: "" }] as Filter[]) {
          await tx.as(who);
          const params = [f.form ?? null, f.service ?? null, f.heard ?? null];
          const [{ a }] = await tx.q<{ a: Record<string, unknown> }>(
            `select public.admin_dashboard(${ARGS}, $1, $2, $3) as a`,
            params,
          );
          const [{ b }] = await tx.q<{ b: Record<string, unknown> }>(
            `select public.zz_stage7_dashboard(${ARGS}, $1, $2, $3) as b`,
            params,
          );
          expect(Object.keys(a).sort()).toEqual([...Object.keys(b), ...V3_KEYS].sort());
          for (const k of V3_KEYS) delete a[k];
          expect(a).toEqual(b);
        }
      }
    });
  });

  it("the range's tiles, the period before, the sparklines and the contacts", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      // One lead in the period before (40 days ago, inside the 30 days before the range).
      await tx.q(
        `insert into public.leads (created_at, form, first_name, email, status)
         values (now() - interval '40 days', 'contact', 'Old', 'old@example.test', 'contacted')`,
      );
      const a = (await dash(tx, as(OWNER, "aal2"))) as V3;
      expect(a.range_cards.this).toEqual({ new: 2, contacted: 2, booked: 1, closed: 2, clients: 1, spam: 2, total: 7 });
      expect(a.range_cards.before).toEqual({ new: 0, contacted: 1, booked: 0, closed: 0, clients: 0, spam: 0, total: 1 });
      expect(a.before).toHaveLength(a.days.length);
      expect(a.before.at(-1)!.day < a.days[0].day).toBe(true);
      expect(a.before.reduce((n, d) => n + d.leads, 0)).toBe(1);
      expect(a.status_days).toHaveLength(a.days.length);
      const sum = (k: "new" | "contacted" | "booked" | "closed") => a.status_days.reduce((n, d) => n + d[k], 0);
      expect([sum("new"), sum("contacted"), sum("booked"), sum("closed")]).toEqual([2, 2, 1, 2]);
      expect(a.contacts.filter((c) => c.period === "this")).toHaveLength(7);
      expect(a.contacts.filter((c) => c.period === "before")).toHaveLength(1);
      expect(a.contacts.filter((c) => c.contacted !== null)).toHaveLength(1);
    });
  });

  it("countries, visits by source, pages, the weekday grid and the follow-ups", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.q(`insert into public.visits_daily (day, path, source, views, entries) values (${TODAY}, '/contact', 'facebook', 2, 1)`);
      await tx.q(
        `insert into public.visits_country_daily (day, country, views, entries, people, leads)
         values (${TODAY}, 'US', 6, 3, 2, 1), (${TODAY}, 'ZZ', 1, 1, 0, 0), (${TODAY} - 60, 'CA', 9, 9, 9, 0)`,
      );
      await tx.q(`update public.leads set follow_up_on = ${TODAY} + 6 where id = $1`, [L1]);
      const a = (await dash(tx, as(STAFF, "aal2"))) as V3;
      expect(a.countries).toEqual([
        { country: "US", views: 6, entries: 3, people: 2, leads: 1 },
        { country: "ZZ", views: 1, entries: 1, people: 0, leads: 0 },
      ]);
      expect(a.sources_days.map(({ source, visits }) => ({ source, visits }))).toEqual([
        { source: "facebook", visits: 1 },
        { source: "google", visits: 3 },
      ]);
      expect(a.pages).toEqual([
        { path: "/", views: 5 },
        { path: "/contact", views: 2 },
      ]);
      expect(a.grid.reduce((n, g) => n + g.count, 0)).toBe(7);
      for (const g of a.grid) {
        expect(g.dow).toBeGreaterThanOrEqual(1);
        expect(g.dow).toBeLessThanOrEqual(7);
        expect(g.block).toBeGreaterThanOrEqual(0);
        expect(g.block).toBeLessThanOrEqual(7);
      }
      expect(a.follow_ups).toHaveLength(7);
      expect(a.follow_ups[0].on).toBe(a.today);
      // L3 (booked) is due today; L1 (new) in six days; L2's date is yesterday (overdue, not here).
      expect(a.follow_ups.map((d) => d.count)).toEqual([1, 0, 0, 0, 0, 0, 1]);
      expect(a.people_status).toBeNull();
    });
  });

  it("per person by status goes to the owner only", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = (await dash(tx, as(OWNER, "aal2"))) as V3;
      expect(a.people_status).toEqual([
        { id: OWNER, name: "Owner One", new: 0, contacted: 0, booked: 1, closed: 0 },
        { id: STAFF, name: "Staff One", new: 0, contacted: 2, booked: 0, closed: 1 },
      ]);
    });
  });
});
