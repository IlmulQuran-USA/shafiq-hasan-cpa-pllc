import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BEFORE_CONTRACT,
  inTx,
  openDb,
  type Identity,
  type Tx,
} from "./harness";

vi.mock("server-only", () => ({}));

/*
 * The admin's access rules (supabase/migrations/20261209084355_admin_access.sql,
 * docs/05-DATABASE.md). "Done" for Phase 5: no lead can be read without MFA, no read
 * without a log row, no forged log row.
 *
 * Stage 8 (the contract) dropped the Phase 5 functions and the single note. Their tests
 * run unchanged on the database before the contract (DB_STAGE=before-contract, see
 * harness.ts); a test that used one only to read a lead uses the function that replaced
 * it there, with the same assertions (LEAD_READ).
 */

/** The logged read of one lead: the Phase 5 function before the contract, admin_lead after. */
const LEAD_READ = BEFORE_CONTRACT ? "admin_get_lead" : "admin_lead";
/** The Phase 5 functions the contract drops, each with the function that replaced it. */
export const DROPPED = [
  "admin_list_leads",
  "admin_get_lead",
  "admin_update_lead",
  "admin_whoami",
  "admin_audit",
  "admin_export_leads",
] as const;

const STAFF = crypto.randomUUID();
const OTHER_STAFF = crypto.randomUUID();
const OUTSIDER = crypto.randomUUID();
const S_LIVE = crypto.randomUUID();
const S_EXPIRED = crypto.randomUUID();
const S_OUTSIDER = crypto.randomUUID();
const S_GONE = crypto.randomUUID(); // signed out: no session row
const S_OTHER = crypto.randomUUID();
const LEAD = crypto.randomUUID();
const S_OLD = crypto.randomUUID(); // started more than 8 hours ago (D5)
const S_NOSTART = crypto.randomUUID(); // no start time: treated as too old

const staffMfa: Identity = {
  role: "authenticated",
  sub: STAFF,
  session: S_LIVE,
  aal: "aal2",
};
const staffNoMfa: Identity = {
  role: "authenticated",
  sub: STAFF,
  session: S_LIVE,
  aal: "aal1",
};
const outsiderMfa: Identity = {
  role: "authenticated",
  sub: OUTSIDER,
  session: S_OUTSIDER,
  aal: "aal2",
};
const staffSignedOut: Identity = {
  role: "authenticated",
  sub: STAFF,
  session: S_GONE,
  aal: "aal2",
};
const staffExpired: Identity = {
  role: "authenticated",
  sub: STAFF,
  session: S_EXPIRED,
  aal: "aal2",
};
const staffOld: Identity = {
  role: "authenticated",
  sub: STAFF,
  session: S_OLD,
  aal: "aal2",
};
const staffNoStart: Identity = {
  role: "authenticated",
  sub: STAFF,
  session: S_NOSTART,
  aal: "aal2",
};
const otherSession: Identity = {
  role: "authenticated",
  sub: STAFF,
  session: S_OTHER,
  aal: "aal2",
};

let db: Awaited<ReturnType<typeof openDb>>;
beforeAll(async () => {
  db = await openDb();
}, 60_000);
afterAll(async () => {
  await db?.close();
});

/** The last log row before the test's own actions: the log only grows (Stage 2, C3). */
let logBefore = 0;

