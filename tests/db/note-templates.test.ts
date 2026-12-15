import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inTx, openDb, type Identity, type Tx } from "./harness";

vi.mock("server-only", () => ({}));

/*
 * After v2, item 2: note templates
 * (supabase/migrations/20261213233606_after_v2_note_templates.sql, docs/admin-v2-plan.md P2).
 * Runs on PGlite locally and in "check", and on the Supabase image in the "database" job.
 */

const ENGINE = process.env.DB_TEST_URL ? "Supabase image" : "PGlite";

const id = () => crypto.randomUUID();
/** An owner with an authenticator, staff with one, staff without one, an account that is no member. */
const OWNER = id();
const STAFF = id();
const STAFF_N = id();
const STRANGER = id();
const PEOPLE = [OWNER, STAFF, STAFF_N];
const session = new Map([...PEOPLE, STRANGER].map((u) => [u, id()]));

const nowS = () => Math.floor(Date.now() / 1000);
const as = (sub: string, aal: "aal1" | "aal2", codeAt?: number): Identity => ({
  role: "authenticated",
  sub,
  session: session.get(sub)!,
  aal,
  codeAt,
});
/** The owner at aal2, whose last code is an hour old: no fresh code is needed for templates. */
const OWNER_AAL2 = as(OWNER, "aal2", nowS() - 3600);

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

let logBefore = 0;

async function seed(tx: Tx, { policy = "required" }: { policy?: "required" | "optional" } = {}) {
  await tx.as({ role: "postgres" });
  await tx.q(
    `insert into auth.users (id, email, email_confirmed_at, last_sign_in_at)
     select u, e, now() - interval '30 days', now() - interval '1 day' from unnest($1::uuid[], $2::text[]) as t(u, e)`,
    [
      [...PEOPLE, STRANGER],
      ["owner@example.test", "staff@example.test", "staff.n@example.test", "stranger@example.test"],
    ],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) select s, u, now() from unnest($1::uuid[], $2::uuid[]) as t(s, u)`,
    [[...session.values()], [...session.keys()]],
  );
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values
       ($1, 'Owner One', 'owner'), ($2, 'Staff Factor', 'staff'), ($3, 'Staff None', 'staff')`,
    [OWNER, STAFF, STAFF_N],
  );
  for (const user of [OWNER, STAFF]) {
    await tx.q(
      `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
       values ($1, $2, 'phone', 'totp', 'verified', now(), now())`,
      [id(), user],
    );
  }
  await tx.q("update public.firm_settings set mfa_policy = $1", [policy]);
  await tx.q("delete from public.note_templates");
  const [{ last }] = await tx.q<{ last: string | number }>("select coalesce(max(id), 0) as last from public.audit_log");
  logBefore = Number(last);
}

type LogRow = { user_id: string | null; action: string; detail: Record<string, unknown> };
async function newRows(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<LogRow>("select user_id, action, detail from public.audit_log where id > $1 order by id", [logBefore]);
}
type Template = { id: string; title: string; body: string };
async function list(tx: Tx, who: Identity = OWNER_AAL2) {
  await tx.as(who);
  const [{ l }] = await tx.q<{ l: Template[] }>("select public.settings_note_templates() as l");
  return l;
}
async function add(tx: Tx, title: string, body: string, who: Identity = OWNER_AAL2) {
  await tx.as(who);
  const [{ t }] = await tx.q<{ t: string }>("select public.settings_add_template($1, $2) as t", [title, body]);
  return t;
}

