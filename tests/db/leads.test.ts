import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Admin v2, Stage 3: leads, the daily work
 * (supabase/migrations/20261210193035_admin_v2_leads.sql, docs/admin-v2-plan.md C3, C4,
 * C12, F). Runs on PGlite locally and in "check", and on the Supabase image in the
 * "database" job. Most changes are made as STAFF (not an owner): staff work every lead (F).
 */

const OWNER = crypto.randomUUID();
const STAFF = crypto.randomUUID();
const OUTSIDER = crypto.randomUUID();
const S_OWNER = crypto.randomUUID();
const S_STAFF = crypto.randomUUID();
const S_OUTSIDER = crypto.randomUUID();
/** Five leads, A newest. A and C share a phone (typed differently), B and D an email. */
const [A, B, C, D, E] = [0, 1, 2, 3, 4].map(() => crypto.randomUUID());

const ownerMfa: Identity = { role: "authenticated", sub: OWNER, session: S_OWNER, aal: "aal2" };
const staffMfa: Identity = { role: "authenticated", sub: STAFF, session: S_STAFF, aal: "aal2" };

const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

let logBefore = 0;

async function seed(tx: Tx) {
  await tx.as({ role: "postgres" });
  // A clean slate inside this test's transaction (rolled back afterwards): on the CI stack
  // other test files may have left committed rows. Notes go with their leads.
  await tx.q("delete from public.leads");
  await tx.q(
    `insert into auth.users (id, email) values ($1, 'owner@example.test'), ($2, 'staff@example.test'), ($3, 'outsider@example.test')`,
    [OWNER, STAFF, OUTSIDER],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) values ($1, $4, now()), ($2, $5, now()), ($3, $6, now())`,
    [S_OWNER, S_STAFF, S_OUTSIDER, OWNER, STAFF, OUTSIDER],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner'), ($2, 'Staff Two', 'staff')`,
    [OWNER, STAFF],
  );
  await tx.q(
    `insert into public.leads (id, created_at, form, first_name, last_name, company, email, phone, service, status) values
       ($1, now() - interval '1 hour',  'contact',  'Avery',  'Stone', 'Stone 50% LLC', 'avery@example.test',  '+1 (214) 555-0101', 'Tax Preparation', 'new'),
       ($2, now() - interval '2 hours', 'home',     'Blake',  null,    null,            'blake@example.test',  null,                'Payroll',         'new'),
       ($3, now() - interval '3 hours', 'callback', 'Casey',  'Reed',  null,            null,                  '214-555-0101',      null,              'contacted'),
       ($4, now() - interval '4 hours', 'contact',  'Devon',  'Hale',  'Hale_Co',       ' BLAKE@example.test', '214-555-0104',      'Bookkeeping',     'booked'),
       ($5, now() - interval '5 hours', 'home',     'Emery',  null,    null,            'emery@example.test',  null,                'Tax Preparation', 'spam')`,
    [A, B, C, D, E],
  );
  const [{ last }] = await tx.q<{ last: string | number }>("select coalesce(max(id), 0) as last from public.audit_log");
  logBefore = Number(last);
}

type LogRow = { user_id: string | null; action: string; lead_id: string | null; detail: Record<string, unknown> };
async function newRows(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<LogRow>("select user_id, action, lead_id, detail from public.audit_log where id > $1 order by id", [
    logBefore,
  ]);
}

type Row = { id: string; first_name: string; before: boolean; due: string | null; assignee: string | null };
type Page = {
  rows: Row[];
  total: number;
  today: string;
  people: { user_id: string; name: string }[];
  services: string[];
};
async function page(tx: Tx, args = "") {
  const [{ p }] = await tx.q<{ p: Page }>(`select public.admin_leads(${args}) as p`);
  return p;
}
const names = (p: Page) => p.rows.map((r) => r.first_name);

