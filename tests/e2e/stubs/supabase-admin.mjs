/**
 * Test-only stand-in for Supabase Auth and the Data API, used by
 * tests/e2e/stubs/outside-services.mjs inside the e2e server process (never by the
 * app). The app talks to it exactly as to the real project: it signs real ES256
 * access tokens and serves its public key at /auth/v1/.well-known/jwks.json, so the
 * app's getClaims() really verifies every token.
 *
 * The database is real (Stage 0 of docs/admin-v2-plan.md): every /rest/v1/rpc/<name>
 * runs the migrations' own function in PGlite (tests/e2e/stubs/stub-db.mjs) with the
 * caller's claims, and each person and session here is copied into auth.users,
 * auth.sessions and public.staff there. Only Auth (passwords, codes, links) is faked.
 *
 * People (all sign in with STUB_STAFF_PHRASE from tests/e2e/form-env.ts):
 * - staff@example.test       owner (Stage 2), authenticator set up
 * - helper@example.test      staff (not an owner), authenticator set up
 * - outsider@example.test    authenticator set up, not in `staff`
 * - leaky@example.test       staff, authenticator set up; the database stand-in
 *                            "forgets" its rules for this person and hands out leads
 *                            even without the second factor (the app must still refuse)
 * - down@example.test        staff; the leads list fails as if the database were paused
 * - empty@example.test       staff; the database has no leads for this person (launch day)
 * - old-*@example.test       created on first sign-in: staff, authenticator set up; once
 *                            the code is right, the sign-in dates from over 8 hours ago
 * - stale-*@example.test     created on first sign-in: owner, authenticator set up; the
 *                            sign-in's code dates from 10 minutes ago, so an export or a
 *                            delete asks for a fresh code (docs/admin-v2-plan.md L2)
 * - enrol-*@example.test     created on first sign-in: staff, no authenticator yet
 * - reset-*@example.test     created on first reset request: staff, authenticator set up
 * - ratelimited@example.test every sign-in answers 429
 * Stage 5 (the team and the firm's rule). The firm's rule is one row for everybody, so
 * these people each see their own rule: it is set before each of their database calls and
 * put back after, inside the same transaction (other browsers never see it):
 * - opt-*@example.test       created on first sign-in: staff, no authenticator, rule
 *                            Optional (E3 case 6: let in on the password alone)
 * - optf-*@example.test      staff with an authenticator, rule Optional (case 4: the code
 *                            is still asked; Settings can turn the authenticator off)
 * - optown-*@example.test    owner without an authenticator, rule Optional (case 7: set-up)
 * - policy-*@example.test    owner with an authenticator; the rule starts Required and is
 *                            theirs to change (Settings), kept for them alone
 * - team-*@example.test      owner with an authenticator, for the Team page
 * - mate-*@example.test      staff with an authenticator, whom a team-* owner resets,
 *                            removes and restores
 * The Auth admin API (the secret key's calls, D): POST /auth/v1/invite and PUT
 * /auth/v1/admin/users/<id> (ban_duration) answer only to the stand-in's secret key
 * (SUPABASE_SECRET_KEY in tests/e2e/form-env.ts). An invitation is "sent" by writing its
 * token to the stub log (kind auth-email, type invite). noinvite-*@example.test: the
 * invitation fails (500). noban-*@example.test: a block or unblock fails (500). A
 * blocked person's sign-in and refresh answer user_banned, as in Supabase.
 * The database's copy of each person: auth.users (accepted, last sign-in, blocked),
 * auth.mfa_factors (verified authenticators) and auth.sessions. After a team_* call, what
 * the database removed (authenticators, sessions) is removed here too.
 * Codes: 123456 is right, 999999 answers 429, any other six digits are wrong. As in real
 * Auth, the token's `amr` keeps the time of the session's last code check through a
 * refresh; a new check (factor verify) moves it to now.
 * Links: a reset email is "sent" by writing its token to the stub log; an invitation
 * link is any token_hash "inv_<name>_<anything>" for <name>@example.test (used once).
 * Every call is written to the stub log (path, function, email, aal), never a password.
 */
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { enqueue, rpc as dbRpc } from "./stub-db.mjs";

/** Same made-up value as STUB_STAFF_PHRASE in tests/e2e/form-env.ts. */
const STAFF_PHRASE = "Correct-Horse-9!";
/** Same made-up value as SUPABASE_SECRET_KEY in tests/e2e/form-env.ts. */
const SECRET_KEY = "stub-secret";
const GOOD_CODE = "123456";
const DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";
const { privateKey, publicKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});
const KID = "e2e-stub-key";
const JWK = {
  ...publicKey.export({ format: "jwk" }),
  kid: KID,
  alg: "ES256",
  use: "sig",
};

const b64u = (v) =>
  Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString(
    "base64url",
  );
const now = () => Math.floor(Date.now() / 1000);

