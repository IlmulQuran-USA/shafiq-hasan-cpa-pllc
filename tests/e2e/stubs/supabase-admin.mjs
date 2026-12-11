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
const GOOD_CODE = "123456";
const DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const KID = "e2e-stub-key";
const JWK = { ...publicKey.export({ format: "jwk" }), kid: KID, alg: "ES256", use: "sig" };

const b64u = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const now = () => Math.floor(Date.now() / 1000);

/* ── People, sessions, links ─────────────────────────────────────────────────── */
const users = new Map(); // email -> user
function addUser(email, { staff, factor, name, role = "staff" }) {
  const id = randomUUID();
  const user = { id, email, password: STAFF_PHRASE, staff, name, role, factors: [] };
  if (factor) user.factors.push({ id: randomUUID(), status: "verified", friendly_name: "phone" });
  users.set(email, user);
  return user;
}
addUser("staff@example.test", { staff: true, factor: true, name: "Staff One", role: "owner" });
addUser("helper@example.test", { staff: true, factor: true, name: "Helper Two" });
addUser("outsider@example.test", { staff: false, factor: true, name: null });
addUser("leaky@example.test", { staff: true, factor: true, name: "Leaky Test" });
addUser("down@example.test", { staff: true, factor: true, name: "Down Test" });
addUser("empty@example.test", { staff: true, factor: true, name: "Empty Test" });
const byId = (id) => [...users.values()].find((u) => u.id === id);

const sessions = new Map(); // session id -> { userId, aal, since, codeAt }
const refreshTokens = new Map(); // refresh token -> session id
const links = new Map(); // token_hash -> { email, type, used }