describe(`the Leads table: admin_leads (C4, ${ENGINE})`, () => {
  it("a page of 10, 20 or 30 rows; any other size, sort, direction or view is refused, and nothing is logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      for (const size of [10, 20, 30]) expect((await page(tx, `p_size => ${size}`)).total).toBe(5);
      for (const bad of [
        "p_size => 25",
        "p_size => 1000",
        "p_size => 0",
        "p_sort => 'email'",
        "p_sort => 'created_at; drop table public.leads'",
        "p_dir => 'up'",
        "p_view => 'everything'",
        "p_page => 0",
        "p_form => 'other'",
        "p_from => '2026-12-10', p_to => '2026-12-01'",
        `p_person => '${STAFF}', p_unassigned => true`,
        `p_search => '${"x".repeat(101)}'`,
      ]) {
        await tx.as(staffMfa);
        expect(await tx.code(`select public.admin_leads(${bad})`), bad).toBe("22023");
      }
      expect((await newRows(tx)).map((r) => r.action)).toEqual(["view_list", "view_list", "view_list"]);
    });
  });

  it("each read writes one view_list row with the caller, the filters and the view, never the search text", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      await page(
        tx,
        "p_search => 'Avery', p_status => 'new', p_view => 'all', p_sort => 'name', p_dir => 'asc', p_size => 10",
      );
      const rows = await newRows(tx);
      expect(rows).toEqual([
        {
          user_id: STAFF,
          action: "view_list",
          lead_id: null,
          detail: { view: "all", status: "new", search: true, sort: "name", dir: "asc", page: 1, size: 10, rows: 1 },
        },
      ]);
      expect(JSON.stringify(rows)).not.toContain("Avery");
    });
  });

  it("search: name, email, phone digits (any way typed) and company; % and _ are plain characters", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      const find = async (q: string) => names(await page(tx, `p_search => $$${q}$$`)).sort();
      expect(await find("casey reed")).toEqual(["Casey"]);
      expect(await find("BLAKE@")).toEqual(["Blake", "Devon"]);
      expect(await find("(214) 555-0101")).toEqual(["Avery", "Casey"]);
      expect(await find("+1 214 555 0104")).toEqual(["Devon"]);
      expect(await find("stone 50%")).toEqual(["Avery"]);
      expect(await find("50%")).toEqual(["Avery"]);
      expect(await find("%")).toEqual(["Avery"]); // the one company with a % in its name
      expect(await find("5%")).toEqual([]); // as a wildcard it would match "50%" and every phone
      expect(await find("hale_co")).toEqual(["Devon"]);
      expect(await find("_")).toEqual(["Devon"]);
      expect(await find("  ")).toEqual(["Avery", "Blake", "Casey", "Devon", "Emery"]);
    });
  });

  it("filters: status, form, service, person, unassigned, received dates in Central time", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("update public.leads set assigned_to = $1 where id in ($2, $3)", [STAFF, A, D]);
      // 23:30 in Dallas on 9 December is 05:30 UTC on the 10th.
      await tx.q("update public.leads set created_at = '2026-12-10 05:30:00+00' where id = $1", [E]);
      await tx.as(staffMfa);
      expect(names(await page(tx, "p_status => 'new'"))).toEqual(["Avery", "Blake"]);
      expect(names(await page(tx, "p_form => 'home'"))).toEqual(["Blake", "Emery"]);
      expect(names(await page(tx, "p_service => 'Tax Preparation'"))).toEqual(["Avery", "Emery"]);
      expect(names(await page(tx, `p_person => '${STAFF}'`))).toEqual(["Avery", "Devon"]);
      expect(names(await page(tx, "p_unassigned => true"))).toEqual(["Blake", "Casey", "Emery"]);
      expect(names(await page(tx, "p_from => '2026-12-09', p_to => '2026-12-09'"))).toEqual(["Emery"]);
      expect(names(await page(tx, "p_from => '2026-12-08', p_to => '2026-12-08'"))).toEqual([]);
      const p = await page(tx);
      expect(p.people.map((m) => m.name)).toEqual(["Owner One", "Staff Two"]);
      expect(p.services).toEqual(["Bookkeeping", "Payroll", "Tax Preparation"]);
    });
  });

  it("views: mine, unassigned (open leads), overdue and due today (Central time), booked this week", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("update public.leads set assigned_to = $1 where id = $2", [STAFF, A]);
      await tx.q("update public.leads set follow_up_on = private.firm_today() - 1 where id in ($1, $2)", [B, E]);
      await tx.q("update public.leads set follow_up_on = private.firm_today() where id = $1", [C]);
      await tx.as(staffMfa);
      expect(names(await page(tx, "p_view => 'mine'"))).toEqual(["Avery"]);
      // Spam is not work to do.
      expect(names(await page(tx, "p_view => 'unassigned'"))).toEqual(["Blake", "Casey", "Devon"]);
      expect(names(await page(tx, "p_view => 'overdue'"))).toEqual(["Blake"]);
      const all = await page(tx);
      expect(Object.fromEntries(all.rows.map((r) => [r.first_name, r.due]))).toEqual({
        Avery: null,
        Blake: "overdue",
        Casey: "today",
        Devon: null,
        Emery: null,
      });
      // Devon was booked before v2 (no log row this week); Blake is booked now.
      expect(names(await page(tx, "p_view => 'booked_week'"))).toEqual([]);
      await tx.q("select public.admin_set_status(array[$1]::uuid[], 'booked')", [B]);
      expect(names(await page(tx, "p_view => 'booked_week'"))).toEqual(["Blake"]);
      // The owner's own leads are not staff's.
      await tx.as(ownerMfa);
      expect(names(await page(tx, "p_view => 'mine'"))).toEqual([]);
    });
  });

  it("sorting by received, name, status, follow-up and person; pages; 'contacted us before' marks the later lead", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("update public.leads set assigned_to = $1 where id = $2", [OWNER, C]);
      await tx.q("update public.leads set assigned_to = $1 where id = $2", [STAFF, A]);
      await tx.q("update public.leads set follow_up_on = private.firm_today() + 3 where id = $1", [D]);
      await tx.q("update public.leads set follow_up_on = private.firm_today() + 1 where id = $1", [B]);
      await tx.as(staffMfa);
      expect(names(await page(tx))).toEqual(["Avery", "Blake", "Casey", "Devon", "Emery"]);
      expect(names(await page(tx, "p_dir => 'asc'"))).toEqual(["Emery", "Devon", "Casey", "Blake", "Avery"]);
      expect(names(await page(tx, "p_sort => 'name', p_dir => 'desc'"))).toEqual([
        "Emery",
        "Devon",
        "Casey",
        "Blake",
        "Avery",
      ]);
      expect(names(await page(tx, "p_sort => 'status', p_dir => 'asc'"))).toEqual([
        "Avery",
        "Blake",
        "Casey",
        "Devon",
        "Emery",
      ]);
      expect(names(await page(tx, "p_sort => 'follow_up', p_dir => 'asc'"))).toEqual([
        "Blake",
        "Devon",
        "Avery",
        "Casey",
        "Emery",
      ]);
      expect(names(await page(tx, "p_sort => 'person', p_dir => 'asc'"))).toEqual([
        "Casey",
        "Avery",
        "Blake",
        "Devon",
        "Emery",
      ]);
      expect(names(await page(tx, "p_size => 10, p_page => 2"))).toEqual([]);
      const all = await page(tx);
      expect(all.rows.filter((r) => r.before).map((r) => r.first_name)).toEqual(["Avery", "Blake"]);
    });
  });
});