/* ── People, sessions, links ─────────────────────────────────────────────────── */
const users = new Map(); // email -> user
function addUser(
  email,
  { staff, factor, name, role = "staff", policy = null, confirmed = true },
) {
  const id = randomUUID();
  const user = {
    id,
    email,
    password: STAFF_PHRASE,
    staff,
    name,
    role,
    factors: [],
    policy,
    confirmed,
    banned: false,
  };
  if (factor)
    user.factors.push({
      id: randomUUID(),
      status: "verified",
      friendly_name: "phone",
    });
  users.set(email, user);
  return user;
}
addUser("staff@example.test", {
  staff: true,
  factor: true,
  name: "Staff One",
  role: "owner",
});
addUser("helper@example.test", {
  staff: true,
  factor: true,
  name: "Helper Two",
});
addUser("outsider@example.test", { staff: false, factor: true, name: null });
addUser("leaky@example.test", {
  staff: true,
  factor: true,
  name: "Leaky Test",
});
addUser("down@example.test", { staff: true, factor: true, name: "Down Test" });
addUser("empty@example.test", {
  staff: true,
  factor: true,
  name: "Empty Test",
});
const byId = (id) => [...users.values()].find((u) => u.id === id);

const sessions = new Map(); // session id -> { userId, aal, since, codeAt }
const refreshTokens = new Map(); // refresh token -> session id
const links = new Map(); // token_hash -> { email, type, used }

function issue(user, sessionId, aal, url, { codeChecked = false } = {}) {
  // The sign-in time stays with the session (a refresh or the second factor keeps it).
  // old-*: a full sign-in (password and code) that started more than 8 hours ago.
  const before = sessions.get(sessionId);
  const since =
    /^old-/.test(user.email) && aal === "aal2"
      ? now() - 8 * 3600 - 60
      : (before?.since ?? now());
  // The last code check: now when this call checks one, else what the session had.
  // stale-*: the sign-in's own check is dated 10 minutes back (a later check is now).
  let codeAt = before?.codeAt ?? null;
  if (codeChecked)
    codeAt =
      /^stale-/.test(user.email) && before?.aal !== "aal2"
        ? now() - 600
        : now();
  sessions.set(sessionId, {
    userId: user.id,
    aal,
    since,
    codeAt,
    synced: before?.synced ?? false,
  });
  // The database's copy: is_staff_mfa() checks that the session exists and its age.
  quietly(async (pg) => {
    await pg.query(
      `insert into auth.sessions (id, user_id, created_at) values ($1, $2, to_timestamp($3))
       on conflict (id) do update set created_at = excluded.created_at`,
      [sessionId, user.id, since],
    );
    const session = sessions.get(sessionId);
    if (session) session.synced = true;
  });
  const iat = now();
  const payload = {
    aud: "authenticated",
    exp: iat + 3600,
    iat,
    iss: `${url.origin}/auth/v1`,
    sub: user.id,
    email: user.email,
    phone: "",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    role: "authenticated",
    aal,
    amr:
      aal === "aal2"
        ? [
            { method: "totp", timestamp: codeAt ?? iat },
            { method: "password", timestamp: since },
          ]
        : [{ method: "password", timestamp: since }],
    session_id: sessionId,
    is_anonymous: false,
  };
  const head = b64u({ alg: "ES256", typ: "JWT", kid: KID });
  const body = b64u(payload);
  const signature = sign("sha256", Buffer.from(`${head}.${body}`), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  const refresh = randomUUID();
  refreshTokens.set(refresh, sessionId);
  return {
    access_token: `${head}.${body}.${signature}`,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: iat + 3600,
    refresh_token: refresh,
    user: publicUser(user),
  };
}

function publicUser(user) {
  const t = new Date().toISOString();
  return {
    id: user.id,
    aud: "authenticated",
    role: "authenticated",
    email: user.email,
    email_confirmed_at: user.confirmed ? t : null,
    confirmed_at: user.confirmed ? t : null,
    invited_at: user.confirmed ? null : t,
    phone: "",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: t,
    updated_at: t,
    is_anonymous: false,
    factors: user.factors.map((f) => ({
      id: f.id,
      friendly_name: f.friendly_name,
      factor_type: "totp",
      status: f.status,
      created_at: t,
      updated_at: t,
    })),
  };
}

/**
 * The bearer token's claims, if it is one of ours and its session still exists (Auth).
 * `tokenOnly`: as the Data API does, the token alone (signature and expiry); whether its
 * session still exists is the database's question (is_staff_mfa()), as on Supabase.
 */
function caller(headers, { tokenOnly = false } = {}) {
  const auth = headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    const session = sessions.get(claims.session_id);
    const user = byId(claims.sub);
    if ((!session && !tokenOnly) || !user || claims.exp < now()) return null;
    return { claims, user, session };
  } catch {
    return null;
  }
}

/** The secret key's calls (the Auth admin API): the key in `apikey` or as the bearer. */
function secretKeyCall(headers) {
  const bearer = (headers.get("authorization") ?? "").replace(
    /^Bearer\s+/i,
    "",
  );
  return headers.get("apikey") === SECRET_KEY || bearer === SECRET_KEY;
}

