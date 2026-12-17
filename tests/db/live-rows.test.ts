import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BEFORE_CONTRACT, inTx, openDbInSteps } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Each migration on rows like the live database has (tests/db/live-rows/), applied in
 * steps the way the owner pushes them (harness.ts openDbInSteps). Nothing is lost,
 * nothing already written changes, and the app that is live while a migration is pushed
 * keeps working until its pull request is merged (expand only).
 *
 * PGlite here and in both CI jobs; in the "database" job also on the Supabase image,
 * built with `supabase db push` in the same steps (tests/db/live-rows/apply.mjs).
 *
 * Stage 8's contract drops the Phase 5 functions and the single note (leads.staff_note).
 * The tests of what each earlier stage kept for the app live during its push run on the
 * steps before the contract (DB_STAGE=before-contract), unchanged; on the full steps the
 * contract's own tests (tests/db/contract.test.ts) check that nothing they kept was lost.
 */

const ENGINE = process.env.DB_STEPS_URL ? "Supabase image, db push in steps" : "PGlite, in steps";
/** The rows files' fixed stand-in ids (built, as there: no id-shaped literals in the files). */
const fixedId = (prefix: string, n: number) => `${prefix}000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const FRONT_DESK = fixedId("5a", 1);
const NOT_STAFF = fixedId("5a", 2);
const lead = (n: number) => fixedId("1e", n);

let db: Awaited<ReturnType<typeof openDbInSteps>>;
beforeAll(async () => {
  db = await openDbInSteps();
}, 120_000);
afterAll(async () => {
  await db?.close();
});

type Log = { id: string; at: Date; user_id: string | null; action: string; lead_id: string | null; detail: object };

describe(`Stage 2 (20261210113453_admin_v2_roles_log) on the live rows (${ENGINE})`, () => {
  it("the one staff account became the first owner, its name and email kept in people", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(await tx.q("select user_id, full_name, role::text as role from public.staff")).toEqual([
        { user_id: FRONT_DESK, full_name: "Front Desk", role: "owner" },
      ]);
      const people = await tx.q<{ user_id: string; full_name: string; email_at_invite: string; first_added_at: Date }>(
        "select user_id, full_name, email_at_invite, first_added_at from public.people order by user_id",
      );
      expect(people).toEqual([
        {
          user_id: FRONT_DESK,
          full_name: "Front Desk",
          email_at_invite: "front.desk@example.test",
          first_added_at: new Date("2026-12-09T15:00:00Z"),
        },
      ]);
      expect(people.map((p) => p.user_id)).not.toContain(NOT_STAFF);
    });
  });

  it("every log row written before is untouched, and the change of role is the one new row", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      // The rows up to this migration's own (later steps add theirs after it).
      const rows = await tx.q<Log>(
        `select id, at, user_id, action, lead_id, detail from public.audit_log
         where id <= (select min(id) from public.audit_log where action = 'role_changed')
         order by id`,
      );
      expect(
        rows.map((r) => ({ at: r.at, user_id: r.user_id, action: r.action, lead_id: r.lead_id, detail: r.detail })),
      ).toEqual([
        {
          at: new Date("2026-12-09T15:10:00Z"),
          user_id: FRONT_DESK,
          action: "view_list",
          lead_id: null,
          detail: { page: 1, rows: 8, status: null },
        },
        {
          at: new Date("2026-12-09T15:11:00Z"),
          user_id: FRONT_DESK,
          action: "view_lead",
          lead_id: lead(3),
          detail: {},
        },
        {
          at: new Date("2026-12-09T15:12:00Z"),
          user_id: FRONT_DESK,
          action: "status_changed",
          lead_id: lead(3),
          detail: { from: "new", to: "contacted" },
        },
        {
          at: new Date("2026-12-09T15:12:00Z"),
          user_id: FRONT_DESK,
          action: "note_changed",
          lead_id: lead(3),
          detail: {},
        },
        {
          at: new Date("2026-12-09T16:00:00Z"),
          user_id: FRONT_DESK,
          action: "status_changed",
          lead_id: lead(5),
          detail: { from: "new", to: "closed" },
        },
        {
          at: new Date("2026-12-09T16:01:00Z"),
          user_id: FRONT_DESK,
          action: "note_changed",
          lead_id: lead(5),
          detail: {},
        },
        {
          at: new Date("2026-12-09T16:30:00Z"),
          user_id: null,
          action: "status_changed",
          lead_id: lead(6),
          detail: { from: "new", to: "closed" },
        },
        { at: new Date("2026-12-10T09:00:00Z"), user_id: null, action: "deleted", lead_id: lead(99), detail: {} },
        {
          at: new Date("2026-12-10T10:00:00Z"),
          user_id: FRONT_DESK,
          action: "export",
          lead_id: null,
          detail: { rows: 7, status: null },
        },
        {
          at: new Date("2026-12-10T10:05:00Z"),
          user_id: FRONT_DESK,
          action: "view_audit",
          lead_id: null,
          detail: { page: 1 },
        },
        // Made by the migration itself (outside the admin: no person).
        expect.objectContaining({
          user_id: null,
          action: "role_changed",
          lead_id: null,
          detail: { person: FRONT_DESK, from: "staff", to: "owner" },
        }),
      ]);
    });
  });

  it("the rows written before joined the chain in the order they were written; the chain is intact", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const order = await tx.q<{ id: string; chain_seq: string }>(
        "select id, chain_seq from public.audit_log order by id",
      );
      expect(order.map((r) => Number(r.chain_seq))).toEqual(order.map((_, i) => i + 1));
      const [{ c }] = await tx.q<{ c: { intact: boolean; rows: number; first_broken: number | null } }>(
        "select private.audit_chain_status() as c",
      );
      expect(c).toMatchObject({ intact: true, rows: order.length, first_broken: null });
    });
  });

  it.runIf(BEFORE_CONTRACT)("the leads are untouched: every status, every note", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const ids = [1, 2, 3, 4, 5, 6, 7].map(lead);
      expect(
        await tx.q("select id, status::text as status, staff_note from public.leads where id = any($1) order by id", [
          ids,
        ]),
      ).toEqual([
        { id: lead(1), status: "new", staff_note: null },
        { id: lead(2), status: "new", staff_note: null },
        { id: lead(3), status: "contacted", staff_note: "Left a message on Tuesday." },
        { id: lead(4), status: "booked", staff_note: null },
        { id: lead(5), status: "closed", staff_note: "Signed the engagement letter." },
        { id: lead(6), status: "closed", staff_note: null },
        { id: lead(7), status: "spam", staff_note: null },
      ]);
    });
  });
});

type Note = { lead_id: string; at: Date; author_id: string | null; kind: string; body: string | null };

describe(`Stage 3 (20261210193035_admin_v2_leads) on the live rows (${ENGINE})`, () => {
  /**
   * The log rows of the Stage 3 rows file (the owner's work in the Stage 2 admin, then the
   * SQL editor) and of the migration itself, which ends with the carried-over notes. Later
   * steps add their rows after these.
   */
  const logAfterStage2 = (tx: Parameters<Parameters<typeof inTx>[1]>[0]) =>
    tx.q<Log>(
      `select id, at, user_id, action, lead_id, detail from public.audit_log
       where id > (select min(id) from public.audit_log where action = 'role_changed')
         and id <= (select max(id) from public.audit_log
                     where action = 'note_added' and detail ->> 'kind' = 'carried_over')
       order by id`,
    );
  /** The leads the Stage 3 step knew (later steps add their own). */
  const STAGE3_LEADS = Array.from({ length: 11 }, (_, i) => lead(i + 1));

  it("each single note is the first entry of its timeline, with the author and time of its last save", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const log = await logAfterStage2(tx);
      const saved = (n: number) => log.filter((r) => r.action === "note_changed" && r.lead_id === lead(n)).at(-1)!;
      const notes = await tx.q<Note>(
        "select lead_id, at, author_id, kind::text as kind, body from public.lead_notes where lead_id = any($1) order by lead_id, id",
        [STAGE3_LEADS],
      );
      const migratedAt = log.find((r) => r.action === "note_added")!.at;
      expect(notes).toEqual([
        // Saved by the owner in Phase 5 (the Stage 2 rows file).
        {
          lead_id: lead(3),
          at: new Date("2026-12-09T15:12:00Z"),
          author_id: FRONT_DESK,
          kind: "carried_over",
          body: "Left a message on Tuesday.",
        },
        {
          lead_id: lead(5),
          at: new Date("2026-12-09T16:01:00Z"),
          author_id: FRONT_DESK,
          kind: "carried_over",
          body: "Signed the engagement letter.",
        },
        // No log row speaks of this note: author unknown, carried over now.
        {
          lead_id: lead(8),
          at: expect.any(Date),
          author_id: null,
          kind: "carried_over",
          body: "Asked for a call after 5 pm.",
        },
        { lead_id: lead(9), at: saved(9).at, author_id: FRONT_DESK, kind: "carried_over", body: "Prefers email." },
        {
          lead_id: lead(10),
          at: saved(10).at,
          author_id: FRONT_DESK,
          kind: "carried_over",
          body: "Went with another firm.",
        },
        // Last saved in the SQL editor: the time is known, the author is not.
        {
          lead_id: lead(11),
          at: saved(11).at,
          author_id: null,
          kind: "carried_over",
          body: "Sends the papers on Monday.",
        },
      ]);
      expect(notes.find((n) => n.lead_id === lead(8))!.at.getTime()).toBeGreaterThanOrEqual(saved(11).at.getTime());
      expect(migratedAt.getTime()).toBeGreaterThanOrEqual(saved(11).at.getTime());
    });
  });

  it.runIf(BEFORE_CONTRACT)(
    "nothing is lost: every lead, its contact details and its single note stay as they were",
    async () => {
      await inTx(db, async (tx) => {
        await tx.as({ role: "postgres" });
        expect(
          await tx.q(
            `select id, status::text as status, first_name, email, phone, staff_note from public.leads
           where id = any($1) order by id`,
            [[8, 9, 10, 11].map(lead)],
          ),
        ).toEqual([
          {
            id: lead(8),
            status: "new",
            first_name: "Harper",
            email: null,
            phone: "+1 (214) 555-0101",
            staff_note: "Asked for a call after 5 pm.",
          },
          {
            id: lead(9),
            status: "contacted",
            first_name: "Indigo",
            email: "AVERY@example.test ",
            phone: null,
            staff_note: "Prefers email.",
          },
          {
            id: lead(10),
            status: "closed",
            first_name: "Jules",
            email: null,
            phone: "214-555-0110",
            staff_note: "Went with another firm.",
          },
          {
            id: lead(11),
            status: "contacted",
            first_name: "Kai",
            email: "kai@example.test",
            phone: null,
            staff_note: "Sends the papers on Monday.",
          },
        ]);
        expect(await tx.q("select count(*)::int as n from public.leads where id = any($1)", [STAGE3_LEADS])).toEqual([
          { n: 11 },
        ]);
      });
    },
  );

  it("leads closed before v2 get the outcome 'not recorded' and their closing time from the log; no other lead changes", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const log = await logAfterStage2(tx);
      const closed10 = log.find((r) => r.action === "status_changed" && r.lead_id === lead(10))!;
      expect(
        await tx.q(
          `select id, outcome::text as outcome, closed_at, assigned_to, follow_up_on from public.leads
           where (outcome is not null or closed_at is not null or assigned_to is not null or follow_up_on is not null)
             and id = any($1)
           order by id`,
          [STAGE3_LEADS],
        ),
      ).toEqual([
        {
          id: lead(5),
          outcome: "not_recorded",
          closed_at: new Date("2026-12-09T16:00:00Z"),
          assigned_to: null,
          follow_up_on: null,
        },
        {
          id: lead(6),
          outcome: "not_recorded",
          closed_at: new Date("2026-12-09T16:30:00Z"),
          assigned_to: null,
          follow_up_on: null,
        },
        { id: lead(10), outcome: "not_recorded", closed_at: closed10.at, assigned_to: null, follow_up_on: null },
      ]);
      // From now on a closed lead always has an outcome (checked on every row: validated).
      expect(await tx.q("select convalidated from pg_constraint where conname = 'leads_closed_outcome'")).toEqual([
        { convalidated: true },
      ]);
      // Emptying it anywhere gives "not recorded" again (the trigger, before the constraint).
      await tx.q("update public.leads set outcome = null where id = $1", [lead(6)]);
      expect(await tx.q("select outcome::text as outcome from public.leads where id = $1", [lead(6)])).toEqual([
        { outcome: "not_recorded" },
      ]);
    });
  });

  it("every log row written before is untouched; the migration adds one note_added row per note, with no person", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const log = await logAfterStage2(tx);
      expect(log.map((r) => [r.user_id, r.action, r.lead_id, r.detail])).toEqual([
        [FRONT_DESK, "note_changed", lead(9), {}],
        [FRONT_DESK, "status_changed", lead(10), { from: "new", to: "closed" }],
        [FRONT_DESK, "note_changed", lead(10), {}],
        [FRONT_DESK, "note_changed", lead(11), {}],
        [null, "note_changed", lead(11), {}],
        // The migration, in the order of the notes' times (outside the admin: no person).
        ...[3, 5, 9, 10, 11, 8].map((n) => [
          null,
          "note_added",
          lead(n),
          { kind: "carried_over", note: expect.any(Number) },
        ]),
      ]);
    });
  });

  it("both chains are intact: the log, and the notes from their first entry", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const [{ log, notes }] = await tx.q<{
        log: { intact: boolean };
        notes: { intact: boolean; rows: number; gone: number };
      }>("select private.audit_chain_status() as log, private.notes_chain_status() as notes");
      expect(log).toMatchObject({ intact: true, first_broken: null });
      expect(notes).toMatchObject({ intact: true, first_broken: null });
      // The carried-over notes are the chain's first six places (later steps add theirs after).
      expect(
        await tx.q(
          "select chain_seq::int as seq from public.lead_notes where kind = 'carried_over' order by chain_seq",
        ),
      ).toEqual([1, 2, 3, 4, 5, 6].map((seq) => ({ seq })));
    });
  });

  it("the new screens find the earlier requests: the same phone with a country code, the same email in other letters", async () => {
    await inTx(db, async (tx) => {
      const session = crypto.randomUUID();
      await tx.as({ role: "postgres" });
      await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
      await tx.as({ role: "authenticated", sub: FRONT_DESK, session, aal: "aal2" });
      const [{ one }] = await tx.q<{ one: { others: { id: string }[]; notes: { kind: string }[] } }>(
        "select public.admin_lead($1) as one",
        [lead(1)],
      );
      expect(one.others.map((o) => o.id)).toEqual([lead(9), lead(8)]);
      const [{ page }] = await tx.q<{ page: { rows: { id: string; before: boolean }[]; total: number } }>(
        "select public.admin_leads(p_size => 30) as page",
      );
      expect(page.rows.map((r) => r.id)).toEqual(expect.arrayContaining(STAGE3_LEADS));
      const before = page.rows.filter((r) => r.before && STAGE3_LEADS.includes(r.id)).map((r) => r.id);
      expect(before.sort()).toEqual([lead(8), lead(9)]);
    });
  });
});

describe.runIf(BEFORE_CONTRACT)(
  `the app that is live while a migration is pushed keeps working (expand only, ${ENGINE})`,
  () => {
    it("the Phase 5 functions the live app calls answer the signed-in staff member as before", async () => {
      await inTx(db, async (tx) => {
        const session = crypto.randomUUID();
        await tx.as({ role: "postgres" });
        await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
        await tx.as({ role: "authenticated", sub: FRONT_DESK, session, aal: "aal2" });
        const [{ n }] = await tx.q<{ n: number }>("select count(*)::int as n from public.admin_list_leads(null, 1)");
        expect(n).toBeGreaterThanOrEqual(7);
        const [{ one }] = await tx.q<{ one: { lead: { id: string } } }>("select public.admin_get_lead($1) as one", [
          lead(1),
        ]);
        expect(one.lead.id).toBe(lead(1));
        await tx.q("select public.admin_update_lead($1, 'contacted', 'Called back.')", [lead(1)]);
        expect((await tx.q("select * from public.admin_export_leads(null)")).length).toBe(n);
        expect((await tx.q("select * from public.admin_audit(1)")).length).toBeGreaterThan(0);
      });
    });
  },
);

describe.runIf(BEFORE_CONTRACT)(
  `the Stage 2 app keeps working on the Stage 3 database until the Stage 3 pull request is merged (${ENGINE})`,
  () => {
    it("its lead page shows the newest note; its save adds a changed note to the timeline and closes with 'not recorded'", async () => {
      await inTx(db, async (tx) => {
        const session = crypto.randomUUID();
        await tx.as({ role: "postgres" });
        await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
        const me = { role: "authenticated" as const, sub: FRONT_DESK, session, aal: "aal2" as const };
        await tx.as(me);
        const get = async (n: number) =>
          (
            await tx.q<{ one: { lead: { status: string; staff_note: string | null } } }>(
              "select public.admin_get_lead($1) as one",
              [lead(n)],
            )
          )[0].one.lead;
        expect((await get(3)).staff_note).toBe("Left a message on Tuesday.");
        expect((await get(1)).staff_note).toBeNull();
        // The old form sends the status and the whole note text every time.
        await tx.q("select public.admin_update_lead($1, 'closed', 'Called back.')", [lead(1)]);
        await tx.q("select public.admin_update_lead($1, 'closed', 'Called back.')", [lead(1)]); // saved again: nothing new
        await tx.q("select public.admin_update_lead($1, 'contacted', 'Left a message on Tuesday.')", [lead(3)]); // unchanged
        expect(await get(1)).toMatchObject({ status: "closed", staff_note: "Called back." });
        await tx.as({ role: "postgres" });
        expect(
          await tx.q("select outcome::text as outcome, staff_note from public.leads where id = $1", [lead(1)]),
        ).toEqual([{ outcome: "not_recorded", staff_note: null }]);
        expect(
          await tx.q<Note>(
            "select author_id, kind::text as kind, body from public.lead_notes where lead_id = any($1) order by id",
            [[lead(1), lead(3)]],
          ),
        ).toEqual([
          { author_id: FRONT_DESK, kind: "carried_over", body: "Left a message on Tuesday." },
          { author_id: FRONT_DESK, kind: "note", body: "Called back." },
        ]);
        // Its other pages answer as before.
        await tx.as(me);
        expect((await tx.q("select public.admin_whoami() as w"))[0]).toEqual({
          w: { allowed: true, role: "owner", name: "Front Desk" },
        });
        expect(await tx.q("select (public.admin_audit_log(1) ->> 'total')::int > 0 as ok")).toEqual([{ ok: true }]);
        expect(await tx.q("select (public.admin_my_activity(1) ->> 'total')::int > 0 as ok")).toEqual([{ ok: true }]);
      });
    });
  },
);

describe(`Stage 4 (20261211100512_admin_v2_delete_export) on the live rows (${ENGINE})`, () => {
  /** A signed-in session of the owner (Front Desk); `codeAt` as Auth writes it into the token. */
  async function owner(tx: Parameters<Parameters<typeof inTx>[1]>[0], codeAt?: number) {
    const session = crypto.randomUUID();
    await tx.as({ role: "postgres" });
    await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
    const me = { role: "authenticated" as const, sub: FRONT_DESK, session, aal: "aal2" as const, codeAt };
    await tx.as(me);
    return me;
  }

  it("nothing is lost: the Stage 3 work stays, and the delete made before keeps its row as written", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select status::text as status, outcome::text as outcome, assigned_to, follow_up_on::text as follow_up_on
           from public.leads where id = $1`,
          [lead(12)],
        ),
      ).toEqual([{ status: "closed", outcome: "client", assigned_to: FRONT_DESK, follow_up_on: "2026-12-14" }]);
      expect(
        await tx.q<Note>(
          "select author_id, kind::text as kind, body from public.lead_notes where lead_id = $1 order by id",
          [lead(12)],
        ),
      ).toEqual([
        { author_id: FRONT_DESK, kind: "no_answer", body: null },
        { author_id: FRONT_DESK, kind: "note", body: "Wants a quote for 12 employees." },
      ]);
      // The delete made in the SQL editor before Stage 4: no person, no detail, as written.
      expect(
        await tx.q("select user_id, detail from public.audit_log where action = 'deleted' and lead_id = $1", [
          lead(13),
        ]),
      ).toEqual([{ user_id: null, detail: {} }]);
      expect(await tx.q("select count(*)::int as n from public.leads")).toEqual([{ n: 12 }]);
    });
  });

  it("both chains are intact, with the place the deleted lead's note left", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const [{ log, notes }] = await tx.q<{ log: object; notes: object }>(
        "select private.audit_chain_status() as log, private.notes_chain_status() as notes",
      );
      expect(log).toMatchObject({ intact: true, first_broken: null });
      expect(notes).toMatchObject({ intact: true, first_broken: null, rows: 8, gone: 1, seq: 9 });
    });
  });

  it("the Stage 3 app keeps working on the Stage 4 database: the same table, lead page and changes", async () => {
    await inTx(db, async (tx) => {
      await owner(tx);
      const [{ page }] = await tx.q<{ page: { rows: { id: string }[]; total: number } }>(
        "select public.admin_leads(p_search => '555-0101', p_size => 30) as page",
      );
      expect(page.rows.map((r) => r.id).sort()).toEqual([lead(1), lead(8)].sort());
      const [{ mine }] = await tx.q<{ mine: { rows: { id: string }[] } }>(
        "select public.admin_leads(p_view => 'mine') as mine",
      );
      expect(mine.rows.map((r) => r.id)).toEqual([lead(12)]);
      const [{ one }] = await tx.q<{ one: { notes: unknown[] } }>("select public.admin_lead($1) as one", [lead(12)]);
      expect(one.notes).toHaveLength(2);
      await tx.q("select public.admin_set_follow_up($1, null)", [lead(12)]);
      // Its Export button (the Phase 5 function, dropped by the contract) still serves the owner.
      if (BEFORE_CONTRACT) expect((await tx.q("select * from public.admin_export_leads(null)")).length).toBe(12);
    });
  });

  it("a delete from now on carries its reason and the number of notes; the notes' chain stays intact", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, Math.floor(Date.now() / 1000) - 30);
      expect(
        await tx.q("select public.admin_delete_leads($1, 'Duplicate request, sent twice.') as n", [[lead(12)]]),
      ).toEqual([{ n: 1 }]);
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select user_id, detail from public.audit_log where action = 'deleted' and lead_id = $1", [
          lead(12),
        ]),
      ).toEqual([
        {
          user_id: FRONT_DESK,
          detail: {
            form: "home",
            received_at: expect.stringMatching(/^2026-12-11T14:00:00/),
            reason: "Duplicate request, sent twice.",
            notes: 2,
          },
        },
      ]);
      const [{ notes }] = await tx.q<{ notes: object }>("select private.notes_chain_status() as notes");
      expect(notes).toMatchObject({ intact: true, rows: 6, gone: 3, seq: 9 });
    });
  });
});

