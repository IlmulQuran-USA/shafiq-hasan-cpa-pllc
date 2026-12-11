import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Admin v2, Stage 4: delete and export, owner only
 * (supabase/migrations/20261211100512_admin_v2_delete_export.sql, docs/admin-v2-plan.md
 * C6, C7, F, L2, L4, L10). Runs on PGlite locally and in "check", and on the Supabase
 * image in the "database" job.
 *
 * "A fresh code": the time of the last authenticator check, which Auth writes into the
 * token's `amr` list (harness.ts `codeAt`). Each request below sets it as Auth would.
 */

const OWNER = crypto.randomUUID();
const STAFF = crypto.randomUUID();
const S_OWNER = crypto.randomUUID();
const S_STAFF = crypto.randomUUID();
/** Four leads, A newest. A has two notes. */
const [A, B, C, D] = [0, 1, 2, 3].map(() => crypto.randomUUID());

const nowS = () => Math.floor(Date.now() / 1000);
const owner = (codeAt?: number): Identity => ({
  role: "authenticated",
  sub: OWNER,
  session: S_OWNER,
  aal: "aal2",
  codeAt,
});
const staff = (codeAt?: number): Identity => ({
  role: "authenticated",
  sub: STAFF,
  session: S_STAFF,
  aal: "aal2",
  codeAt,
});
const REASON = "Test request from our own team.";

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
  // A clean slate inside this test's transaction (rolled back afterwards).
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
  await tx.q(
    `insert into public.leads (id, created_at, form, first_name, last_name, email, phone, message, status) values
       ($1, '2026-12-11 15:00:00+00', 'contact',  'Avery', 'Stone', 'avery@example.test', '214-555-0101', 'Private words.', 'new'),
       ($2, '2026-12-11 14:00:00+00', 'home',     'Blake', null,    'blake@example.test', null,           null,             'new'),
       ($3, '2026-12-11 13:00:00+00', 'callback', 'Casey', null,    null,                 '214-555-0103', null,             'contacted'),
       ($4, '2026-12-11 12:00:00+00', 'contact',  'Devon', null,    'devon@example.test', null,           null,             'spam')`,
    [A, B, C, D],
  );
  await tx.q(
    `insert into public.lead_notes (lead_id, author_id, kind, body) values ($1, $2, 'note', 'Called twice.'), ($1, $2, 'spoke', null)`,
    [A, STAFF],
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
async function leadIds(tx: Tx) {
  await tx.as({ role: "postgres" });
  return (await tx.q<{ id: string }>("select id from public.leads order by created_at desc")).map((r) => r.id);
}

describe(`delete (C6, checklist 3.1 to 3.3, ${ENGINE})`, () => {
  it("an owner with a fresh code deletes several leads with a reason: one row each, with no personal data", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(owner(nowS() - 60));
      expect(await tx.q("select public.admin_delete_leads($1, $2) as n", [[A, C], `  ${REASON}  `])).toEqual([
        { n: 2 },
      ]);
      expect(await leadIds(tx)).toEqual([B, D]);
      // The notes went with their lead (N-D5) and left their places in the notes' chain.
      expect(await tx.q("select 1 from public.lead_notes where lead_id = $1", [A])).toEqual([]);
      const rows = await newRows(tx);
      expect(rows.map((r) => [r.user_id, r.action, r.lead_id])).toEqual([
        [OWNER, "deleted", A],
        [OWNER, "deleted", C],
      ]);
      expect(rows[0].detail).toEqual({
        form: "contact",
        received_at: expect.stringMatching(/^2026-12-11T15:00:00/),
        reason: REASON,
        notes: 2,
      });
      expect(rows[1].detail).toMatchObject({ form: "callback", notes: 0, reason: REASON });
      // Which lead, who, when, why: never a name, email, phone or message (3.3).
      const text = JSON.stringify(rows);
      for (const personal of ["Avery", "Stone", "avery@", "555-0101", "Private words", "Casey", "555-0103"]) {
        expect(text).not.toContain(personal);
      }
      const [{ log, notes }] = await tx.q<{ log: object; notes: object }>(
        "select private.audit_chain_status() as log, private.notes_chain_status() as notes",
      );
      expect(log).toMatchObject({ intact: true });
      expect(notes).toMatchObject({ intact: true });
    });
  });

  it("staff are refused, even with a fresh code: nothing deleted, nothing logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staff(nowS()));
      expect(await tx.code("select public.admin_delete_leads($1, $2)", [[A], REASON])).toBe("42501");
      // Directly on the table: no right at all for the API role.
      expect(await tx.code("delete from public.leads where id = $1", [A])).toBe("42501");
      expect(await leadIds(tx)).toEqual([A, B, C, D]);
      expect(await newRows(tx)).toEqual([]);
    });
  });

  it("an owner needs a code from the last 5 minutes (L2): none, too old or in the future is AD001", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      for (const codeAt of [undefined, nowS() - 6 * 60, nowS() + 10 * 60]) {
        await tx.as(owner(codeAt));
        expect(await tx.code("select public.admin_delete_leads($1, $2)", [[A], REASON]), String(codeAt)).toBe("AD001");
      }
      // A session without the second factor is not an owner here at all.
      await tx.as({ role: "authenticated", sub: OWNER, session: S_OWNER, aal: "aal1", codeAt: nowS() });
      expect(await tx.code("select public.admin_delete_leads($1, $2)", [[A], REASON])).toBe("42501");
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.admin_delete_leads($1, $2)", [[A], REASON])).toBe("42501");
      expect(await leadIds(tx)).toEqual([A, B, C, D]);
      expect(await newRows(tx)).toEqual([]);
    });
  });

  it("the reason is 10 to 300 characters; 1 to 30 different leads; a missing lead stops the whole delete", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(owner(nowS()));
      const del = (ids: string[], reason: string | null) =>
        tx.code("select public.admin_delete_leads($1, $2)", [ids, reason]);
      expect(await del([A], null)).toBe("22023");
      expect(await del([A], "  too short  ")).toBe("22023");
      expect(await del([A], "x".repeat(301))).toBe("22023");
      expect(await del([], REASON)).toBe("22023");
      expect(await del([A, A], REASON)).toBe("22023");
      expect(
        await del(
          Array.from({ length: 31 }, () => crypto.randomUUID()),
          REASON,
        ),
      ).toBe("22023");
      expect(await del([A, crypto.randomUUID()], REASON)).toBe("P0002");
      expect(await leadIds(tx)).toEqual([A, B, C, D]);
      expect(await newRows(tx)).toEqual([]);
      await tx.as(owner(nowS()));
      expect(await del([A], "x".repeat(300))).toBe("ok");
    });
  });

  it("a delete outside the admin (SQL editor) is logged with no person and no reason", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("delete from public.leads where id = $1", [A]);
      expect((await newRows(tx)).map((r) => [r.user_id, r.action, r.lead_id, r.detail])).toEqual([
        [null, "deleted", A, { form: "contact", received_at: expect.any(String), reason: null, notes: 2 }],
      ]);
    });
  });
});