/* ── The database: seed and calls ───────────────────────────────────────────── */
const STATUSES = ["new", "contacted", "booked", "closed", "spam"];
const leads = Array.from({ length: 30 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  created_at: new Date(
    Date.UTC(2026, 11, 9, 15, 0) - i * 3_600_000,
  ).toISOString(),
  form: ["contact", "home", "callback"][i % 3],
  first_name:
    i === 1 ? '=HYPERLINK("http://evil.test","Click")' : `Lead${i + 1}`,
  last_name: i % 3 === 0 ? `Person${i + 1}` : null,
  company: i % 4 === 0 ? `Company ${i + 1}, LLC` : null,
  // Lead30, the oldest, wrote from Lead1's address too: Lead1 has "contacted us before" (Stage 3).
  email:
    i === 29
      ? "LEAD1@example.test "
      : i % 3 === 2
        ? null
        : `lead${i + 1}@example.test`,
  phone:
    i === 1 ? "+1 214 555 0102" : `214-555-01${String(i).padStart(2, "0")}`,
  preferred_contact: i % 3 === 2 ? null : "Email",
  industry: i % 3 === 0 ? "Restaurants" : null,
  service: "Tax Preparation",
  best_time: i % 3 === 2 ? "Morning" : null,
  heard_from: null,
  wants_updates: i % 2 === 0,
  message:
    i % 3 === 2 ? null : `Hello, "question" number ${i + 1}.\nSecond line.`,
  status: i < 18 ? "new" : STATUSES[i % 5],
}));
/*
 * Stage 4: twelve spare leads only the delete tests use (Spare1 to Spare12, three for each
 * browser and width). Received between Lead20 and Lead21, so the first page (Lead1 to
 * Lead20), the oldest (Lead30) and every other test's leads are the same with or without
 * them, before and after they are deleted.
 */
for (let j = 1; j <= 12; j++) {
  leads.push({
    ...leads[0],
    id: `00000000-0000-4000-8000-${String(100 + j).padStart(12, "0")}`,
    created_at: new Date(
      Date.UTC(2026, 11, 9, 15, 0) - 19.5 * 3_600_000 - j * 60_000,
    ).toISOString(),
    form: ["contact", "home", "callback"][j % 3],
    first_name: `Spare${j}`,
    last_name: null,
    company: null,
    email: `spare${j}@example.test`,
    phone: `214-555-02${String(j).padStart(2, "0")}`,
    message: `Spare lead ${j}.`,
    status: "new",
  });
}
const LEAD_COLUMNS = Object.keys(leads[0]);

/*
 * The Dashboard's history (its redesign): 200 older leads, received from Dec 7 2026 (this
 * week, before Lead30) back to January 2026, in every status, form, service and "how they
 * heard" answer (some not given), so every chart has data at 30 days, 90 days and 12
 * months. Some are given to a person, some have a follow-up date that has passed, and the
 * leads of this week and last week have a first contact logged. All of them are older than
 * Lead30, so the first page of the list (Lead1 to Lead20) is the same as before; the oldest
 * is HISTORY_OLDEST. Their names, addresses and phones match no other test's search
 * (no "Lead", "Spare" or "lead1@"). empty@example.test still sees none of them.
 */
const FIRST = [
  "Amina",
  "Omar",
  "Grace",
  "Daniel",
  "Priya",
  "Carlos",
  "Fatima",
  "James",
  "Mei",
  "Yusuf",
];
const LAST = [
  "Rahman",
  "Nguyen",
  "Patel",
  "Garcia",
  "Khan",
  "Johnson",
  "Ali",
  "Lopez",
  "Chen",
  "Ortiz",
  "Hassan",
];
const SERVICES = [
  "Accounting & Bookkeeping",
  "Tax Services",
  "Payroll Services",
  "IRS Problem",
  "Business Formation & Consulting",
  "Other",
];
const HEARD = ["Google", "Friend / Referral", "Facebook", "Community", "Other"];
const HISTORY_STATUS = [
  "closed",
  "contacted",
  "booked",
  "closed",
  "spam",
  "closed",
  "booked",
  "contacted",
  "closed",
];
const OUTCOMES = ["client", "not_fit", "client", "no_reply"];
const HOUR = 3_600_000;
const historyStart = Date.UTC(2026, 11, 7, 14, 0); // Mon Dec 7 2026, 8:00 Central
const history = Array.from({ length: 200 }, (_, k) => {
  const at =
    historyStart - (k < 3 ? k * 3 : 9 + (k - 3) * 40 + (k % 5) * 3) * HOUR;
  const status =
    k % 23 === 5 ? "new" : HISTORY_STATUS[k % HISTORY_STATUS.length];
  const open = !["closed", "spam"].includes(status);
  const first = FIRST[k % FIRST.length];
  const last = LAST[(k * 7) % LAST.length];
  return {
    id: `00000000-0000-4000-9000-${String(k + 1).padStart(12, "0")}`,
    created_at: new Date(at).toISOString(),
    form: ["contact", "home", "contact", "callback", "home"][k % 5],
    first_name: first,
    last_name: last,
    email: `${first.toLowerCase()}.${last.toLowerCase()}.${k + 1}@example.test`,
    phone: `972-555-${String(1000 + k)}`,
    preferred_contact: k % 2 === 0 ? "Email" : "Phone",
    service:
      k % 13 === 7 ? null : SERVICES[[0, 1, 1, 2, 3, 1, 4, 0, 5, 1][k % 10]],
    heard_from: k % 7 === 3 ? null : HEARD[[0, 1, 0, 2, 3, 0, 1, 4][k % 8]],
    wants_updates: k % 3 === 0,
    message: `A question about ${k % 2 === 0 ? "our books" : "this year's return"}.`,
    status,
    outcome: status === "closed" ? OUTCOMES[k % OUTCOMES.length] : null,
    closed_at:
      status === "closed"
        ? new Date(at + (48 + (k % 5) * 24) * HOUR).toISOString()
        : null,
    // staff@ (the owner) and helper@ take turns; every fifth open lead is given to nobody.
    assigned:
      open && k % 5 !== 4
        ? k % 2 === 0
          ? "staff@example.test"
          : "helper@example.test"
        : null,
    follow_up_on:
      open && k % 3 === 0
        ? new Date(at + 7 * 24 * HOUR).toISOString().slice(0, 10)
        : null,
  };
});
export const HISTORY_OLDEST = `${history.at(-1).first_name} ${history.at(-1).last_name}`;
const HISTORY_COLUMNS = Object.keys(history[0]).filter((c) => c !== "assigned");
/** First contact: the leads of this week and last week (from Nov 30), some hours after they came in. */
const CONTACT_KINDS = ["spoke", "emailed", "voicemail", "no_answer"];
const historyNotes = history
  .filter(
    (l, k) =>
      Date.parse(l.created_at) >= Date.UTC(2026, 10, 30, 6) && k % 4 !== 3,
  )
  .map((l, j) => ({
    lead_id: l.id,
    at: new Date(
      Date.parse(l.created_at) + (2 + (j % 6) * 5) * HOUR,
    ).toISOString(),
    kind: CONTACT_KINDS[j % CONTACT_KINDS.length],
    author: j % 2 === 0 ? "staff@example.test" : "helper@example.test",
  }));