describe(`one lead: admin_lead (C4, R3, ${ENGINE})`, () => {
  it("details, notes with their authors, the history by everyone (the owner's work included), other requests", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerMfa);
      await tx.q("select public.admin_assign(array[$1]::uuid[], $2)", [C, STAFF]);
      await tx.q("select public.admin_add_note($1, 'Owner: call after lunch.')", [C]);
      await tx.as(staffMfa);
      await tx.q("select public.admin_log_contact($1, 'voicemail', 'Left a voicemail.')", [C]);
      await tx.as(staffMfa);
      type Lead = {
        lead: { id: string; assignee: string; status: string; staff_note?: unknown };
        notes: { kind: string; body: string; author: string }[];
        history: { action: string; staff_name: string | null; detail: Record<string, unknown> }[];
        others: { id: string; status: string }[];
      };
      const [{ one }] = await tx.q<{ one: Lead }>("select public.admin_lead($1) as one", [C]);
      expect(one.lead).toMatchObject({ id: C, assignee: "Staff Two", status: "contacted" });
      expect(one.lead).not.toHaveProperty("staff_note");
      expect(one.notes.map((n) => [n.kind, n.body, n.author])).toEqual([
        ["voicemail", "Left a voicemail.", "Staff Two"],
        ["note", "Owner: call after lunch.", "Owner One"],
      ]);
      expect(one.history.map((h) => [h.action, h.staff_name])).toEqual([
        ["view_lead", "Staff Two"],
        ["contact_logged", "Staff Two"],
        ["note_added", "Owner One"],
        ["assigned", "Owner One"],
      ]);
      // The same phone typed another way: Avery's later request.
      expect(one.others).toEqual([expect.objectContaining({ id: A, status: "new" })]);
      expect((await newRows(tx)).filter((r) => r.action === "view_lead")).toEqual([
        { user_id: STAFF, action: "view_lead", lead_id: C, detail: {} },
      ]);
    });
  });

  it("no such lead: null, and nothing is logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect(await tx.q("select public.admin_lead($1) as one", [crypto.randomUUID()])).toEqual([{ one: null }]);
      expect(await newRows(tx)).toEqual([]);
    });
  });
});