describe(`Stage 5 (20261211120000_admin_v2_team_settings) on the live rows (${ENGINE})`, () => {
  /** A signed-in session of the owner (Front Desk), at `aal`, with a code from now when asked. */
  async function owner(tx: Parameters<Parameters<typeof inTx>[1]>[0], aal: "aal1" | "aal2", codeAt?: number) {
    const session = crypto.randomUUID();
    await tx.as({ role: "postgres" });
    await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
    await tx.as({ role: "authenticated", sub: FRONT_DESK, session, aal, codeAt });
  }

  it("the firm's rule starts as Required, and the migration itself wrote no log row", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(await tx.q("select mfa_policy, updated_by from public.firm_settings")).toEqual([
        { mfa_policy: "required", updated_by: null },
      ]);
      // The newest row is still the owner's last view before the push.
      expect(
        await tx.q("select user_id, action, detail from public.audit_log order by chain_seq desc limit 1"),
      ).toEqual([{ user_id: FRONT_DESK, action: "view_list", detail: { page: 1, rows: 12, status: null } }]);
      const [{ log }] = await tx.q<{ log: object }>("select private.audit_chain_status() as log");
      expect(log).toMatchObject({ intact: true, first_broken: null });
    });
  });

  it("the owner signs in as before: aal2 passes, the password alone does not; the live app's whoami is unchanged", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, "aal2");
      // The live app's whoami (dropped by the contract) until Stage 8.
      if (BEFORE_CONTRACT) {
        expect(await tx.q("select public.is_staff_mfa() as ok, public.admin_whoami() as me")).toEqual([
          { ok: true, me: { allowed: true, role: "owner", name: "Front Desk" } },
        ]);
      }
      expect(await tx.q("select public.admin_me() as me")).toEqual([
        { me: { allowed: true, role: "owner", name: "Front Desk", has_factor: true, policy: "required" } },
      ]);
      await owner(tx, "aal1");
      expect(await tx.q("select public.is_staff_mfa() as ok, public.admin_me() as me")).toEqual([
        { ok: false, me: { allowed: false, has_factor: true } },
      ]);
    });
  });

  it("the Stage 4 app keeps working on the Stage 5 database: its table, lead page, log and export", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, "aal2", Math.floor(Date.now() / 1000) - 30);
      const [{ page }] = await tx.q<{ page: { total: number } }>("select public.admin_leads(p_size => 30) as page");
      expect(page.total).toBe(12);
      const [{ one }] = await tx.q<{ one: { lead: { id: string } } }>("select public.admin_lead($1) as one", [lead(1)]);
      expect(one.lead.id).toBe(lead(1));
      expect(await tx.code("select public.admin_audit_log(1)")).toBe("ok");
      expect(await tx.code("select public.admin_my_activity(1)")).toBe("ok");
      expect(await tx.code("select public.admin_export(p_reason => 'Quarterly check of the list.')")).toBe("ok");
    });
  });

  it("the new Team page shows the one owner: authenticator, invitation accepted, last sign-in", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, "aal2");
      const [{ list }] = await tx.q<{ list: { rows: Record<string, unknown>[]; policy: string } }>(
        "select public.team_list() as list",
      );
      expect(list.policy).toBe("required");
      expect(list.rows).toEqual([
        {
          user_id: FRONT_DESK,
          name: "Front Desk",
          email: "front.desk@example.test",
          role: "owner",
          added_at: expect.any(String),
          last_sign_in_at: expect.stringMatching(/^2026-12-11T13:00:00/),
          has_factor: true,
          removed: false,
          accepted: true,
          banned: false,
        },
      ]);
    });
  });
});