/**
 * The 42 leads (30 and the spares) and the 200 older ones every e2e run starts with
 * (inserted as the table owner, like a form would), with their first contacts.
 */
async function seed(pg) {
  // The people first: the history's leads and notes are given to staff@ and helper@.
  await syncPeople(pg);
  for (const lead of leads) {
    await pg.query(
      `insert into public.leads (${LEAD_COLUMNS.join(", ")}) values (${LEAD_COLUMNS.map((_, i) => `$${i + 1}`).join(", ")})`,
      LEAD_COLUMNS.map((c) => lead[c]),
    );
  }
  const idOf = (email) => (email ? users.get(email).id : null);
  for (const lead of history) {
    await pg.query(
      `insert into public.leads (${HISTORY_COLUMNS.join(", ")}, assigned_to)
       values (${HISTORY_COLUMNS.map((_, i) => `$${i + 1}`).join(", ")}, $${HISTORY_COLUMNS.length + 1})`,
      [...HISTORY_COLUMNS.map((c) => lead[c]), idOf(lead.assigned)],
    );
  }
  for (const note of historyNotes) {
    await pg.query(
      "insert into public.lead_notes (lead_id, at, kind, author_id) values ($1, $2, $3, $4)",
      [note.lead_id, note.at, note.kind, idOf(note.author)],
    );
  }
  await pg.exec(VISIT_COUNTS);
  // Stage 8: the daily job's token, as the owner stores it (its SHA-256 only). The e2e
  // server gets the stand-in token from tests/e2e/form-env.ts (STUB_JOB_TOKEN); the app
  // never reads it: only the tests send it, as Vercel's cron call would.
  if (process.env.STUB_JOB_TOKEN) {
    await pg.query(
      "insert into private.job_token (token_hash) values (sha256(convert_to($1, 'UTF8')))",
      [process.env.STUB_JOB_TOKEN],
    );
  }
}

/**
 * Stand-in visit counts for the Visitors page (Stage 6): the last 330 days in Central
 * time (35 before the Dashboard's redesign), six pages and sources, numbers from a fixed pattern. Counts only, as the real
 * table holds. The last 7 days: 161 visits, 144 people, 366 page views (tests/e2e/admin-visitors.spec.ts).
 * Admin v3: the same days split by country (visits_country_daily): a fixed share each for
 * US, CA, BD, GB and IN, the rest Unknown (ZZ), so every day's countries add up to its
 * views and people; a few leads for US and BD. Counts only, as the real table holds.
 */
const VISIT_COUNTS = `
  insert into public.visits_daily (day, path, source, views, entries)
  select (now() at time zone 'America/Chicago')::date - g, p.path, p.source,
         p.base + (g * 7 + p.k) % 9, least(p.base + (g * 7 + p.k) % 9, p.entries + (g * 3 + p.k) % 4)
  from generate_series(0, 329) g
  cross join (values ('/', 'google', 12, 6, 1), ('/services/tax', 'google', 8, 4, 2), ('/contact', 'direct', 4, 1, 3),
                     ('/about', 'facebook', 3, 2, 4), ('/services/payroll', 'bing', 2, 1, 5), ('other', 'other-site', 1, 1, 6))
       as p(path, source, base, entries, k);
  insert into public.visit_days (day, people)
  select (now() at time zone 'America/Chicago')::date - g, 15 + (g * 5) % 11 from generate_series(0, 329) g;
  insert into public.visits_country_daily (day, country, views, entries, people, leads)
  with d as (
    select v.day, sum(v.views)::bigint as views, sum(v.entries)::bigint as entries, (select p.people from public.visit_days p where p.day = v.day) as people,
           (now() at time zone 'America/Chicago')::date - v.day as g
    from public.visits_daily v group by v.day
  ), s(country, share) as (values ('US', 70), ('CA', 12), ('BD', 6), ('GB', 4), ('IN', 3)),
  split as (
    select d.day, s.country, d.views * s.share / 100 as views, d.entries * s.share / 100 as entries,
           d.people * s.share / 100 as people,
           case when s.country = 'US' and d.g % 4 = 0 then 1 when s.country = 'BD' and d.g % 9 = 0 then 1 else 0 end as leads
    from d cross join s
  )
  select day, country, views, entries, people, leads from split
  union all
  select d.day, 'ZZ', d.views - x.views, least(d.entries - x.entries, d.views - x.views), d.people - x.people, 0
  from d join (select day, sum(views)::bigint as views, sum(entries)::bigint as entries, sum(people)::bigint as people from split group by day) x using (day);
`;