describe(`work on a lead: each change logged by a trigger (C1, C4, ${ENGINE})`, () => {
  it("assign: I'll take it, another member, nobody; never someone who is not a member", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect(await tx.q("select public.admin_assign(array[$1]::uuid[], $2) as n", [A, STAFF])).toEqual([{ n: 1 }]);
      await tx.q("select public.admin_assign(array[$1]::uuid[], $2)", [A, STAFF]); // already: nothing logged
      await tx.q("select public.admin_assign(array[$1]::uuid[], $2)", [A, OWNER]);
      await tx.q("select public.admin_assign(array[$1]::uuid[], null)", [A]);
      expect(await tx.code("select public.admin_assign(array[$1]::uuid[], $2)", [A, OUTSIDER])).toBe("22023");
      expect((await newRows(tx)).map((r) => [r.user_id, r.action, r.lead_id, r.detail])).toEqual([
        [STAFF, "assigned", A, { from: null, to: STAFF }],
        [STAFF, "assigned", A, { from: STAFF, to: OWNER }],
        [STAFF, "assigned", A, { from: OWNER, to: null }],
      ]);
    });
  });

  it("contact log: the first contact moves a New lead to Contacted; a Booked lead keeps its status", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect(await tx.q("select public.admin_log_contact($1, 'no_answer', null) as ok", [A])).toEqual([{ ok: true }]);
      await tx.q("select public.admin_log_contact($1, 'spoke', '  Booked a call.  ')", [D]);
      await tx.q("select public.admin_log_contact($1, 'emailed', null)", [A]); // already contacted
      for (const [kind, note] of [
        ["called", null],
        ["note", null],
        ["spoke", "x".repeat(501)],
      ])
        expect(await tx.code("select public.admin_log_contact($1, $2, $3)", [A, kind, note]), String(kind)).not.toBe(
          "ok",
        );
      expect(await tx.q("select public.admin_log_contact($1, 'spoke', null) as ok", [crypto.randomUUID()])).toEqual([
        { ok: false },
      ]);
      const rows = await newRows(tx);
      expect(rows.map((r) => [r.user_id, r.action, r.lead_id, { ...r.detail, note: undefined }])).toEqual([
        [STAFF, "contact_logged", A, { kind: "no_answer", note: undefined }],
        [STAFF, "status_changed", A, { from: "new", to: "contacted", cause: "first_contact", note: undefined }],
        [STAFF, "contact_logged", D, { kind: "spoke", note: undefined }],
        [STAFF, "contact_logged", A, { kind: "emailed", note: undefined }],
      ]);
      await tx.as({ role: "postgres" });
      expect(await tx.q("select status::text as s from public.leads where id = $1", [D])).toEqual([{ s: "booked" }]);
      expect(
        await tx.q("select kind::text as kind, body, author_id from public.lead_notes where lead_id = $1", [D]),
      ).toEqual([{ kind: "spoke", body: "Booked a call.", author_id: STAFF }]);
    });
  });

  it("notes: 1 to 2,000 characters, trimmed; the text is never copied into the log", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect(await tx.q("select public.admin_add_note($1, '  Sent the checklist.  ') as ok", [A])).toEqual([
        { ok: true },
      ]);
      expect(await tx.code("select public.admin_add_note($1, '   ')", [A])).toBe("22023");
      expect(await tx.code("select public.admin_add_note($1, $2)", [A, "x".repeat(2001)])).toBe("22023");
      expect(await tx.q("select public.admin_add_note($1, $2) as ok", [A, "x".repeat(2000)])).toEqual([{ ok: true }]);
      const rows = await newRows(tx);
      expect(rows.map((r) => [r.action, r.detail.kind])).toEqual([
        ["note_added", "note"],
        ["note_added", "note"],
      ]);
      expect(JSON.stringify(rows)).not.toContain("checklist");
    });
  });

  it("follow-up: today to two years ahead in Central time, or none; an earlier date is refused", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      const [{ today }] = await tx.q<{ today: string }>("select (public.admin_leads() ->> 'today') as today");
      const plus = (d: number) => {
        const t = new Date(`${today}T12:00:00Z`);
        t.setUTCDate(t.getUTCDate() + d);
        return t.toISOString().slice(0, 10);
      };
      expect(await tx.q("select public.admin_set_follow_up($1, $2::date) as ok", [A, plus(0)])).toEqual([{ ok: true }]);
      await tx.q("select public.admin_set_follow_up($1, $2::date)", [A, plus(730)]);
      expect(await tx.code("select public.admin_set_follow_up($1, $2::date)", [A, plus(-1)])).toBe("22023");
      expect(await tx.code("select public.admin_set_follow_up($1, $2::date)", [A, plus(731)])).toBe("22023");
      await tx.q("select public.admin_set_follow_up($1, null)", [A]);
      expect((await newRows(tx)).filter((r) => r.action === "follow_up_set").map((r) => r.detail)).toEqual([
        { from: null, to: plus(0) },
        { from: plus(0), to: plus(730) },
        { from: plus(730), to: null },
      ]);
    });
  });

  it("closing needs an outcome (client, not a fit, no reply); another status clears it", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect(await tx.code("select public.admin_set_status(array[$1]::uuid[], 'closed')", [A])).toBe("22023");
      expect(await tx.code("select public.admin_set_status(array[$1]::uuid[], 'closed', 'not_recorded')", [A])).toBe(
        "22023",
      );
      expect(await tx.code("select public.admin_set_status(array[$1]::uuid[], 'booked', 'client')", [A])).toBe("22023");
      await tx.q("select public.admin_set_status(array[$1]::uuid[], 'closed', 'client')", [A]);
      await tx.q("select public.admin_set_status(array[$1]::uuid[], 'closed', 'not_fit')", [A]);
      await tx.as({ role: "postgres" });
      const [closed] = await tx.q<{ outcome: string; closed_at: Date | null }>(
        "select outcome::text as outcome, closed_at from public.leads where id = $1",
        [A],
      );
      expect(closed.outcome).toBe("not_fit");
      expect(closed.closed_at).toBeInstanceOf(Date);
      await tx.as(staffMfa);
      await tx.q("select public.admin_set_status(array[$1]::uuid[], 'contacted')", [A]);
      await tx.as({ role: "postgres" });
      expect(await tx.q("select outcome, closed_at from public.leads where id = $1", [A])).toEqual([
        { outcome: null, closed_at: null },
      ]);
      // Closed anywhere else without an outcome (an old admin tab, the SQL editor, an
      // import): "not recorded", like the leads closed before v2; logged with no person.
      await tx.q("update public.leads set status = 'closed' where id = $1", [B]);
      const [other] = await tx.q<{ outcome: string; closed_at: Date | null }>(
        "select outcome::text as outcome, closed_at from public.leads where id = $1",
        [B],
      );
      expect(other.outcome).toBe("not_recorded");
      expect(other.closed_at).toBeInstanceOf(Date);
      const [inserted] = await tx.q<{ outcome: string; closed_at: Date | null }>(
        "insert into public.leads (first_name, form, email, status) values ('Imported', 'contact', 'imported@example.test', 'closed') returning outcome::text as outcome, closed_at",
      );
      expect(inserted.outcome).toBe("not_recorded");
      expect(inserted.closed_at).toBeInstanceOf(Date);
      // The constraint stays behind the trigger: no closed lead without an outcome.
      expect(
        await tx.q("select 1 from pg_constraint where conname = 'leads_closed_outcome' and convalidated"),
      ).toHaveLength(1);
      expect((await newRows(tx)).map((r) => [r.user_id, r.action, r.detail])).toEqual([
        [STAFF, "status_changed", { from: "new", to: "closed" }],
        [STAFF, "closed", { outcome: "client" }],
        [STAFF, "closed", { outcome: "not_fit" }],
        [STAFF, "status_changed", { from: "closed", to: "contacted" }],
        [null, "status_changed", { from: "new", to: "closed" }],
        [null, "closed", { outcome: "not_recorded" }],
      ]);
    });
  });

  it("bulk: status and person of up to 30 leads in one request, all or nothing, one bulk_changed row", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      const n = await tx.q("select public.admin_bulk(array[$1, $2]::uuid[], 'booked', null, $3) as n", [A, B, STAFF]);
      expect(n).toEqual([{ n: 2 }]);
      const rows = await newRows(tx);
      expect(rows.map((r) => [r.action, r.lead_id])).toEqual([
        ["status_changed", A],
        ["status_changed", B],
        ["assigned", A],
        ["assigned", B],
        ["bulk_changed", null],
      ]);
      expect(rows.at(-1)).toEqual({
        user_id: STAFF,
        action: "bulk_changed",
        lead_id: null,
        detail: { count: 2, status: "booked", assignee: STAFF, leads: [A, B] },
      });
      // 31 leads, a repeat, an unknown lead, nothing to change: refused, nothing changed.
      const many = Array.from({ length: 31 }, () => crypto.randomUUID());
      await tx.as(staffMfa);
      expect(await tx.code("select public.admin_bulk($1::uuid[], 'spam')", [many])).toBe("22023");
      expect(await tx.code("select public.admin_bulk(array[$1, $1]::uuid[], 'spam')", [C])).toBe("22023");
      expect(await tx.code("select public.admin_bulk(array[$1, $2]::uuid[], 'spam')", [C, crypto.randomUUID()])).toBe(
        "P0002",
      );
      expect(await tx.code("select public.admin_bulk(array[$1]::uuid[])", [C])).toBe("22023");
      expect(await tx.code("select public.admin_bulk(array[$1]::uuid[], 'closed')", [C])).toBe("22023");
      await tx.as({ role: "postgres" });
      expect(await tx.q("select status::text as s from public.leads where id = $1", [C])).toEqual([{ s: "contacted" }]);
      expect((await newRows(tx)).length).toBe(rows.length);
      // Unassign several at once.
      await tx.as(staffMfa);
      await tx.q("select public.admin_bulk(array[$1, $2]::uuid[], p_unassign => true)", [A, B]);
      expect((await newRows(tx)).at(-1)?.detail).toEqual({ count: 2, assignee: "none", leads: [A, B] });
    });
  });

  it("a change made in the SQL editor is logged with no person", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("update public.leads set assigned_to = $1, follow_up_on = '2027-01-04' where id = $2", [STAFF, A]);
      await tx.q("update public.leads set status = 'closed', outcome = 'no_reply' where id = $1", [A]);
      await tx.q(
        "insert into public.lead_notes (lead_id, kind, body) values ($1, 'note', 'Typed in the SQL editor.')",
        [A],
      );
      expect((await newRows(tx)).map((r) => [r.user_id, r.action])).toEqual([
        [null, "assigned"],
        [null, "follow_up_set"],
        [null, "status_changed"],
        [null, "closed"],
        [null, "note_added"],
      ]);
    });
  });
});