async function seed(
  tx: Tx,
  { staffRole = "staff" }: { staffRole?: "staff" | "owner" } = {},
) {
  await tx.as({ role: "postgres" });
  // A clean slate inside this test's transaction (rolled back afterwards): on the CI
  // stack other test files may have left committed rows. The log cannot be emptied
  // (it only grows), so the tests read only the rows written after the seed.
  await tx.q("delete from public.leads");
  await tx.q(
    `insert into auth.users (id, email) values
       ($1, 'staff@example.test'), ($2, 'other@example.test'), ($3, 'outsider@example.test')`,
    [STAFF, OTHER_STAFF, OUTSIDER],
  );
  await tx.q(
    // created_at as Supabase Auth sets it (the real column has no default).
    `insert into auth.sessions (id, user_id, created_at, not_after) values
       ($1, $4, now(), null), ($2, $4, now(), now() - interval '1 minute'), ($3, $5, now(), null), ($6, $7, now(), null)`,
    [S_LIVE, S_EXPIRED, S_OUTSIDER, STAFF, OUTSIDER, S_OTHER, OTHER_STAFF],
  );
  await tx.q(
    `insert into auth.sessions (id, user_id, created_at) values ($1, $2, now() - interval '8 hours 1 minute')`,
    [S_OLD, STAFF],
  );
  await tx.q(`insert into auth.sessions (id, user_id) values ($1, $2)`, [
    S_NOSTART,
    STAFF,
  ]);
  await tx.q(
    `insert into public.staff (user_id, full_name, role) values ($1, 'Staff One', $3), ($2, 'Staff Two', 'staff')`,
    [STAFF, OTHER_STAFF, staffRole],
  );
  // 30 leads, newest first: 20 new, 10 contacted. LEAD is the newest.
  await tx.q(
    `insert into public.leads (id, created_at, form, first_name, email, status)
     select case when i = 0 then $1::uuid else gen_random_uuid() end,
            now() - make_interval(mins => i), 'contact', 'Lead ' || i, 'lead' || i || '@example.test',
            (case when i < 20 then 'new' else 'contacted' end)::public.lead_status
     from generate_series(0, 29) as i`,
    [LEAD],
  );
  const [{ last }] = await tx.q<{ last: string | number }>(
    "select coalesce(max(id), 0) as last from public.audit_log",
  );
  logBefore = Number(last);
}

async function auditRows(tx: Tx) {
  await tx.as({ role: "postgres" });
  return tx.q<{
    user_id: string | null;
    action: string;
    lead_id: string | null;
    detail: Record<string, unknown>;
  }>(
    "select user_id, action, lead_id, detail from public.audit_log where id > $1 order by id",
    [logBefore],
  );
}

/** Everything that could reach a lead or the log, as the API roles can call it. */
const READS: [string, string, unknown[]][] = [
  ...((BEFORE_CONTRACT
    ? [
        [
          "admin_list_leads",
          "select * from public.admin_list_leads(null, 1)",
          [],
        ],
        ["admin_get_lead", "select * from public.admin_get_lead($1)", [LEAD]],
        [
          "admin_update_lead",
          "select public.admin_update_lead($1, 'closed', 'note')",
          [LEAD],
        ],
        [
          "admin_export_leads",
          "select * from public.admin_export_leads(null)",
          [],
        ],
        ["admin_audit", "select * from public.admin_audit(1)", []],
      ]
    : []) as [string, string, unknown[]][]),
  // Stage 4 (C7) and Stage 8 (L1): the owner's export and the fingerprint lookup.
  [
    "admin_export",
    "select public.admin_export('A reason of ten characters')",
    [],
  ],
  ["admin_chain_entry", "select public.admin_chain_entry(1, 1)", []],
  ["admin_audit_log", "select public.admin_audit_log(1)", []],
  ["admin_my_activity", "select public.admin_my_activity(1)", []],
  // Stage 3 (C4)
  ["admin_leads", "select public.admin_leads()", []],
  ["admin_lead", "select public.admin_lead($1)", [LEAD]],
  [
    "admin_assign",
    "select public.admin_assign(array[$1]::uuid[], null)",
    [LEAD],
  ],
  [
    "admin_log_contact",
    "select public.admin_log_contact($1, 'spoke', null)",
    [LEAD],
  ],
  ["admin_add_note", "select public.admin_add_note($1, 'note')", [LEAD]],
  [
    "admin_set_follow_up",
    "select public.admin_set_follow_up($1, null)",
    [LEAD],
  ],
  [
    "admin_set_status",
    "select public.admin_set_status(array[$1]::uuid[], 'booked')",
    [LEAD],
  ],
  [
    "admin_bulk",
    "select public.admin_bulk(array[$1]::uuid[], 'booked')",
    [LEAD],
  ],
  ["select leads", "select * from public.leads", []],
  ["select audit_log", "select * from public.audit_log", []],
  ["select lead_notes", "select * from public.lead_notes", []],
];