/** Copies every person not yet in the database (auth.users, and public.staff for staff). */
const synced = new Set();
async function syncPeople(pg) {
  for (const user of users.values()) {
    if (synced.has(user.id)) continue;
    await pg.query(
      `insert into auth.users (id, email, email_confirmed_at)
       values ($1, $2, case when $3 then now() end) on conflict (id) do nothing`,
      [user.id, user.email, user.confirmed],
    );
    if (user.staff) {
      await pg.query(
        "insert into public.staff (user_id, full_name, role) values ($1, $2, $3) on conflict (user_id) do nothing",
        [user.id, user.name, user.role],
      );
    }
    // Authenticators a person starts with: copied without the Auth trigger's log row
    // (they were set up before the test, not during it).
    const verified = user.factors.filter((f) => f.status === "verified");
    if (verified.length) {
      await pg.exec("set session_replication_role = replica");
      try {
        for (const f of verified) await insertFactor(pg, user, f);
      } finally {
        await pg.exec("set session_replication_role = origin");
      }
    }
    synced.add(user.id);
  }
}

const insertFactor = (pg, user, f) =>
  pg.query(
    `insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
     values ($1, $2, $3, 'totp', 'verified', now(), now()) on conflict (id) do nothing`,
    [f.id, user.id, f.friendly_name ?? null],
  );

/**
 * After a team_* call: authenticators and sessions the database removed (team_remove,
 * team_reset_mfa) are gone here too, so Auth answers as Supabase would afterwards.
 */
async function pullBack(pg) {
  const factors = new Set(
    (await pg.query("select id from auth.mfa_factors")).rows.map((r) => r.id),
  );
  for (const user of users.values()) {
    user.factors = user.factors.filter(
      (f) => f.status !== "verified" || factors.has(f.id),
    );
  }
  const alive = new Set(
    (await pg.query("select id from auth.sessions")).rows.map((r) => r.id),
  );
  for (const [id, session] of sessions) {
    if (session.synced && !alive.has(id)) sessions.delete(id);
  }
}

/** The firm's rule for this call only (no log row: the settings trigger is not run). */
async function setPolicy(pg, policy) {
  await pg.exec("set local session_replication_role = replica");
  await pg.query("update public.firm_settings set mfa_policy = $1", [policy]);
  await pg.exec("set local session_replication_role = origin");
}

/** The retention rule for this call only (no log row: the settings trigger is not run). */
async function setRetention(pg, { months, changedOn }) {
  await pg.exec("set local session_replication_role = replica");
  await pg.query(
    "update public.firm_settings set retention_months = $1, retention_changed_on = $2",
    [months, changedOn],
  );
  await pg.exec("set local session_replication_role = origin");
}

/** A statement for the database, after the people are in it, in order with every other call. */
const db = (fn) =>
  enqueue(seed, async (pg) => {
    await syncPeople(pg);
    await fn(pg);
  });

/**
 * A write that the Auth answer does not wait for (the session row). A failure is
 * printed in the server log, and the test that depends on it fails on is_staff_mfa,
 * instead of an unhandled rejection stopping the e2e server.
 */
function quietly(fn) {
  db(fn).catch((err) =>
    console.error(`[stub-db] session write failed (${err?.code ?? "error"})`),
  );
}

/** Starts the database and copies the people into it (see outside-services.mjs). */
export const warmUpDatabase = () => db(async () => {});

