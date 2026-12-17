import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BEFORE_CONTRACT,
  contractSql,
  inTx,
  openDb,
  openDbInSteps,
  type Identity,
  type Tx,
} from "./harness";

vi.mock("server-only", () => ({}));

/*
 * Admin v2, Stage 8: the contract (supabase/migrations/20261213050332_admin_v2_contract.sql,
 * docs/admin-v2-plan.md B, K).
 *
 * - On the database before the contract (DB_STAGE=before-contract), with rows like the
 *   live database (the two-step helper, openDbInSteps): the migration itself is run in a
 *   transaction that is rolled back. With every single note in its timeline it drops the
 *   six functions and the column and changes no row, and both chains answer "intact"
 *   before and after. With one single note missing from its timeline (or with other
 *   text) it stops with its message and changes nothing.
 * - On the database after it: the six functions and the column are gone, nothing else
 *   is, and the export keeps its "staff_note" column from the carried-over note.
 */

const ENGINE =
  process.env.DB_STEPS_URL || process.env.DB_TEST_URL
    ? "Supabase image"
    : "PGlite";

/** The functions the contract drops: none is named anywhere in src (the pull request lists the search). */
const DROPPED = [
  "public.admin_list_leads(public.lead_status, integer)",
  "public.admin_get_lead(uuid)",
  "public.admin_update_lead(uuid, public.lead_status, text)",
  "public.admin_whoami()",
  "public.admin_audit(integer)",
  "public.admin_export_leads(public.lead_status)",
];
/** Every function of the public schema the app and the jobs use, after the contract. */
const KEPT = [
  "admin_add_note",
  "admin_assign",
  "admin_assign_notify",
  "admin_audit_export",
  "admin_audit_log",
  "admin_bulk",
  "admin_bulk_notify",
  "admin_chain_entry",
  "admin_dashboard",
  "admin_delete_leads",
  "admin_export",
  "admin_lead",
  "admin_leads",
  "admin_log_contact",
  "admin_me",
  "admin_my_activity",
  "admin_set_follow_up",
  "admin_set_status",
  "admin_visits",
  "daily_job_email_sent",
  "daily_job_lead_numbers",
  "daily_job_retention",
  "is_owner_mfa",
  "is_staff_mfa",
  // Admin v3 A: a stored lead's country (the visit counter's token).
  "record_lead_country",
  "record_visit",
  "run_daily_job",
  "settings_add_template",
  "settings_change_template",
  "settings_note_templates",
  "settings_remove_template",
  "settings_retention",
  "settings_set_mfa_policy",
  "settings_set_retention",
  "team_add_member",
  "team_begin_invite",
  "team_list",
  "team_log_sign_in",
  "team_remove",
  "team_resend_invite",
  "team_reset_mfa",
  "team_restore",
  "team_set_role",
  "team_withdraw_invite",
];

type Db = Awaited<ReturnType<typeof openDb>>;

/** Everything the contract must leave as it is, as one comparable value (no single note: it goes). */
async function rows(tx: Tx) {
  await tx.as({ role: "postgres" });
  const [r] = await tx.q<Record<string, string | number>>(
    `select
       (select count(*)::int from public.audit_log) as log_rows,
       (select md5(string_agg(a.id || ':' || a.chain_seq || ':' || encode(a.hash, 'hex'), ',' order by a.id)) from public.audit_log a) as log,
       (select count(*)::int from public.lead_notes) as note_rows,
       (select md5(string_agg(n.id || ':' || n.chain_seq || ':' || encode(n.hash, 'hex') || ':' || coalesce(n.body, ''), ',' order by n.id)) from public.lead_notes n) as notes,
       (select md5(string_agg(g.chain_seq || ':' || encode(g.hash, 'hex'), ',' order by g.chain_seq)) from private.lead_note_gone g) as gone,
       (select md5(string_agg(c.log || ':' || c.seq || ':' || encode(c.head, 'hex'), ',' order by c.log)) from private.log_chain c) as chains,
       (select count(*)::int from public.leads) as lead_rows,
       (select md5(string_agg((to_jsonb(l) - 'staff_note')::text, ',' order by l.id)) from public.leads l) as leads,
       (select md5(string_agg(to_jsonb(p)::text, ',' order by p.user_id)) from public.people p) as people,
       (select md5(string_agg(to_jsonb(s)::text, ',' order by s.user_id)) from public.staff s) as staff,
       (select md5(coalesce(string_agg(to_jsonb(f)::text, ','), '')) from public.firm_settings f) as settings`,
  );
  return r;
}
async function chainsIntact(tx: Tx) {
  await tx.as({ role: "postgres" });
  const [r] = await tx.q<{ log: boolean; notes: boolean }>(
    `select (private.audit_chain_status() ->> 'intact')::boolean as log,
            (private.notes_chain_status() ->> 'intact')::boolean as notes`,
  );
  return r;
}
async function present(tx: Tx) {
  await tx.as({ role: "postgres" });
  const fns = await tx.q<{ fn: string; there: boolean }>(
    "select f as fn, to_regprocedure(f) is not null as there from unnest($1::text[]) as f",
    [DROPPED],
  );
  const [{ column }] = await tx.q<{ column: boolean }>(
    `select exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'leads' and column_name = 'staff_note') as column`,
  );
  const [{ check }] = await tx.q<{ check: boolean }>(
    "select exists (select 1 from pg_constraint where conname = 'leads_staff_note_length') as check",
  );
  return { functions: fns.filter((f) => f.there).length, column, check };
}