describe(`no lead without MFA (${process.env.DB_TEST_URL ? "Supabase image" : "PGlite"})`, () => {
  const refused: [string, Identity][] = [
    ["signed out (anon)", { role: "anon" }],
    ["signed in without the second factor (aal1)", staffNoMfa],
    ["MFA but not in staff", outsiderMfa],
    ["signed out after a valid session (session row gone)", staffSignedOut],
    ["session past its time limit", staffExpired],
    ["session started more than 8 hours ago (D5)", staffOld],
    ["session with no start time", staffNoStart],
  ];
  for (const [label, who] of refused) {
    it(`${label}: every read and change is refused, and no log row is written`, async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(who);
        for (const [name, sql, params] of READS)
          expect(await tx.code(sql, params), name).toBe("42501");
        expect(await auditRows(tx)).toEqual([]);
        if (BEFORE_CONTRACT) {
          const [lead] = await tx.q<{
            status: string;
            staff_note: string | null;
          }>("select status, staff_note from public.leads where id = $1", [
            LEAD,
          ]);
          expect(lead).toEqual({ status: "new", staff_note: null });
        }
        expect(
          await tx.q("select status from public.leads where id = $1", [LEAD]),
        ).toEqual([{ status: "new" }]);
        expect(
          await tx.q(
            "select count(*)::int as n from public.lead_notes where lead_id = $1",
            [LEAD],
          ),
        ).toEqual([{ n: 0 }]);
      });
    });
  }

  it("staff with MFA cannot read leads or the log directly either (only through the logged functions)", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect(await tx.code("select * from public.leads")).toBe("42501");
      expect(await tx.code("select id from public.leads")).toBe("42501");
      expect(await tx.code("select * from public.audit_log")).toBe("42501");
    });
  });
});

describe("staff with MFA: every read writes its own log row", () => {
  it.runIf(BEFORE_CONTRACT)(
    "list: 25 newest per page, filter, total; one view_list row",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(staffMfa);
        const page1 = await tx.q<{
          id: string;
          status: string;
          total: unknown;
        }>("select * from public.admin_list_leads(null, 1)");
        expect(page1).toHaveLength(25);
        expect(page1[0].id).toBe(LEAD);
        expect(Number(page1[0].total)).toBe(30);
        expect(
          await tx.q("select * from public.admin_list_leads(null, 2)"),
        ).toHaveLength(5);
        const contacted = await tx.q<{ status: string; total: unknown }>(
          "select * from public.admin_list_leads('contacted', 1)",
        );
        expect(contacted).toHaveLength(10);
        expect(new Set(contacted.map((r) => r.status))).toEqual(
          new Set(["contacted"]),
        );
        // Only the columns the list shows: no message, no staff note.
        expect(Object.keys(page1[0]).sort()).toEqual(
          [
            "company",
            "created_at",
            "email",
            "first_name",
            "form",
            "id",
            "last_name",
            "phone",
            "service",
            "status",
            "total",
          ].sort(),
        );
        const log = await auditRows(tx);
        expect(log.map((r) => [r.user_id, r.action, r.detail])).toEqual([
          [STAFF, "view_list", { status: null, page: 1, rows: 25 }],
          [STAFF, "view_list", { status: null, page: 2, rows: 5 }],
          [STAFF, "view_list", { status: "contacted", page: 1, rows: 10 }],
        ]);
      });
    },
  );

  it.runIf(BEFORE_CONTRACT)(
    "one lead with its history: one view_lead row; an unknown id returns null and logs nothing",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(staffMfa);
        type Got = {
          lead: { id: string; email: string };
          history: { action: string; staff_name: string }[];
        } | null;
        const [{ admin_get_lead: got }] = await tx.q<{ admin_get_lead: Got }>(
          "select public.admin_get_lead($1)",
          [LEAD],
        );
        expect(got?.lead.email).toBe("lead0@example.test");
        // The history comes with it, including this view.
        expect(got?.history.map((h) => [h.action, h.staff_name])).toEqual([
          ["view_lead", "Staff One"],
        ]);
        expect(
          await tx.q("select public.admin_get_lead($1)", [crypto.randomUUID()]),
        ).toEqual([{ admin_get_lead: null }]);
        expect(
          (await auditRows(tx)).map((r) => [r.user_id, r.action, r.lead_id]),
        ).toEqual([[STAFF, "view_lead", LEAD]]);
      });
    },
  );

  // Stage 4 (C7): the Phase 5 export is the owner's only; staff are refused, nothing logged.
  it.runIf(BEFORE_CONTRACT)(
    "export (the Phase 5 function): an owner gets every row of the filter and one export row; staff are refused",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(staffMfa);
        expect(
          await tx.code("select * from public.admin_export_leads('new')"),
        ).toBe("42501");
        expect(await auditRows(tx)).toEqual([]);
      });
      await inTx(db, async (tx) => {
        await seed(tx, { staffRole: "owner" });
        await tx.as(staffMfa);
        expect(
          await tx.q("select * from public.admin_export_leads('new')"),
        ).toHaveLength(20);
        expect(
          (await auditRows(tx))
            .filter((r) => r.action === "export")
            .map((r) => [r.user_id, r.detail]),
        ).toEqual([[STAFF, { status: "new", rows: 20 }]]);
      });
    },
  );

  // Stage 2 (N-D1): the full log is for the owner; the same assertions, as an owner.
  // The log keeps the seed's rows (team changes), so the page starts with this test's
  // two rows and the total counts the rows that were there before.
  it.runIf(BEFORE_CONTRACT)(
    "audit page (owner): 50 rows a page with staff names; reading it is logged",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx, { staffRole: "owner" });
        await tx.as({ role: "postgres" });
        const [{ n: before }] = await tx.q<{ n: number }>(
          "select count(*)::int as n from public.audit_log",
        );
        await tx.as(staffMfa);
        await tx.q("select * from public.admin_get_lead($1)", [LEAD]);
        const rows = await tx.q<{
          action: string;
          staff_name: string;
          total: unknown;
        }>("select * from public.admin_audit(1)");
        expect(rows.slice(0, 2).map((r) => [r.action, r.staff_name])).toEqual([
          ["view_audit", "Staff One"],
          ["view_lead", "Staff One"],
        ]);
        expect(rows).toHaveLength(Math.min(before + 2, 50));
        expect(Number(rows[0].total)).toBe(before + 2);
      });
    },
  );

  it.runIf(BEFORE_CONTRACT)(
    "audit page: a staff member (not the owner) is refused, and nothing is logged",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(staffMfa);
        expect(await tx.code("select * from public.admin_audit(1)")).toBe(
          "42501",
        );
        expect(await auditRows(tx)).toEqual([]);
      });
    },
  );
});