async function rpc(fn, args, who) {
  // No valid token: the call runs as anon, as PostgREST runs it (every admin function
  // has execute revoked from anon, so the database itself refuses: 401).
  if (!who) return dbRpc(seed, fn, args, null);
  // The leads list's function (admin_leads; Phase 5's admin_list_leads was dropped in Stage 8),
  // and the Dashboard's (Stage 7), where sign-in now lands.
  if (
    ["admin_leads", "admin_dashboard"].includes(fn) &&
    who.user.email === "down@example.test"
  ) {
    return [503, { code: "PGRST002", message: "stub: database unavailable" }];
  }
  await db(async () => {});
  // leaky: the database "forgets" its rules: it is told the session passed the second
  // factor. The app must still refuse, because the token itself says aal1.
  const claims =
    who.user.email === "leaky@example.test"
      ? { ...who.claims, aal: "aal2" }
      : who.claims;
  // empty: the database has no leads for this person (launch day); nothing is kept.
  const options =
    who.user.email === "empty@example.test"
      ? { rollback: true, before: (pg) => pg.exec("DELETE FROM public.leads") }
      : {};
  // Stage 5: this person's own firm rule, set for the call and put back after it; a
  // change they made (settings_set_mfa_policy, logged by its trigger) is kept as theirs.
  const user = who.user;
  if (user.policy) {
    options.before = (pg) => setPolicy(pg, user.policy);
    options.after = async (pg) => {
      user.policy = (
        await pg.query("select mfa_policy from public.firm_settings")
      ).rows[0].mfa_policy;
      await setPolicy(pg, "required");
    };
  }
  // After v2 (P4): this person's own retention rule, the same way; off again for everyone else.
  if (user.retention) {
    const [before, after] = [options.before, options.after];
    options.before = async (pg) => {
      await before?.(pg);
      await setRetention(pg, user.retention);
    };
    options.after = async (pg) => {
      const [row] = (
        await pg.query(
          "select retention_months, retention_changed_on::text as changed from public.firm_settings",
        )
      ).rows;
      user.retention = { months: row.retention_months, changedOn: row.changed };
      await setRetention(pg, { months: null, changedOn: null });
      await after?.(pg);
    };
  }
  const result = await dbRpc(seed, fn, args, claims, options);
  if (fn.startsWith("team_")) await db(pullBack);
  return result;
}

/* ── Stage 5: people created on first sign-in, the Auth admin API ──────────────── */
function newStage5Person(email) {
  const m =
    /^(opt|optf|optown|policy|team|mate|asg|ret)-[a-z0-9-]+@example\.test$/.exec(
      email,
    );
  if (!m) return null;
  return {
    opt: () =>
      addUser(email, {
        staff: true,
        factor: false,
        name: "Optional Staff",
        policy: "optional",
      }),
    optf: () =>
      addUser(email, {
        staff: true,
        factor: true,
        name: "Optional Factor",
        policy: "optional",
      }),
    optown: () =>
      addUser(email, {
        staff: true,
        factor: false,
        name: "Optional Owner",
        role: "owner",
        policy: "optional",
      }),
    policy: () =>
      addUser(email, {
        staff: true,
        factor: true,
        name: "Policy Owner",
        role: "owner",
        policy: "required",
      }),
    team: () =>
      addUser(email, {
        staff: true,
        factor: true,
        name: "Team Owner",
        role: "owner",
      }),
    mate: () =>
      addUser(email, { staff: true, factor: true, name: "Team Mate" }),
    // After v2 (P3): someone to give leads to, with a name of their own per browser and
    // width (the assignment email's 10-minute limit is per person).
    asg: () =>
      addUser(email, {
        staff: true,
        factor: true,
        name: `Assignee ${email.slice(4, email.indexOf("@"))}`,
      }),
    // After v2 (P4): an owner with a retention rule of their own (off to begin with), so
    // the four browsers and widths never share the firm's one setting.
    ret: () =>
      Object.assign(
        addUser(email, {
          staff: true,
          factor: true,
          name: "Retention Owner",
          role: "owner",
        }),
        {
          retention: { months: null, changedOn: null },
        },
      ),
  }[m[1]]();
}

/** A sign-in that worked: the database's last sign-in (the Team page shows it, 6.5). */
function signedInNow(user) {
  quietly((pg) =>
    pg.query(
      "update auth.users set last_sign_in_at = now(), email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1",
      [user.id],
    ),
  );
}

function adminRoute(method, path, body, record) {
  if (method === "POST" && path === "/invite") {
    const email = String(body.email ?? "").toLowerCase();
    record({ email, aal: null, admin: "invite" });
    if (/^noinvite-/.test(email))
      return authError(
        500,
        "unexpected_failure",
        "stub: the email could not be sent",
      );
    let user = users.get(email);
    // Supabase: an address that accepted already cannot be invited (422); one that did not
    // gets the invitation again.
    if (user?.confirmed)
      return authError(
        422,
        "email_exists",
        "A user with this email address has already been registered",
      );
    user ??= addUser(email, {
      staff: false,
      factor: false,
      name: null,
      confirmed: false,
    });
    const tokenHash = `invt_${randomUUID().replaceAll("-", "")}`;
    links.set(tokenHash, { email, type: "invite", used: false });
    record({
      kind: "auth-email",
      type: "invite",
      email,
      token_hash: tokenHash,
    });
    return [200, publicUser(user)];
  }
  const m = /^\/admin\/users\/([0-9a-f-]{36})$/.exec(path);
  if (method === "PUT" && m) {
    const user = byId(m[1]);
    record({
      email: user?.email ?? null,
      aal: null,
      admin: "update-user",
      ban: body.ban_duration ?? null,
    });
    if (!user) return authError(404, "user_not_found", "User not found");
    if (/^noban-/.test(user.email))
      return authError(
        500,
        "unexpected_failure",
        "stub: the change did not work",
      );
    if (typeof body.ban_duration === "string") {
      user.banned = body.ban_duration !== "none";
      quietly((pg) =>
        pg.query(
          "update auth.users set banned_until = case when $2 then now() + interval '100 years' end where id = $1",
          [user.id, user.banned],
        ),
      );
    }
    return [200, publicUser(user)];
  }
  return authError(404, "not_found", `stub: admin ${method} ${path}`);
}