describe(`Stage 6 (20261211164739_admin_v2_visits) on the live rows (${ENGINE})`, () => {
  async function owner(tx: Parameters<Parameters<typeof inTx>[1]>[0], aal: "aal1" | "aal2", codeAt?: number) {
    const session = crypto.randomUUID();
    await tx.as({ role: "postgres" });
    await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
    await tx.as({ role: "authenticated", sub: FRONT_DESK, session, aal, codeAt });
  }

  // No rows file of its own: it meets the Stage 5 rows, whose newest log row is the owner's view of the list.
  it("the migration wrote no log row and changed no earlier one; the chain is intact", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select user_id, action, detail from public.audit_log order by chain_seq desc limit 1"),
      ).toEqual([{ user_id: FRONT_DESK, action: "view_list", detail: { page: 1, rows: 12, status: null } }]);
      const [{ log }] = await tx.q<{ log: object }>("select private.audit_chain_status() as log");
      expect(log).toMatchObject({ intact: true, first_broken: null });
    });
  });

  it("the Stage 5 app keeps working on the Stage 6 database: sign-in rule, whoami, leads, log, team", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, "aal2", Math.floor(Date.now() / 1000) - 30);
      // The live app's whoami (dropped by the contract) until Stage 8.
      if (BEFORE_CONTRACT) {
        expect(await tx.q("select public.is_staff_mfa() as ok, public.admin_whoami() as me")).toEqual([
          { ok: true, me: { allowed: true, role: "owner", name: "Front Desk" } },
        ]);
      }
      expect(await tx.q("select public.admin_me() as me")).toEqual([
        { me: { allowed: true, role: "owner", name: "Front Desk", has_factor: true, policy: "required" } },
      ]);
      const [{ page }] = await tx.q<{ page: { total: number } }>("select public.admin_leads(p_size => 30) as page");
      expect(page.total).toBe(12);
      expect(await tx.code("select public.admin_audit_log(1)")).toBe("ok");
      expect(await tx.code("select public.team_list()")).toBe("ok");
      await owner(tx, "aal1");
      expect(await tx.q("select public.is_staff_mfa() as ok")).toEqual([{ ok: false }]);
    });
  });

  it("the counter starts empty, with no token: every call is refused until the owner stores the token's hash", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      for (const t of [
        "public.visits_daily",
        "public.visit_days",
        // Admin v3 A's table: after the contract in the steps, so not in the before-contract run.
        ...(BEFORE_CONTRACT ? [] : ["public.visits_country_daily"]),
        "private.visit_token",
        "private.visit_salt",
        "private.visitors_today",
      ]) {
        expect(await tx.q(`select count(*)::int as n from ${t}`)).toEqual([{ n: 0 }]);
      }
      const token = "t".repeat(43);
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.record_visit($1, '/', 'google', true, null)", [token])).toBe("42501");
      await tx.as({ role: "postgres" });
      await tx.q("insert into private.visit_token (token_hash) values (sha256(convert_to($1, 'UTF8')))", [token]);
      await tx.as({ role: "anon" });
      expect(await tx.code("select public.record_visit($1, '/', 'google', true, null)", [token])).toBe("ok");
      await owner(tx, "aal2");
      const [{ a }] = await tx.q<{ a: { days: { views: number }[]; leads: number } }>(
        "select public.admin_visits((now() at time zone 'America/Chicago')::date, (now() at time zone 'America/Chicago')::date) as a",
      );
      expect(a.days).toEqual([expect.objectContaining({ views: 1, entries: 1, people: 0 })]);
    });
  });
});