describe("changes: only the allowed columns, each logged by a trigger", () => {
  // Stage 3 (K): notes are add only. The Phase 5 save, kept for the app that is live while
  // the Stage 3 migration is pushed, adds a changed note to the timeline; the single note
  // stays as it was (read only, dropped in Stage 8). Before Stage 3 this test expected
  // note_changed and the new text in staff_note.
  it.runIf(BEFORE_CONTRACT)(
    "status and note change; the triggers log status_changed and note_added with the staff id",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(staffMfa);
        const [{ admin_update_lead: ok }] = await tx.q<{
          admin_update_lead: boolean;
        }>(
          "select public.admin_update_lead($1, 'booked', '  Called back, booked for Monday.  ')",
          [LEAD],
        );
        expect(ok).toBe(true);
        // Same values again: nothing changes, nothing is logged.
        await tx.q(
          "select public.admin_update_lead($1, 'booked', 'Called back, booked for Monday.')",
          [LEAD],
        );
        const log = await auditRows(tx);
        expect(
          log.map((r) => [r.user_id, r.action, r.lead_id, r.detail]),
        ).toEqual([
          [STAFF, "status_changed", LEAD, { from: "new", to: "booked" }],
          [
            STAFF,
            "note_added",
            LEAD,
            { kind: "note", note: expect.any(Number) },
          ],
        ]);
        const [lead] = await tx.q(
          "select status, staff_note from public.leads where id = $1",
          [LEAD],
        );
        expect(lead).toEqual({ status: "booked", staff_note: null });
        expect(
          await tx.q(
            "select author_id, kind::text as kind, body from public.lead_notes where lead_id = $1",
            [LEAD],
          ),
        ).toEqual([
          {
            author_id: STAFF,
            kind: "note",
            body: "Called back, booked for Monday.",
          },
        ]);
        // The old screen shows the newest note where the single note was, and the history.
        await tx.as(staffMfa);
        const [{ admin_get_lead: got }] = await tx.q<{
          admin_get_lead: {
            lead: { staff_note: string | null };
            history: { action: string; staff_name: string }[];
          };
        }>("select public.admin_get_lead($1)", [LEAD]);
        expect(got.lead.staff_note).toBe("Called back, booked for Monday.");
        expect(got.history.map((h) => [h.action, h.staff_name])).toEqual([
          ["view_lead", "Staff One"],
          ["note_added", "Staff One"],
          ["status_changed", "Staff One"],
        ]);
      });
    },
  );

  it.runIf(BEFORE_CONTRACT)(
    "an empty note is stored as no note; a note over 2,000 characters is refused",
    async () => {
      await inTx(db, async (tx) => {
        await seed(tx);
        await tx.as(staffMfa);
        await tx.q("select public.admin_update_lead($1, 'new', '   ')", [LEAD]);
        expect(
          await tx.code("select public.admin_update_lead($1, 'new', $2)", [
            LEAD,
            "x".repeat(2001),
          ]),
        ).toBe("23514");
        await tx.as({ role: "postgres" });
        expect(
          await tx.q("select staff_note from public.leads where id = $1", [
            LEAD,
          ]),
        ).toEqual([{ staff_note: null }]);
      });
    },
  );

  it("staff cannot change any other column, or delete a lead", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      expect(
        await tx.code(
          "update public.leads set email = 'x@example.test' where id = $1",
          [LEAD],
        ),
      ).toBe("42501");
      expect(
        await tx.code("update public.leads set status = 'spam' where id = $1", [
          LEAD,
        ]),
      ).toBe("42501");
      expect(
        await tx.code("delete from public.leads where id = $1", [LEAD]),
      ).toBe("42501");
      expect(
        await tx.code(
          "insert into public.leads (form, first_name, email) values ('contact', 'X', 'x@example.test')",
        ),
      ).toBe("42501");
    });
  });

  // Stage 3 (C0): status, person, follow-up and outcome; no longer the single note.
  it("even the functions' owner (lead_admin) can change only status, person, follow-up and outcome", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      await tx.q("set local role lead_admin");
      const cols = [
        "email",
        "message",
        "first_name",
        "created_at",
        "form",
        "closed_at",
      ];
      // Until Stage 8 the single note was a column too (dropped by the contract).
      for (const col of BEFORE_CONTRACT ? [...cols, "staff_note"] : cols) {
        expect(
          await tx.code(
            `update public.leads set ${col} = ${col} where id = $1`,
            [LEAD],
          ),
          col,
        ).toBe("42501");
      }
      // Stage 4 (C6): lead_admin may delete, but only an owner's request passes the delete
      // policy. For a staff member the lead is not there to delete: nothing happens.
      expect(
        await tx.q("delete from public.leads where id = $1 returning id", [
          LEAD,
        ]),
      ).toEqual([]);
      await tx.as({ role: "postgres" });
      expect(
        await tx.q("select 1 from public.leads where id = $1", [LEAD]),
      ).toHaveLength(1);
    });
  });

  it("a change made outside the admin (dashboard SQL editor) is logged with no user", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      await tx.q("update public.leads set status = 'spam' where id = $1", [
        LEAD,
      ]);
      await tx.q("delete from public.leads where id = $1", [LEAD]);
      expect(
        (await auditRows(tx)).map((r) => [r.user_id, r.action, r.lead_id]),
      ).toEqual([
        [null, "status_changed", LEAD],
        [null, "deleted", LEAD],
      ]);
    });
  });
});