/* ── HTTP ────────────────────────────────────────────────────────────────────── */
const authError = (status, code, msg = code) => [
  status,
  { code, msg, error_code: code, message: msg },
];

function strong(password) {
  return (
    password.length >= 12 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function authRoute(method, path, query, body, headers, url, record) {
  const captchaOk = body?.gotrue_meta_security?.captcha_token === DUMMY_TOKEN;

  if (method === "GET" && path === "/.well-known/jwks.json")
    return [200, { keys: [JWK] }];

  if (
    method === "POST" &&
    path === "/token" &&
    query.get("grant_type") === "password"
  ) {
    const email = String(body.email ?? "").toLowerCase();
    record({ email, aal: null });
    if (!captchaOk)
      return authError(
        400,
        "captcha_failed",
        "captcha protection: request disallowed",
      );
    if (email === "ratelimited@example.test")
      return authError(
        429,
        "over_request_rate_limit",
        "Request rate limit reached",
      );
    let user = users.get(email);
    if (!user && /^enrol-[a-z0-9-]+@example\.test$/.test(email))
      user = addUser(email, { staff: true, factor: false, name: "New Staff" });
    if (!user && /^old-[a-z0-9-]+@example\.test$/.test(email))
      user = addUser(email, { staff: true, factor: true, name: "Old Session" });
    if (!user && /^stale-[a-z0-9-]+@example\.test$/.test(email))
      user = addUser(email, {
        staff: true,
        factor: true,
        name: "Stale Owner",
        role: "owner",
      });
    user ??= newStage5Person(email);
    if (!user || user.password !== body.password)
      return authError(400, "invalid_credentials", "Invalid login credentials");
    if (user.banned) return authError(400, "user_banned", "User is banned");
    signedInNow(user);
    return [200, issue(user, randomUUID(), "aal1", url)];
  }

  if (
    method === "POST" &&
    path === "/token" &&
    query.get("grant_type") === "refresh_token"
  ) {
    const sid = refreshTokens.get(body.refresh_token);
    refreshTokens.delete(body.refresh_token);
    const session = sid && sessions.get(sid);
    if (!session)
      return authError(400, "refresh_token_not_found", "Invalid Refresh Token");
    if (byId(session.userId).banned)
      return authError(400, "user_banned", "User is banned");
    return [200, issue(byId(session.userId), sid, session.aal, url)];
  }

  if (method === "POST" && path === "/recover") {
    const email = String(body.email ?? "").toLowerCase();
    record({ email, aal: null });
    if (!captchaOk) return authError(400, "captcha_failed");
    if (!users.has(email) && /^reset-[a-z0-9-]+@example\.test$/.test(email)) {
      addUser(email, { staff: true, factor: true, name: "Reset Staff" });
    }
    if (users.has(email)) {
      const tokenHash = `rec_${randomUUID().replaceAll("-", "")}`;
      links.set(tokenHash, { email, type: "recovery", used: false });
      record({
        kind: "auth-email",
        type: "recovery",
        email,
        token_hash: tokenHash,
      });
    }
    return [200, {}];
  }

  if (method === "POST" && path === "/verify") {
    const tokenHash = String(body.token_hash ?? "");
    record({ email: null, aal: null, type: body.type, token_hash: tokenHash });
    let link = links.get(tokenHash);
    const invite = /^inv_([a-z0-9-]+)_[A-Za-z0-9-]{4,}$/.exec(tokenHash);
    if (!link && invite && body.type === "invite") {
      link = {
        email: `${invite[1]}@example.test`,
        type: "invite",
        used: false,
      };
      links.set(tokenHash, link);
    }
    if (!link || link.used || link.type !== body.type)
      return authError(
        403,
        "otp_expired",
        "Email link is invalid or has expired",
      );
    link.used = true;
    let user = users.get(link.email);
    if (!user)
      user = addUser(link.email, {
        staff: true,
        factor: false,
        name: "Invited Staff",
      });
    if (user.banned) return authError(400, "user_banned", "User is banned");
    if (link.type === "invite") user.password = randomUUID(); // not usable until set
    // Accepting the link confirms the address and signs the person in (Supabase does both).
    user.confirmed = true;
    signedInNow(user);
    return [200, issue(user, randomUUID(), "aal1", url)];
  }

  // The Auth admin API: only the secret key (D). Nothing else in the app has it.
  if (path === "/invite" || path.startsWith("/admin/")) {
    if (!secretKeyCall(headers))
      return authError(
        401,
        "no_authorization",
        "This endpoint requires a valid key",
      );
    return adminRoute(method, path, body, record);
  }

  const who = caller(headers);
  if (!who) return authError(401, "bad_jwt", "invalid JWT");
  record({ email: who.user.email, aal: who.claims.aal });

  if (method === "GET" && path === "/user") return [200, publicUser(who.user)];

  if (method === "PUT" && path === "/user") {
    if (typeof body.password === "string") {
      if (
        who.user.factors.some((f) => f.status === "verified") &&
        who.claims.aal !== "aal2"
      ) {
        return authError(
          401,
          "insufficient_aal",
          "AAL2 session is required to update the password",
        );
      }
      if (!strong(body.password))
        return authError(
          422,
          "weak_password",
          "Password is known to be weak and easy to guess",
        );
      if (body.password === who.user.password)
        return authError(422, "same_password");
      who.user.password = body.password;
      // The database's copy changes too, so the Auth trigger logs password_changed (C2).
      // Never the password itself: a made-up hash.
      const user = who.user;
      quietly((pg) =>
        pg.query(
          "update auth.users set encrypted_password = $2 where id = $1",
          [user.id, `$stub$${randomUUID()}`],
        ),
      );
    }
    return [200, publicUser(who.user)];
  }

  if (method === "POST" && path === "/logout") {
    sessions.delete(who.claims.session_id);
    quietly((pg) =>
      pg.query("DELETE FROM auth.sessions WHERE id = $1", [
        who.claims.session_id,
      ]),
    );
    return [204, null];
  }

  if (method === "POST" && path === "/factors") {
    const factor = {
      id: randomUUID(),
      status: "unverified",
      friendly_name: body.friendly_name,
    };
    who.user.factors.push(factor);
    const secret = createHash("sha256")
      .update(factor.id)
      .digest("hex")
      .slice(0, 32)
      .toUpperCase()
      .replace(/[^A-Z2-7]/g, "A");
    return [
      200,
      {
        id: factor.id,
        type: "totp",
        friendly_name: factor.friendly_name,
        totp: {
          // Raw SVG, as the Auth server sends it; supabase-js turns it into a data URL. The
          // "#" colour checks that the page encodes it (a raw "#" would end the URL).
          qr_code:
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="white"/><rect x="2" y="2" width="6" height="6" fill="#000"/></svg>',
          secret,
          uri: `otpauth://totp/${encodeURIComponent(body.issuer ?? "stub")}:${who.user.email}?secret=${secret}`,
        },
      },
    ];
  }

  const factorMatch = /^\/factors\/([0-9a-f-]+)(\/challenge|\/verify)?$/.exec(
    path,
  );
  if (factorMatch) {
    const factor = who.user.factors.find((f) => f.id === factorMatch[1]);
    if (!factor) return authError(404, "mfa_factor_not_found");
    if (method === "DELETE" && !factorMatch[2]) {
      // As Supabase: removing a verified authenticator needs a session that passed it (aal2).
      if (factor.status === "verified" && who.claims.aal !== "aal2") {
        return authError(
          403,
          "insufficient_aal",
          "AAL2 required to unenroll verified factor",
        );
      }
      who.user.factors = who.user.factors.filter((f) => f !== factor);
      // The database's copy; the Auth trigger logs mfa_removed for a verified one.
      if (factor.status === "verified")
        quietly((pg) =>
          pg.query("delete from auth.mfa_factors where id = $1", [factor.id]),
        );
      return [200, { id: factor.id }];
    }
    if (method === "POST" && factorMatch[2] === "/challenge") {
      return [200, { id: randomUUID(), type: "totp", expires_at: now() + 300 }];
    }
    if (method === "POST" && factorMatch[2] === "/verify") {
      if (body.code === "999999")
        return authError(429, "over_request_rate_limit");
      if (body.code !== GOOD_CODE)
        return authError(
          422,
          "mfa_verification_failed",
          "Invalid TOTP code entered",
        );
      if (factor.status !== "verified") {
        factor.status = "verified";
        // A new authenticator: the database's copy, and the Auth trigger logs mfa_enrolled.
        const user = who.user;
        quietly((pg) => insertFactor(pg, user, factor));
      }
      return [
        200,
        issue(who.user, who.claims.session_id, "aal2", url, {
          codeChecked: true,
        }),
      ];
    }
  }
  return authError(404, "not_found", `stub: ${method} ${path}`);
}

/**
 * Answers a request to the stub Supabase URL, or returns null when it is not one of
 * the admin's (the caller handles the lead form's insert).
 */
export async function handleSupabaseAdmin(
  url,
  method,
  bodyText,
  headers,
  record,
) {
  const body = bodyText ? JSON.parse(bodyText) : {};
  let result = null;
  if (url.pathname.startsWith("/auth/v1/")) {
    const path = url.pathname.slice("/auth/v1".length);
    result = authRoute(
      method,
      path,
      url.searchParams,
      body,
      headers,
      url,
      (e) => record({ kind: "supabase-auth", path, ...e }),
    );
  } else if (method === "POST" && url.pathname.startsWith("/rest/v1/rpc/")) {
    const fn = url.pathname.slice("/rest/v1/rpc/".length);
    const who = caller(headers, { tokenOnly: true });
    record({
      kind: "supabase-rpc",
      fn,
      email: who?.user.email ?? null,
      aal: who?.claims.aal ?? null,
    });
    result = await rpc(fn, body, who);
  }
  if (!result) return null;
  const [status, payload] = result;
  record({ kind: "supabase-answer", path: url.pathname, status });
  return payload === null
    ? new Response(null, { status })
    : new Response(JSON.stringify(payload), {
        status,
        headers: { "content-type": "application/json" },
      });
}