describe(`Stage 7 (20261211205529_admin_v2_dashboard) on the live rows (${ENGINE})`, () => {
  async function owner(tx: Parameters<Parameters<typeof inTx>[1]>[0], aal: "aal1" | "aal2") {
    const session = crypto.randomUUID();
    await tx.as({ role: "postgres" });
    await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
    await tx.as({ role: "authenticated", sub: FRONT_DESK, session, aal });
  }
  const TODAY = "(now() at time zone 'America/Chicago')::date";
  const ARGS = `date_trunc('week', ${TODAY})::date, date_trunc('week', ${TODAY})::date + 6, now() - interval '1 day', ${TODAY} - 29`;

  // Read functions only: it meets the same rows as Stage 6.
  it("the migration wrote no log row and changed no earlier one; the chain is intact", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select user_id, action, detail from public.audit_log order by chain_seq desc limit 1"),
      ).toEqual([{ user_id: FRONT_DESK, action: "view_list", detail: { page: 1, rows: 12, status: null } }]);
      const [{ log }] = await tx.q<{ log: object }>("select private.audit_chain_status() as log");
      expect(log).toMatchObject({ intact: true, first_broken: null });
    });
  });

  it("the Stage 6 app keeps working on the Stage 7 database: its leads, visitors, log and team", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, "aal2");
      const [{ page }] = await tx.q<{ page: { total: number } }>("select public.admin_leads(p_size => 30) as page");
      expect(page.total).toBe(12);
      expect(await tx.code(`select public.admin_visits(${TODAY} - 6, ${TODAY})`)).toBe("ok");
      expect(await tx.code("select public.admin_audit_log(1)")).toBe("ok");
      expect(await tx.code("select public.team_list()")).toBe("ok");
    });
  });

  it("the Dashboard counts the same leads as the Leads list's Overdue and Unassigned views", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, "aal2");
      const [{ a }] = await tx.q<{
        a: { any_leads: boolean; attention: Record<"overdue" | "unassigned", { count: number }>; people: unknown[] };
      }>(`select public.admin_dashboard(${ARGS}) as a`);
      expect(a.any_leads).toBe(true);
      for (const view of ["overdue", "unassigned"] as const) {
        const [{ page }] = await tx.q<{ page: { total: number } }>(
          "select public.admin_leads(p_view => $1, p_size => 30) as page",
          [view],
        );
        expect(a.attention[view].count, view).toBe(page.total);
      }
      expect(a.people).toEqual(expect.arrayContaining([expect.objectContaining({ id: FRONT_DESK })]));
      await owner(tx, "aal1");
      expect(await tx.code(`select public.admin_dashboard(${ARGS})`)).toBe("42501");
    });
  });
});