describe("the log cannot be forged, changed or skipped", () => {
  it("staff cannot insert, update or delete audit rows, or call the private helpers", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffMfa);
      await tx.q(`select * from public.${LEAD_READ}($1)`, [LEAD]);
      for (const sql of [
        `insert into public.audit_log (user_id, action) values ('${STAFF}', 'view_lead')`,
        `insert into public.audit_log (user_id, action) values ('${OTHER_STAFF}', 'export')`,
        "update public.audit_log set action = 'view_list'",
        "delete from public.audit_log",
        "truncate public.audit_log",
        "select private.staff_uid()",
        "select private.log_lead_change()",
      ]) {
        expect(await tx.code(sql), sql).toBe("42501");
      }
      expect(await auditRows(tx)).toHaveLength(1);
    });
  });

  it("each row carries the signed-in user's own id, whichever session they use", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "postgres" });
      // STAFF signed in on a second device whose session belongs to someone else: refused.
      await tx.as(otherSession);
      expect(
        await tx.code(`select * from public.${LEAD_READ}($1)`, [LEAD]),
      ).toBe("42501");
      expect(await auditRows(tx)).toEqual([]);
    });
  });
});

describe("the form's server key (service_role)", () => {
  it("can insert a lead exactly as the Phase 4 form does, and nothing else", async () => {
    const { leadRow } = await import("@/lib/forms/store");
    const row = leadRow({
      form: "contact",
      first_name: "Ann",
      last_name: "Lee",
      company: "",
      email: "ann@example.test",
      phone: "214-555-0100",
      preferred_contact: "Email",
      service: "Tax Preparation",
      industry: "",
      heard_about: "",
      reminders: false,
      message: "Hello",
    } as Parameters<typeof leadRow>[0]);
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as({ role: "service_role" });
      const cols = Object.keys(row);
      // supabase-js insert without .select(): no RETURNING (Prefer: return=minimal).
      await tx.q(
        `insert into public.leads (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`,
        Object.values(row),
      );
      expect(
        await tx.code(
          "insert into public.leads (form, first_name, email) values ('home', 'B', 'b@example.test') returning id",
        ),
      ).toBe("42501");
      expect(await tx.code("select * from public.leads")).toBe("42501");
      expect(await tx.code("update public.leads set status = 'spam'")).toBe(
        "42501",
      );
      expect(await tx.code("delete from public.leads")).toBe("42501");
      expect(await tx.code("select * from public.audit_log")).toBe("42501");
      expect(await tx.code("select * from public.staff")).toBe("42501");
      expect(
        await tx.code(
          BEFORE_CONTRACT
            ? "select * from public.admin_list_leads(null, 1)"
            : "select public.admin_leads()",
        ),
      ).toBe("42501");
      await tx.as({ role: "postgres" });
      expect(
        await tx.q(
          "select count(*)::int as n from public.leads where email = 'ann@example.test'",
        ),
      ).toEqual([{ n: 1 }]);
    });
  });
});

