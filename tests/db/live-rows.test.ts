import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDbInSteps } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Each migration on rows like the live database has (tests/db/live-rows/), applied in
 * steps the way the owner pushes them (harness.ts openDbInSteps). Nothing is lost,
 * nothing already written changes, and the app that is live while a migration is pushed
 * keeps working until its pull request is merged (expand only).
 *
 * PGlite here and in both CI jobs; in the "database" job also on the Supabase image,
 * built with `supabase db push` in the same steps (tests/db/live-rows/apply.mjs).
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
      const rows = await tx.q<Log>("select id, at, user_id, action, lead_id, detail from public.audit_log order by id");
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

  it("the leads are untouched: every status, every note", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(await tx.q("select id, status::text as status, staff_note from public.leads order by id")).toEqual([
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

describe(`the app that is live while a migration is pushed keeps working (expand only, ${ENGINE})`, () => {
  it("the Phase 5 functions the live app calls answer the signed-in staff member as before", async () => {
    await inTx(db, async (tx) => {
      const session = crypto.randomUUID();
      await tx.as({ role: "postgres" });
      await tx.q("insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())", [session, FRONT_DESK]);
      await tx.as({ role: "authenticated", sub: FRONT_DESK, session, aal: "aal2" });
      const list = await tx.q<{ id: string }>("select * from public.admin_list_leads(null, 1)");
      expect(list).toHaveLength(7);
      const [{ one }] = await tx.q<{ one: { lead: { id: string } } }>("select public.admin_get_lead($1) as one", [
        lead(1),
      ]);
      expect(one.lead.id).toBe(lead(1));
      await tx.q("select public.admin_update_lead($1, 'contacted', 'Called back.')", [lead(1)]);
      expect(await tx.q("select * from public.admin_export_leads(null)")).toHaveLength(7);
      expect((await tx.q("select * from public.admin_audit(1)")).length).toBeGreaterThan(0);
    });
  });
});