// After the contract in the steps (apply.mjs stops before the contract in the before-contract run).
describe.runIf(!BEFORE_CONTRACT)(`Admin v3 A (20261217064903_visits_by_country) on the live rows (${ENGINE})`, () => {
  // The live database before this push: the counter is off, so its tables are empty and no
  // token is stored; twelve leads, the team and the log as the earlier rows files left them.
  async function owner(tx: Parameters<Parameters<typeof inTx>[1]>[0], aal: "aal1" | "aal2") {
    const session = crypto.randomUUID();
    await tx.as({ role: "postgres" });
    await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
    await tx.as({ role: "authenticated", sub: FRONT_DESK, session, aal });
  }
  const TODAY = "(now() at time zone 'America/Chicago')::date";

  it("the migration wrote no log row and changed no earlier one; the chain is intact; no lead changed", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select user_id, action, detail from public.audit_log order by chain_seq desc limit 1"),
      ).toEqual([{ user_id: FRONT_DESK, action: "view_list", detail: { page: 1, rows: 12, status: null } }]);
      const [{ log }] = await tx.q<{ log: object }>("select private.audit_chain_status() as log");
      expect(log).toMatchObject({ intact: true, first_broken: null });
      expect(await tx.q("select count(*)::int as n from public.leads")).toEqual([{ n: 12 }]);
      expect(await tx.q("select count(*)::int as n from public.visits_country_daily")).toEqual([{ n: 0 }]);
    });
  });

  it("the app live during the push keeps working: the Visitors page gets every key it reads, plus an empty countries list", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, "aal2");
      const [{ a }] = await tx.q<{ a: Record<string, unknown> }>(
        `select public.admin_visits(${TODAY} - 6, ${TODAY}) as a`,
      );
      expect(Object.keys(a).sort()).toEqual(["countries", "days", "leads", "pages", "sources"]);
      expect(a.countries).toEqual([]);
      expect(a.days).toHaveLength(7);
      expect(a.leads).toEqual(expect.any(Number));
      expect(await tx.code(`select public.admin_dashboard(date_trunc('week', ${TODAY})::date, date_trunc('week', ${TODAY})::date + 6, now() - interval '1 day', ${TODAY} - 29)`)).toBe("ok");
    });
  });

  it("with no token stored, both writers refuse the live site's call shape and the new one", async () => {
    await inTx(db, async (tx) => {
      const token = "t".repeat(43);
      await tx.as({ role: "anon" });
      expect(
        await tx.code(
          "select public.record_visit(p_token => $1, p_path => '/', p_source => 'google', p_entry => true, p_visitor => null)",
          [token],
        ),
      ).toBe("42501");
      expect(await tx.code("select public.record_visit($1, '/', 'google', true, null, 'US')", [token])).toBe("42501");
      expect(await tx.code("select public.record_lead_country($1, 'US')", [token])).toBe("42501");
      await tx.as({ role: "postgres" });
      expect(await tx.q("select count(*)::int as n from public.visits_country_daily")).toEqual([{ n: 0 }]);
    });
  });
});