/** The admin's functions, in name order: the Phase 5 ones only until the contract (Stage 8). */
const ADMIN_FUNCTIONS = [
  "admin_add_note",
  "admin_assign",
  // After v2 (P3): admin_assign and admin_bulk with the assignment email's notice.
  "admin_assign_notify",
  "admin_audit",
  "admin_audit_export",
  "admin_audit_log",
  "admin_bulk",
  "admin_bulk_notify",
  // Stage 8: the fingerprint of one entry and one note (owner only, logged).
  "admin_chain_entry",
  // Stage 7: the Dashboard reads, logs view_dashboard, and changes nothing.
  "admin_dashboard",
  "admin_delete_leads",
  "admin_export",
  "admin_export_leads",
  "admin_get_lead",
  "admin_lead",
  "admin_leads",
  "admin_list_leads",
  "admin_log_contact",
  "admin_me",
  "admin_my_activity",
  "admin_set_follow_up",
  "admin_set_status",
  "admin_update_lead",
  "admin_visits",
  "admin_whoami",
].filter((f) => BEFORE_CONTRACT || !(DROPPED as readonly string[]).includes(f));

describe("rights", () => {
  it("a signed-in user reads only their own staff row", async () => {
    await inTx(db, async (tx) => {
      await seed(tx);
      await tx.as(staffNoMfa);
      expect(await tx.q("select user_id from public.staff")).toEqual([
        { user_id: STAFF },
      ]);
      await tx.as(outsiderMfa);
      expect(await tx.q("select user_id from public.staff")).toEqual([]);
      await tx.as({ role: "anon" });
      expect(await tx.code("select * from public.staff")).toBe("42501");
    });
  });

  it("the API roles hold exactly these table rights", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const rows = await tx.q<{
        grantee: string;
        table_name: string;
        privilege_type: string;
      }>(
        `select grantee, table_name, privilege_type from information_schema.role_table_grants
         where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
         order by 1, 2, 3`,
      );
      expect(rows).toEqual([
        {
          grantee: "authenticated",
          table_name: "staff",
          privilege_type: "SELECT",
        },
        {
          grantee: "service_role",
          table_name: "leads",
          privilege_type: "INSERT",
        },
      ]);
    });
  });

  it("tables created later get no rights for the API roles", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      await tx.q("create table public.zz_later (id int)");
      const [r] = await tx.q<Record<string, boolean>>(
        `select has_table_privilege('anon', 'public.zz_later', 'select,insert,update,delete') as anon_t,
                has_table_privilege('authenticated', 'public.zz_later', 'select,insert,update,delete') as auth_t,
                has_table_privilege('service_role', 'public.zz_later', 'select,insert,update,delete') as service_t`,
      );
      expect(r).toEqual({ anon_t: false, auth_t: false, service_t: false });
    });
  });

  it("the API roles can run exactly these functions in public and private", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const rows = await tx.q<{ role: string; fn: string }>(
        `select r.rolname as role, n.nspname || '.' || p.proname as fn
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
         cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
         where n.nspname in ('public', 'private')
           and has_function_privilege(r.rolname, p.oid, 'execute')
         order by 1, 2`,
      );
      const admin = ADMIN_FUNCTIONS;
      // Stage 5: the team and the firm's settings (owner only, checked inside each).
      const team = [
        // After v2 (P2): note templates (every member reads; the owner changes).
        "settings_add_template",
        "settings_change_template",
        "settings_note_templates",
        "settings_remove_template",
        // After v2 (P4): the retention rule (the owner reads and changes it).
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
      expect(rows).toEqual([
        // Stage 8: the daily job, called by the server's /cron/daily route with the
        // publishable key; both refuse without the job's token (L7).
        { role: "anon", fn: "public.daily_job_email_sent" },
        // After v2 (P1): the Monday lead numbers, with the same token check.
        { role: "anon", fn: "public.daily_job_lead_numbers" },
        // After v2 (P4): the retention rule's daily run, with the same token check.
        { role: "anon", fn: "public.daily_job_retention" },
        // Admin v3 (A): a stored lead's country, called by the lead form's action with the
        // publishable key; it refuses without the counter's token, like record_visit.
        { role: "anon", fn: "public.record_lead_country" },
        // Stage 6: the visit counter's writer, called by the server's /v route with the
        // publishable key; it refuses without the server's token (L7).
        { role: "anon", fn: "public.record_visit" },
        { role: "anon", fn: "public.run_daily_job" },
        ...admin.map((f) => ({ role: "authenticated", fn: `public.${f}` })),
        { role: "authenticated", fn: "public.is_staff_mfa" },
        ...team.map((f) => ({ role: "authenticated", fn: `public.${f}` })),
      ]);
    });
  });

  it("the admin functions are owned by lead_admin, which cannot log in or bypass RLS", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const owners = await tx.q<{
        proname: string;
        owner: string;
        secdef: boolean;
      }>(
        `select p.proname, pg_get_userbyid(p.proowner) as owner, p.prosecdef as secdef
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname like 'admin\\_%' order by 1`,
      );
      expect(owners.map((o) => o.proname)).toEqual(ADMIN_FUNCTIONS);
      expect(new Set(owners.map((o) => `${o.owner}/${o.secdef}`))).toEqual(
        new Set(["lead_admin/true"]),
      );
      expect(
        await tx.q(
          "select rolcanlogin, rolbypassrls, rolsuper from pg_roles where rolname = 'lead_admin'",
        ),
      ).toEqual([{ rolcanlogin: false, rolbypassrls: false, rolsuper: false }]);
      // CREATE on public was lent only for the change of owner.
      expect(
        await tx.q(
          "select has_schema_privilege('lead_admin', 'public', 'create') as c, has_schema_privilege('lead_admin', 'private', 'create') as p",
        ),
      ).toEqual([{ c: false, p: false }]);
    });
  });

  it("the team's functions are owned by firm_admin, which cannot log in or bypass RLS, and has no right on leads or notes", async () => {
    await inTx(db, async (tx) => {
      await tx.as({ role: "postgres" });
      const owners = await tx.q<{
        proname: string;
        owner: string;
        secdef: boolean;
      }>(
        `select p.proname, pg_get_userbyid(p.proowner) as owner, p.prosecdef as secdef
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and (p.proname like 'team\_%' or p.proname like 'settings\_%') order by 1`,
      );
      expect(owners.map((o) => o.proname)).toEqual([
        // After v2 (P2): note templates (every member reads; the owner changes).
        "settings_add_template",
        "settings_change_template",
        "settings_note_templates",
        "settings_remove_template",
        // After v2 (P4): the retention rule (the owner reads and changes it).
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
      ]);
      expect(new Set(owners.map((o) => `${o.owner}/${o.secdef}`))).toEqual(
        new Set(["firm_admin/true"]),
      );
      expect(
        await tx.q(
          "select rolcanlogin, rolbypassrls, rolsuper from pg_roles where rolname = 'firm_admin'",
        ),
      ).toEqual([{ rolcanlogin: false, rolbypassrls: false, rolsuper: false }]);
      expect(
        await tx.q(
          "select has_schema_privilege('firm_admin', 'public', 'create') as c, has_schema_privilege('firm_admin', 'private', 'create') as p",
        ),
      ).toEqual([{ c: false, p: false }]);
      // A bug in a lead function cannot touch the team, and the reverse (C0).
      const rights = await tx.q<{ who: string; t: string }>(
        `select r.who, c.relname as t
         from (values ('firm_admin'), ('lead_admin')) r(who)
         cross join pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r'
           and (has_table_privilege(r.who, c.oid, 'SELECT') or has_table_privilege(r.who, c.oid, 'INSERT')
                or has_table_privilege(r.who, c.oid, 'UPDATE') or has_table_privilege(r.who, c.oid, 'DELETE'))
         order by 1, 2`,
      );
      expect(
        rights.filter((r) => r.who === "firm_admin").map((r) => r.t),
      ).toEqual([
        "audit_log",
        "firm_settings",
        // After v2 (P2): the note templates, through the four settings functions only.
        "note_templates",
        "people",
        "staff",
      ]);
      expect(
        rights.filter((r) => r.who === "lead_admin").map((r) => r.t),
      ).toEqual([
        "audit_log",
        "lead_notes",
        "leads",
        "people",
        "staff",
        // Stage 6: the Visitors page (admin_visits) reads the counts, and only reads them.
        "visit_days",
        // Admin v3 (A): and the counts by country, the same way.
        "visits_country_daily",
        "visits_daily",
      ]);
      expect(
        await tx.q(
          `select t from unnest(array['public.visits_daily', 'public.visit_days', 'public.visits_country_daily']) t
           where has_table_privilege('lead_admin', t, 'INSERT') or has_table_privilege('lead_admin', t, 'UPDATE')
              or has_table_privilege('lead_admin', t, 'DELETE') or has_table_privilege('lead_admin', t, 'TRUNCATE')`,
        ),
      ).toEqual([]);
      // firm_admin writes the log but cannot read it, and changes only the role of a staff row.
      expect(
        await tx.q(
          `select has_table_privilege('firm_admin', 'public.audit_log', 'SELECT') as read_log,
                  has_column_privilege('firm_admin', 'public.staff', 'role', 'UPDATE') as role,
                  has_column_privilege('firm_admin', 'public.staff', 'user_id', 'UPDATE') as person,
                  has_column_privilege('firm_admin', 'public.staff', 'full_name', 'UPDATE') as name`,
        ),
      ).toEqual([{ read_log: false, role: true, person: false, name: false }]);
      // No role but Supabase's own has any right on the auth schema's tables through this
      // migration: the helpers use postgres's own rights (point 3 of the review).
      expect(
        await tx.q(
          `select r.who from (values ('firm_admin'), ('lead_admin'), ('authenticated'), ('anon')) r(who)
           where has_table_privilege(r.who, 'auth.sessions', 'SELECT') or has_table_privilege(r.who, 'auth.sessions', 'DELETE')
              or has_table_privilege(r.who, 'auth.mfa_factors', 'SELECT') or has_table_privilege(r.who, 'auth.mfa_factors', 'DELETE')
              or has_table_privilege(r.who, 'auth.users', 'SELECT')`,
        ),
      ).toEqual([]);
    });
  });
});