/** Runs the contract migration as postgres inside the test's transaction (in a savepoint). */
async function runContract(
  db: Db,
  tx: Tx,
): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
  await tx.as({ role: "postgres" });
  await db.exec("savepoint contract");
  try {
    await db.exec(contractSql());
    await db.exec("release savepoint contract");
    return { ok: true };
  } catch (err) {
    await db.exec("rollback to savepoint contract");
    const e = err as { code?: string; message?: string };
    return { ok: false, code: String(e.code), message: String(e.message) };
  }
}

const STEPS_ENGINE = process.env.DB_STEPS_URL ? "Supabase image" : "PGlite";

describe.runIf(BEFORE_CONTRACT)(
  `the contract on rows like the live database (two steps, ${STEPS_ENGINE})`,
  () => {
    let db: Awaited<ReturnType<typeof openDbInSteps>>;
    beforeAll(async () => {
      db = await openDbInSteps();
    }, 120_000);
    afterAll(async () => {
      await db?.close();
    });

    it("every single note is in its timeline: it drops the six functions and the column, and no row changes; the chains stay intact", async () => {
      await inTx(db, async (tx) => {
        await tx.as({ role: "postgres" });
        const notes = await tx.q<{ id: string; staff_note: string }>(
          "select id, staff_note from public.leads where nullif(btrim(staff_note), '') is not null order by id",
        );
        // The live rows have single notes (Stage 3 carried them over).
        expect(notes.length).toBeGreaterThan(0);
        const before = await rows(tx);
        expect(await chainsIntact(tx)).toEqual({ log: true, notes: true });
        expect(await present(tx)).toEqual({
          functions: 6,
          column: true,
          check: true,
        });

        expect(await runContract(db, tx)).toEqual({ ok: true });

        expect(await present(tx)).toEqual({
          functions: 0,
          column: false,
          check: false,
        });
        expect(await rows(tx)).toEqual(before);
        expect(await chainsIntact(tx)).toEqual({ log: true, notes: true });
        // Each single note's text is still there, as its lead's carried-over note.
        for (const n of notes) {
          expect(
            await tx.q(
              "select body from public.lead_notes where lead_id = $1 and kind = 'carried_over'",
              [n.id],
            ),
            n.id,
          ).toEqual([{ body: n.staff_note }]);
        }
        // The trigger no longer reads the column; the export still gives it, from the note.
        const [{ src }] = await tx.q<{ src: string }>(
          "select prosrc as src from pg_proc where oid = 'private.log_lead_change()'::regprocedure",
        );
        expect(src).not.toContain("staff_note");
      });
    });

    for (const [label, carried] of [
      ["has no carried-over note", null],
      ["has a carried-over note with other text", "A different text."],
    ] as const) {
      it(`a single note that ${label}: it stops with its message and changes nothing`, async () => {
        await inTx(db, async (tx) => {
          await tx.as({ role: "postgres" });
          const [{ id }] = await tx.q<{ id: string }>(
            `insert into public.leads (form, first_name, email, staff_note)
           values ('contact', 'Quinn', 'quinn@example.test', 'Asked about payroll.') returning id`,
          );
          if (carried) {
            await tx.q(
              "insert into public.lead_notes (lead_id, kind, body) values ($1, 'carried_over', $2)",
              [id, carried],
            );
          }
          const before = await rows(tx);
          const [{ src: trigger }] = await tx.q<{ src: string }>(
            "select prosrc as src from pg_proc where oid = 'private.log_lead_change()'::regprocedure",
          );

          const result = await runContract(db, tx);
          expect(result).toMatchObject({ ok: false, code: "P0001" });
          expect((result as { message: string }).message).toBe(
            "Stage 8 stopped: 1 lead(s) have a single note that is not in their timeline. Nothing was changed.",
          );

          expect(await present(tx)).toEqual({
            functions: 6,
            column: true,
            check: true,
          });
          expect(await rows(tx)).toEqual(before);
          expect(
            await tx.q("select staff_note from public.leads where id = $1", [
              id,
            ]),
          ).toEqual([{ staff_note: "Asked about payroll." }]);
          const [{ src }] = await tx.q<{ src: string }>(
            "select prosrc as src from pg_proc where oid = 'private.log_lead_change()'::regprocedure",
          );
          expect(src).toBe(trigger);
          expect(await chainsIntact(tx)).toEqual({ log: true, notes: true });
        });
      });
    }
  },
);