describe.runIf(!BEFORE_CONTRACT)(`Admin v3 B (20261217074955_dashboard_v3) on the live rows (${ENGINE})`, () => {
  // Read function only: it meets the same rows as A.
  async function owner(tx: Parameters<Parameters<typeof inTx>[1]>[0], aal: "aal1" | "aal2") {
    const session = crypto.randomUUID();
    await tx.as({ role: "postgres" });
    await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
    await tx.as({ role: "authenticated", sub: FRONT_DESK, session, aal });
  }
  const TODAY = "(now() at time zone 'America/Chicago')::date";
  const ARGS = `date_trunc('week', ${TODAY})::date, date_trunc('week', ${TODAY})::date + 6, now() - interval '1 day', ${TODAY} - 29`;

  it("the migration wrote no log row and changed no earlier one; the chain is intact", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select user_id, action, detail from public.audit_log order by chain_seq desc limit 1"),
      ).toEqual([{ user_id: FRONT_DESK, action: "view_list", detail: { page: 1, rows: 12, status: null } }]);
      const [{ log }] = await tx.q<{ log: object }>("select private.audit_chain_status() as log");
      expect(log).toMatchObject({ intact: true, first_broken: null });
    });
  });

  it("the Dashboard live during the push gets every key it reads; the new keys answer on the live rows; aal1 is refused", async () => {
    await inTx(db, async (tx) => {
      await owner(tx, "aal2");
      const [{ a }] = await tx.q<{ a: Record<string, unknown> }>(`select public.admin_dashboard(${ARGS}) as a`);
      for (const k of ["today", "any_leads", "cards", "attention", "days", "by_form", "by_status", "by_service",
        "by_heard", "first_contact", "people", "mine", "recent", "recent_total"]) {
        expect(a, k).toHaveProperty(k);
      }
      expect(a.any_leads).toBe(true);
      expect(a.countries).toEqual([]);
      expect(a.follow_ups).toHaveLength(7);
      expect((a.range_cards as { this: { total: number } }).this.total).toEqual(expect.any(Number));
      await owner(tx, "aal1");
      expect(await tx.code(`select public.admin_dashboard(${ARGS})`)).toBe("42501");
    });
  });
});