function issue(user, sessionId, aal, url, { codeChecked = false } = {}) {
  // The sign-in time stays with the session (a refresh or the second factor keeps it).
  // old-*: a full sign-in (password and code) that started more than 8 hours ago.
  const before = sessions.get(sessionId);
  const since = /^old-/.test(user.email) && aal === "aal2" ? now() - 8 * 3600 - 60 : (before?.since ?? now());
  // The last code check: now when this call checks one, else what the session had.
  // stale-*: the sign-in's own check is dated 10 minutes back (a later check is now).
  let codeAt = before?.codeAt ?? null;
  if (codeChecked) codeAt = /^stale-/.test(user.email) && before?.aal !== "aal2" ? now() - 600 : now();
  sessions.set(sessionId, { userId: user.id, aal, since, codeAt });
  // The database's copy: is_staff_mfa() checks that the session exists and its age.
  quietly(async (pg) => {
    await pg.query(
      `insert into auth.sessions (id, user_id, created_at) values ($1, $2, to_timestamp($3))
       on conflict (id) do update set created_at = excluded.created_at`,
      [sessionId, user.id, since],
    );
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
    email_confirmed_at: t,
    confirmed_at: t,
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

/** The bearer token's claims, if it is one of ours and its session still exists. */
function caller(headers) {
  const auth = headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    const session = sessions.get(claims.session_id);
    const user = byId(claims.sub);
    if (!session || !user || claims.exp < now()) return null;
    return { claims, user, session };
  } catch {
    return null;
  }
}

/* ── The database: seed and calls ───────────────────────────────────────────── */
const STATUSES = ["new", "contacted", "booked", "closed", "spam"];
const leads = Array.from({ length: 30 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  created_at: new Date(Date.UTC(2026, 11, 9, 15, 0) - i * 3_600_000).toISOString(),
  form: ["contact", "home", "callback"][i % 3],
  first_name: i === 1 ? '=HYPERLINK("http://evil.test","Click")' : `Lead${i + 1}`,
  last_name: i % 3 === 0 ? `Person${i + 1}` : null,
  company: i % 4 === 0 ? `Company ${i + 1}, LLC` : null,
  // Lead30, the oldest, wrote from Lead1's address too: Lead1 has "contacted us before" (Stage 3).
  email: i === 29 ? "LEAD1@example.test " : i % 3 === 2 ? null : `lead${i + 1}@example.test`,
  phone: i === 1 ? "+1 214 555 0102" : `214-555-01${String(i).padStart(2, "0")}`,
  preferred_contact: i % 3 === 2 ? null : "Email",
  industry: i % 3 === 0 ? "Restaurants" : null,
  service: "Tax Preparation",
  best_time: i % 3 === 2 ? "Morning" : null,
  heard_from: null,
  wants_updates: i % 2 === 0,
  message: i % 3 === 2 ? null : `Hello, "question" number ${i + 1}.\nSecond line.`,
  status: i < 18 ? "new" : STATUSES[i % 5],
  staff_note: null,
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
    created_at: new Date(Date.UTC(2026, 11, 9, 15, 0) - 19.5 * 3_600_000 - j * 60_000).toISOString(),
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

/** The 42 leads (30 and the spares) every e2e run starts with (inserted as the table owner, like a form would). */
async function seed(pg) {
  for (const lead of leads) {
    await pg.query(
      `insert into public.leads (${LEAD_COLUMNS.join(", ")}) values (${LEAD_COLUMNS.map((_, i) => `$${i + 1}`).join(", ")})`,
      LEAD_COLUMNS.map((c) => lead[c]),
    );
  }
}

/** Copies every person not yet in the database (auth.users, and public.staff for staff). */
const synced = new Set();
async function syncPeople(pg) {
  for (const user of users.values()) {
    if (synced.has(user.id)) continue;
    await pg.query("insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing", [
      user.id,
      user.email,
    ]);
    if (user.staff) {
      await pg.query(
        "insert into public.staff (user_id, full_name, role) values ($1, $2, $3) on conflict (user_id) do nothing",
        [user.id, user.name, user.role],
      );
    }
    synced.add(user.id);
  }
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
  db(fn).catch((err) => console.error(`[stub-db] session write failed (${err?.code ?? "error"})`));
}

/** Starts the database and copies the people into it (see outside-services.mjs). */
export const warmUpDatabase = () => db(async () => {});

async function rpc(fn, args, who) {
  // No valid token: the call runs as anon, as PostgREST runs it (every admin function
  // has execute revoked from anon, so the database itself refuses: 401).
  if (!who) return dbRpc(seed, fn, args, null);
  // The leads list's function (Stage 3: admin_leads; admin_list_leads before it).
  if (["admin_leads", "admin_list_leads"].includes(fn) && who.user.email === "down@example.test") {
    return [503, { code: "PGRST002", message: "stub: database unavailable" }];
  }
  await db(async () => {});
  // leaky: the database "forgets" its rules: it is told the session passed the second
  // factor. The app must still refuse, because the token itself says aal1.
  const claims = who.user.email === "leaky@example.test" ? { ...who.claims, aal: "aal2" } : who.claims;
  // empty: the database has no leads for this person (launch day); nothing is kept.
  const options =
    who.user.email === "empty@example.test"
      ? { rollback: true, before: (pg) => pg.exec("DELETE FROM public.leads") }
      : {};
  return dbRpc(seed, fn, args, claims, options);
}

/* ── HTTP ────────────────────────────────────────────────────────────────────── */
const authError = (status, code, msg = code) => [status, { code, msg, error_code: code, message: msg }];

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

  if (method === "GET" && path === "/.well-known/jwks.json") return [200, { keys: [JWK] }];

  if (method === "POST" && path === "/token" && query.get("grant_type") === "password") {
    const email = String(body.email ?? "").toLowerCase();
    record({ email, aal: null });
    if (!captchaOk) return authError(400, "captcha_failed", "captcha protection: request disallowed");
    if (email === "ratelimited@example.test")
      return authError(429, "over_request_rate_limit", "Request rate limit reached");
    let user = users.get(email);
    if (!user && /^enrol-[a-z0-9-]+@example\.test$/.test(email))
      user = addUser(email, { staff: true, factor: false, name: "New Staff" });
    if (!user && /^old-[a-z0-9-]+@example\.test$/.test(email))
      user = addUser(email, { staff: true, factor: true, name: "Old Session" });
    if (!user && /^stale-[a-z0-9-]+@example\.test$/.test(email))
      user = addUser(email, { staff: true, factor: true, name: "Stale Owner", role: "owner" });
    if (!user || user.password !== body.password)
      return authError(400, "invalid_credentials", "Invalid login credentials");
    return [200, issue(user, randomUUID(), "aal1", url)];
  }

  if (method === "POST" && path === "/token" && query.get("grant_type") === "refresh_token") {
    const sid = refreshTokens.get(body.refresh_token);
    refreshTokens.delete(body.refresh_token);
    const session = sid && sessions.get(sid);
    if (!session) return authError(400, "refresh_token_not_found", "Invalid Refresh Token");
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
      record({ kind: "auth-email", type: "recovery", email, token_hash: tokenHash });
    }
    return [200, {}];
  }

  if (method === "POST" && path === "/verify") {
    const tokenHash = String(body.token_hash ?? "");
    record({ email: null, aal: null, type: body.type, token_hash: tokenHash });
    let link = links.get(tokenHash);
    const invite = /^inv_([a-z0-9-]+)_[A-Za-z0-9-]{4,}$/.exec(tokenHash);
    if (!link && invite && body.type === "invite") {
      link = { email: `${invite[1]}@example.test`, type: "invite", used: false };
      links.set(tokenHash, link);
    }
    if (!link || link.used || link.type !== body.type)
      return authError(403, "otp_expired", "Email link is invalid or has expired");
    link.used = true;
    let user = users.get(link.email);
    if (!user) user = addUser(link.email, { staff: true, factor: false, name: "Invited Staff" });
    if (link.type === "invite") user.password = randomUUID(); // not usable until set
    return [200, issue(user, randomUUID(), "aal1", url)];
  }

  const who = caller(headers);
  if (!who) return authError(401, "bad_jwt", "invalid JWT");
  record({ email: who.user.email, aal: who.claims.aal });

  if (method === "GET" && path === "/user") return [200, publicUser(who.user)];

  if (method === "PUT" && path === "/user") {
    if (typeof body.password === "string") {
      if (who.user.factors.some((f) => f.status === "verified") && who.claims.aal !== "aal2") {
        return authError(401, "insufficient_aal", "AAL2 session is required to update the password");
      }
      if (!strong(body.password))
        return authError(422, "weak_password", "Password is known to be weak and easy to guess");
      if (body.password === who.user.password) return authError(422, "same_password");
      who.user.password = body.password;
    }
    return [200, publicUser(who.user)];
  }

  if (method === "POST" && path === "/logout") {
    sessions.delete(who.claims.session_id);
    quietly((pg) => pg.query("DELETE FROM auth.sessions WHERE id = $1", [who.claims.session_id]));
    return [204, null];
  }

  if (method === "POST" && path === "/factors") {
    const factor = { id: randomUUID(), status: "unverified", friendly_name: body.friendly_name };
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

  const factorMatch = /^\/factors\/([0-9a-f-]+)(\/challenge|\/verify)?$/.exec(path);
  if (factorMatch) {
    const factor = who.user.factors.find((f) => f.id === factorMatch[1]);
    if (!factor) return authError(404, "mfa_factor_not_found");
    if (method === "DELETE" && !factorMatch[2]) {
      who.user.factors = who.user.factors.filter((f) => f !== factor);
      return [200, { id: factor.id }];
    }
    if (method === "POST" && factorMatch[2] === "/challenge") {
      return [200, { id: randomUUID(), type: "totp", expires_at: now() + 300 }];
    }
    if (method === "POST" && factorMatch[2] === "/verify") {
      if (body.code === "999999") return authError(429, "over_request_rate_limit");
      if (body.code !== GOOD_CODE) return authError(422, "mfa_verification_failed", "Invalid TOTP code entered");
      factor.status = "verified";
      return [200, issue(who.user, who.claims.session_id, "aal2", url, { codeChecked: true })];
    }
  }
  return authError(404, "not_found", `stub: ${method} ${path}`);
}

/**
 * Answers a request to the stub Supabase URL, or returns null when it is not one of
 * the admin's (the caller handles the lead form's insert).
 */
export async function handleSupabaseAdmin(url, method, bodyText, headers, record) {
  const body = bodyText ? JSON.parse(bodyText) : {};
  let result = null;
  if (url.pathname.startsWith("/auth/v1/")) {
    const path = url.pathname.slice("/auth/v1".length);
    result = authRoute(method, path, url.searchParams, body, headers, url, (e) =>
      record({ kind: "supabase-auth", path, ...e }),
    );
  } else if (method === "POST" && url.pathname.startsWith("/rest/v1/rpc/")) {
    const fn = url.pathname.slice("/rest/v1/rpc/".length);
    const who = caller(headers);
    record({ kind: "supabase-rpc", fn, email: who?.user.email ?? null, aal: who?.claims.aal ?? null });
    result = await rpc(fn, body, who);
  }
  if (!result) return null;
  const [status, payload] = result;
  record({ kind: "supabase-answer", path: url.pathname, status });
  return payload === null
    ? new Response(null, { status })
    : new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}