describe(`note templates: every member reads, only the owner changes (P2, ${ENGINE})`, () => {
  it("the list starts empty; members who may use the admin read it; nobody else does", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { policy: "optional" });
      expect(await list(tx)).toEqual([]);
      await add(tx, "Left a voicemail", "Left a voicemail and will try again tomorrow.");
      // The owner, staff at aal2, and staff without an authenticator under Optional (the firm's rule).
      for (const who of [OWNER_AAL2, as(STAFF, "aal2"), as(STAFF_N, "aal1")]) {
        expect((await list(tx, who)).map((t) => t.title)).toEqual(["Left a voicemail"]);
      }
      // Not allowed by the rule (staff with an authenticator at aal1, the owner at aal1),
      // no member, and the API's other roles.
      for (const who of [
        as(STAFF, "aal1"),
        as(OWNER, "aal1"),
        as(STRANGER, "aal2"),
        { role: "anon" },
        { role: "service_role" },
      ] as Identity[]) {
        await tx.as(who);
        expect(await tx.code("select public.settings_note_templates()"), JSON.stringify(who)).toBe("42501");
      }
      // Under Required, staff without an authenticator is refused too.
      await tx.as({ role: "postgres" });
      await tx.q("update public.firm_settings set mfa_policy = 'required'");
      await tx.as(as(STAFF_N, "aal1"));
      expect(await tx.code("select public.settings_note_templates()")).toBe("42501");
    });
  });

  it("the owner at aal2 adds, changes and removes, with no fresh code; each logged with the id only", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = await add(tx, "Sent the checklist", "Sent the document checklist by email.");
      const b = await add(tx, "Booked", "Booked a free consultation.");
      expect(await list(tx)).toEqual([
        { id: a, title: "Sent the checklist", body: "Sent the document checklist by email." },
        { id: b, title: "Booked", body: "Booked a free consultation." },
      ]);
      await tx.as(OWNER_AAL2);
      expect(
        await tx.q("select public.settings_change_template($1, 'Booked a call', 'Booked a call for next week.') as t", [
          b,
        ]),
      ).toEqual([{ t: b }]);
      // The same title and text again changes and logs nothing.
      await tx.q("select public.settings_change_template($1, 'Booked a call', 'Booked a call for next week.')", [b]);
      expect(await tx.q("select public.settings_remove_template($1) as t", [a])).toEqual([{ t: a }]);
      expect(await list(tx)).toEqual([{ id: b, title: "Booked a call", body: "Booked a call for next week." }]);
      expect(await newRows(tx)).toEqual([
        { user_id: OWNER, action: "template_added", detail: { template: a } },
        { user_id: OWNER, action: "template_added", detail: { template: b } },
        { user_id: OWNER, action: "template_changed", detail: { template: b } },
        { user_id: OWNER, action: "template_removed", detail: { template: a } },
      ]);
      // A removed or unknown template: P0002, nothing logged.
      await tx.as(OWNER_AAL2);
      expect(await tx.code("select public.settings_remove_template($1)", [a])).toBe("P0002");
      expect(await tx.code("select public.settings_change_template($1, 'x', 'y')", [id()])).toBe("P0002");
      expect(await newRows(tx)).toHaveLength(4);
    });
  });

  it("staff, the owner at aal1, no member and the API's roles change nothing (42501), and nothing is logged", async () => {
    await inTx(db, async (tx) => {
      await seed(tx, { policy: "optional" });
      const a = await add(tx, "Left a voicemail", "Left a voicemail.");
      const before = await newRows(tx);
      for (const who of [
        as(STAFF, "aal2", nowS()),
        as(STAFF_N, "aal1"),
        as(OWNER, "aal1"),
        as(STRANGER, "aal2", nowS()),
        { role: "anon" },
        { role: "service_role" },
      ] as Identity[]) {
        await tx.as(who);
        const w = JSON.stringify(who);
        expect(await tx.code("select public.settings_add_template('x', 'y')"), w).toBe("42501");
        expect(await tx.code("select public.settings_change_template($1, 'x', 'y')", [a]), w).toBe("42501");
        expect(await tx.code("select public.settings_remove_template($1)", [a]), w).toBe("42501");
        // And the table itself is closed to every API role.
        expect(await tx.code("select * from public.note_templates"), w).toBe("42501");
        expect(await tx.code("insert into public.note_templates (title, body) values ('x', 'y')"), w).toBe("42501");
      }
      expect(await list(tx)).toEqual([{ id: a, title: "Left a voicemail", body: "Left a voicemail." }]);
      expect(await newRows(tx)).toEqual(before);
    });
  });

  it("a title is 1 to 60 characters on one line, a text 1 to 500; both kept without spaces at the ends", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const t60 = "T".repeat(60);
      const b500 = "B".repeat(500);
      const a = await add(tx, `  ${t60}  `, `\r\n ${b500} \r\n`);
      const b = await add(tx, "Two lines", "First line.\r\nSecond line.\rThird.");
      expect(await list(tx)).toEqual([
        { id: a, title: t60, body: b500 },
        { id: b, title: "Two lines", body: "First line.\nSecond line.\nThird." },
      ]);
      await tx.as(OWNER_AAL2);
      for (const [title, body] of [
        ["T".repeat(61), "ok"],
        ["", "ok"],
        ["   ", "ok"],
        ["Two\nlines", "ok"],
        ["Tab\there", "ok"],
        ["ok", "B".repeat(501)],
        ["ok", ""],
        ["ok", " \n "],
      ]) {
        expect(
          await tx.code("select public.settings_add_template($1, $2)", [title, body]),
          `${title}/${body.length}`,
        ).toBe("22023");
        expect(await tx.code("select public.settings_change_template($1, $2, $3)", [a, title, body])).toBe("22023");
      }
      expect(await tx.code("select public.settings_add_template(null, 'ok')")).toBe("22023");
      expect(await tx.code("select public.settings_add_template('ok', null)")).toBe("22023");
      expect(await newRows(tx)).toHaveLength(2);
    });
  });

  it("at most 20 templates (AD014, nothing logged); after a removal one more can be added", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const ids: string[] = [];
      for (let n = 1; n <= 20; n++) ids.push(await add(tx, `Template ${n}`, `Text ${n}`));
      await tx.as(OWNER_AAL2);
      expect(await tx.code("select public.settings_add_template('One more', 'Text')")).toBe("AD014");
      expect(await newRows(tx)).toHaveLength(20);
      await tx.as(OWNER_AAL2);
      await tx.q("select public.settings_remove_template($1)", [ids[0]]);
      await add(tx, "One more", "Text");
      expect(await list(tx)).toHaveLength(20);
    });
  });

  it("a note made from a template keeps no link to it: changing or removing the template changes no note", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      const a = await add(tx, "Sent the checklist", "Sent the document checklist by email.");
      await tx.as({ role: "postgres" });
      const [{ lead }] = await tx.q<{ lead: string }>(
        `insert into public.leads (form, first_name, email, status) values ('contact', 'Avery', 'a@example.test', 'new') returning id as lead`,
      );
      await tx.as(as(STAFF, "aal2"));
      const [{ body }] = await tx.q<{ body: string }>(
        "select n.body from jsonb_to_recordset(public.settings_note_templates()) as n(id uuid, title text, body text)",
      );
      await tx.q("select public.admin_add_note($1, $2)", [lead, `${body} Called on Monday.`]);
      await tx.as(OWNER_AAL2);
      await tx.q("select public.settings_change_template($1, 'Changed', 'Changed text.')", [a]);
      await tx.q("select public.settings_remove_template($1)", [a]);
      await tx.as({ role: "postgres" });
      expect(await tx.q("select body from public.lead_notes where lead_id = $1", [lead])).toEqual([
        { body: "Sent the document checklist by email. Called on Monday." },
      ]);
      // The notes table has no column that names a template.
      expect(
        await tx.q(
          `select column_name from information_schema.columns
           where table_schema = 'public' and table_name = 'lead_notes' and column_name like '%template%'`,
        ),
      ).toEqual([]);
    });
  });

  it("the functions are owned by firm_admin and run as definer; it has no right on leads or notes", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          `select p.proname, pg_get_userbyid(p.proowner) as owner, p.prosecdef as secdef
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like '%template%' order by 1`,
        ),
      ).toEqual([
        { proname: "settings_add_template", owner: "firm_admin", secdef: true },
        { proname: "settings_change_template", owner: "firm_admin", secdef: true },
        { proname: "settings_note_templates", owner: "firm_admin", secdef: true },
        { proname: "settings_remove_template", owner: "firm_admin", secdef: true },
      ]);
      expect(
        await tx.q(
          `select has_table_privilege('firm_admin', 'public.leads', 'select,insert,update,delete') as leads,
                  has_table_privilege('firm_admin', 'public.lead_notes', 'select,insert,update,delete') as notes,
                  has_schema_privilege('firm_admin', 'public', 'create') as create_public,
                  (select relrowsecurity from pg_class where oid = 'public.note_templates'::regclass) as rls`,
        ),
      ).toEqual([{ leads: false, notes: false, create_public: false, rls: true }]);
      for (const role of ["anon", "authenticated", "service_role"]) {
        expect(
          await tx.q(
            `select has_table_privilege($1, 'public.note_templates', 'select,insert,update,delete,truncate,references,trigger') as any`,
            [role],
          ),
          role,
        ).toEqual([{ any: false }]);
      }
    });
  });
});