describe.runIf(!BEFORE_CONTRACT)(`after the contract (${ENGINE})`, () => {
  let db: Db;
  beforeAll(async () => {
    db = await openDb();
  }, 60_000);
  afterAll(async () => {
    await db?.close();
  });

  it("the six Phase 5 functions and the single note are gone; calling one is 'no such function' for every role", async () => {
    await inTx(db, async (tx) => {
      expect(await present(tx)).toEqual({
        functions: 0,
        column: false,
        check: false,
      });
      for (const who of [
        { role: "postgres" },
        { role: "anon" },
        { role: "service_role" },
      ] as Identity[]) {
        await tx.as(who);
        expect(await tx.code("select public.admin_whoami()")).toBe("42883");
      }
    });
  });

  it("every other function is still there, and nothing in the database names the single note but the export's column", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const fns = await tx.q<{ name: string }>(
        `select distinct p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
         order by 1`,
      );
      expect(fns.map((f) => f.name)).toEqual(KEPT);
      const naming = await tx.q<{ fn: string }>(
        `select n.nspname || '.' || p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('public', 'private') and p.prosrc like '%staff_note%' order by 1`,
      );
      expect(naming).toEqual([{ fn: "public.admin_export" }]);
    });
  });

  it("the chains answer 'intact'", async () => {
    await inTx(db, async (tx) => {
      expect(await chainsIntact(tx)).toEqual({ log: true, notes: true });
    });
  });

  it("the export's \"staff_note\" column is the lead's carried-over note, so the file is the same as before", async () => {
    await inTx(db, async (tx) => {
      const OWNER = crypto.randomUUID();
      const SESSION = crypto.randomUUID();
      await tx.as({ role: "postgres" });
      await tx.q("delete from public.leads");
      await tx.q(
        "insert into auth.users (id, email) values ($1, 'owner@example.test')",
        [OWNER],
      );
      await tx.q(
        "insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())",
        [SESSION, OWNER],
      );
      await tx.q(
        "insert into public.staff (user_id, full_name, role) values ($1, 'Owner One', 'owner')",
        [OWNER],
      );
      await tx.q(
        `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
         values ($1, $2, 'phone', 'totp', 'verified', now(), now())`,
        [crypto.randomUUID(), OWNER],
      );
      const [{ a }] = await tx.q<{ a: string }>(
        "insert into public.leads (form, first_name, email, created_at) values ('contact', 'Ann', 'ann@example.test', now() - interval '1 minute') returning id as a",
      );
      const [{ b }] = await tx.q<{ b: string }>(
        "insert into public.leads (form, first_name, email) values ('home', 'Bo', 'bo@example.test') returning id as b",
      );
      await tx.q(
        "insert into public.lead_notes (lead_id, kind, body) values ($1, 'carried_over', 'Prefers email.')",
        [a],
      );
      await tx.q(
        "insert into public.lead_notes (lead_id, kind, body, author_id) values ($1, 'note', 'Called.', $2)",
        [b, OWNER],
      );
      await tx.as({
        role: "authenticated",
        sub: OWNER,
        session: SESSION,
        aal: "aal2",
        codeAt: Math.floor(Date.now() / 1000) - 30,
      });
      const [{ file }] = await tx.q<{
        file: { id: string; staff_note: string | null }[];
      }>("select public.admin_export('Quarterly check of the list.') as file");
      expect(file.map((r) => [r.id, r.staff_note])).toEqual([
        [b, null],
        [a, "Prefers email."],
      ]);
    });
  });
});