describe(`export (C7, L2, L4, ${ENGINE})`, () => {
  it("an owner with a fresh code and a reason gets every lead of the filter, every column; logged once", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(owner(nowS() - 10));
      const [{ rows }] = await tx.q<{ rows: { id: string; email: string | null; message: string | null }[] }>(
        "select public.admin_export($1, p_status => 'new') as rows",
        [REASON],
      );
      expect(rows.map((r) => r.id)).toEqual([A, B]);
      expect(rows[0]).toMatchObject({ email: "avery@example.test", message: "Private words." });
      // The same search and view as the Leads table: a phone by its digits.
      const [{ found }] = await tx.q<{ found: { id: string }[] }>(
        "select public.admin_export($1, p_search => '2145550103') as found",
        [REASON],
      );
      expect(found.map((r) => r.id)).toEqual([C]);
      expect((await newRows(tx)).map((r) => [r.user_id, r.action, r.detail])).toEqual([
        [OWNER, "export", { view: "all", status: "new", rows: 2, reason: REASON }],
        // The search is logged as made, never its words.
        [OWNER, "export", { view: "all", search: true, rows: 1, reason: REASON }],
      ]);
    });
  });

  it("the file has exactly the rows the table counts, on every page", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(owner(nowS()));
      const [{ page }] = await tx.q<{ page: { total: number } }>("select public.admin_leads(p_size => 10) as page");
      const [{ rows }] = await tx.q<{ rows: unknown[] }>("select public.admin_export($1) as rows", [REASON]);
      expect(rows).toHaveLength(page.total);
    });
  });

  it("staff are refused; an owner needs a fresh code and a reason; a bad filter is refused; nothing logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staff(nowS()));
      expect(await tx.code("select public.admin_export($1)", [REASON])).toBe("42501");
      await tx.as(owner(nowS() - 6 * 60));
      expect(await tx.code("select public.admin_export($1)", [REASON])).toBe("AD001");
      await tx.as(owner(nowS()));
      expect(await tx.code("select public.admin_export($1)", ["short"])).toBe("22023");
      expect(await tx.code("select public.admin_export($1, p_view => 'everything')", [REASON])).toBe("22023");
      expect(await tx.code("select public.admin_export($1, p_form => 'other')", [REASON])).toBe("22023");
      expect(await newRows(tx)).toEqual([]);
    });
  });
});

describe(`the Audit log as a CSV file (L10, ${ENGINE})`, () => {
  it("an owner with a fresh code gets the rows of the filter, newest first, and the total; logged after", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(owner(nowS()));
      await tx.q("select public.admin_lead($1)", [B]);
      await tx.q("select public.admin_lead($1)", [A]);
      const [{ file }] = await tx.q<{
        file: {
          rows: { action: string; lead_id: string; staff_name: string }[];
          total: number;
          people: { name: string }[];
        };
      }>("select public.admin_audit_export(p_action => 'view_lead') as file");
      expect(file.total).toBe(2);
      // The team's names, for the details that name a person (as the page's own list).
      expect(file.people.map((p) => p.name)).toContain("Owner One");
      expect(file.rows.map((r) => [r.action, r.lead_id, r.staff_name])).toEqual([
        ["view_lead", A, "Owner One"],
        ["view_lead", B, "Owner One"],
      ]);
      expect((await newRows(tx)).at(-1)).toEqual({
        user_id: OWNER,
        action: "export",
        lead_id: null,
        detail: { what: "audit_log", action: "view_lead", rows: 2 },
      });
    });
  });

  it("staff are refused; an owner without a fresh code gets AD001", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staff(nowS()));
      expect(await tx.code("select public.admin_audit_export()")).toBe("42501");
      await tx.as(owner());
      expect(await tx.code("select public.admin_audit_export()")).toBe("AD001");
      expect(await newRows(tx)).toEqual([]);
    });
  });
});