describe(`notes are add only, and chained (C3, L1, ${ENGINE})`, () => {
  it("through the API, even as the owner: no insert, update or delete on lead_notes", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(ownerMfa);
      await tx.q("select public.admin_add_note($1, 'Hello')", [A]);
      await tx.as(ownerMfa);
      for (const sql of [
        `insert into public.lead_notes (lead_id, kind, body) values ('${A}', 'note', 'x')`,
        "update public.lead_notes set body = 'changed'",
        "delete from public.lead_notes",
      ])
        expect(await tx.code(sql), sql).toBe("42501");
      // Not even the functions' owner may change or delete one.
      await tx.q("set local role lead_admin");
      expect(await tx.code("update public.lead_notes set body = 'changed'")).toBe("42501");
      expect(await tx.code("delete from public.lead_notes")).toBe("42501");
    });
  });

  it("as postgres (the SQL editor): no change, no delete while the lead exists, no truncate", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      await tx.q("select public.admin_add_note($1, 'Hello')", [A]);
      await tx.as({ role: "postgres" });
      expect(await tx.code("update public.lead_notes set body = 'changed'")).toBe("42501");
      expect(await tx.code("delete from public.lead_notes where lead_id = $1", [A])).toBe("42501");
      expect(await tx.code("truncate public.lead_notes")).toBe("42501");
      expect(await tx.q("select body from public.lead_notes where lead_id = $1", [A])).toEqual([{ body: "Hello" }]);
    });
  });

  it("a note goes only with its lead; its place in the chain stays and the chain stays intact", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      await tx.q("select public.admin_add_note($1, 'First')", [A]);
      await tx.q("select public.admin_log_contact($1, 'spoke', 'Second')", [B]);
      await tx.q("select public.admin_add_note($1, 'Third')", [A]);
      await tx.as({ role: "postgres" });
      await tx.q("delete from public.leads where id = $1", [A]);
      expect(await tx.q("select count(*)::int as n from public.lead_notes where lead_id = $1", [A])).toEqual([
        { n: 0 },
      ]);
      expect(await tx.q("select count(*)::int as n from private.lead_note_gone where lead_id = $1", [A])).toEqual([
        { n: 2 },
      ]);
      expect(JSON.stringify(await tx.q("select * from private.lead_note_gone"))).not.toMatch(/First|Third/);
      const [{ c }] = await tx.q<{ c: Record<string, unknown> }>("select private.notes_chain_status() as c");
      expect(c).toMatchObject({ intact: true, first_broken: null, gone: 2 });
    });
  });

  it("a note changed or removed after dropping the protection shows as broken; the writer cannot choose the chain", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      for (const body of ["One", "Two", "Three"]) await tx.q("select public.admin_add_note($1, $2)", [A, body]);
      await tx.as({ role: "postgres" });
      const notes = await tx.q<{ chain_seq: string }>(
        "select chain_seq from public.lead_notes where lead_id = $1 order by id",
        [A],
      );
      const seqs = notes.map((n) => Number(n.chain_seq));
      expect(seqs).toEqual([seqs[0], seqs[0] + 1, seqs[0] + 2]);
      // The chain columns sent by a writer are replaced.
      await tx.q(
        `insert into public.lead_notes (lead_id, kind, body, chain_seq, prev_hash, hash)
         values ($1, 'note', 'Four', 1, '\\x00', '\\x00')`,
        [A],
      );
      expect(
        await tx.q("select chain_seq::int = $2 as ok from public.lead_notes where lead_id = $1 and body = 'Four'", [
          A,
          seqs[0] + 3,
        ]),
      ).toEqual([{ ok: true }]);
      await tx.q("alter table public.lead_notes disable trigger lead_notes_add_only");
      await tx.q("update public.lead_notes set body = 'Two (changed)' where lead_id = $1 and body = 'Two'", [A]);
      const [{ c }] = await tx.q<{ c: { intact: boolean; first_broken: number } }>(
        "select private.notes_chain_status() as c",
      );
      expect(c).toMatchObject({ intact: false, first_broken: seqs[1] });
      // A removed note on a lead that still exists breaks it too (no place is left for it).
      await tx.q("update public.lead_notes set body = 'Two' where lead_id = $1 and body = 'Two (changed)'", [A]);
      await tx.q("delete from public.lead_notes where lead_id = $1 and body = 'Three'", [A]);
      const [{ d }] = await tx.q<{ d: { intact: boolean; first_broken: number } }>(
        "select private.notes_chain_status() as d",
      );
      expect(d).toMatchObject({ intact: false, first_broken: seqs[2] + 1 });
    });
  });

  it("the owner's 'Check the record' checks both chains", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      await tx.q("select public.admin_add_note($1, 'Hello')", [A]);
      await tx.as(ownerMfa);
      const [{ r }] = await tx.q<{ r: { chain: { intact: boolean }; notes_chain: { intact: boolean } } }>(
        "select public.admin_audit_log(1, null, null, null, null, null, true) as r",
      );
      expect(r.chain).toMatchObject({ intact: true });
      expect(r.notes_chain).toMatchObject({ intact: true });
      const [{ plain }] = await tx.q<{ plain: { notes_chain: unknown } }>("select public.admin_audit_log(1) as plain");
      expect(plain.notes_chain).toBeNull();
    });
  });
});
