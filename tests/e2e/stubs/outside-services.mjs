/**
 * Test-only stand-ins for the three outside services of the lead forms. Loaded into
 * the e2e server process with `NODE_OPTIONS=--import …` by playwright.config.ts, never
 * by the app: there is no switch in the app's code, so production cannot use it.
 *
 * It replaces `fetch` before Next.js starts, so the server's calls to Cloudflare
 * (siteverify), Resend (api.resend.com) and Supabase (the stub URL set in
 * playwright.config.ts) are answered here and never leave the machine. Any other
 * call to those services is refused, so a test can never send a real email or
 * write a real row.
 *
 * The staff admin's Supabase Auth and database functions are answered by
 * ./supabase-admin.mjs (same rules: test-only, never loaded by the app).
 *
 * Each email and each row is appended to $STUB_LOG (one JSON object per line) with
 * its name, form and column names only, so a test can check what was "sent" and "stored". A lead whose
 * name contains "Fail Both" makes Resend and Supabase both fail.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { handleSupabaseAdmin, warmUpDatabase } from "./supabase-admin.mjs";

// The stand-in's database (the real migrations on PGlite) takes several seconds to
// start. Started here, in the Next.js process only (not in npx, which launches it), and
// awaited: Next.js begins to listen only once it is ready, so no test waits for it.
if (/[\\/]next[\\/]dist[\\/]/.test(process.argv[1] ?? "")) await warmUpDatabase();

const realFetch = globalThis.fetch;
const LOG = process.env.STUB_LOG;
if (LOG) mkdirSync(path.dirname(LOG), { recursive: true });
const SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
/** Cloudflare's documented testing secret ("always passes") and its dummy token. */
const TEST_SECRET = "1x0000000000000000000000000000000AA";

/** The Idempotency-Keys Resend has seen, with the id of the email each one sent. */
const sentKeys = new Map();
let emails = 0;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const record = (entry) => LOG && appendFileSync(LOG, JSON.stringify({ at: Date.now(), ...entry }) + "\n");
// Where this server's entries start (the log may hold an earlier local run's): the
// daily job's test counts the emails of this run only.
if (/[\\/]next[\\/]dist[\\/]/.test(process.argv[1] ?? "")) record({ kind: "server-start" });

async function bodyText(input, init) {
  if (init?.body !== undefined) return typeof init.body === "string" ? init.body : new Response(init.body).text();
  return input instanceof Request ? input.clone().text() : "";
}

globalThis.fetch = async function stubbedFetch(input, init) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();

  if (url.hostname === "challenges.cloudflare.com" && url.pathname === "/turnstile/v0/siteverify") {
    // The browser stand-in (tests/e2e/helpers.ts) sends the dummy token with the widget's
    // action added. Answered as a real widget on the live site would answer it: the
    // site's hostname and that action. The bare dummy token is answered as Cloudflare's
    // testing keys answer it: hostname "example.com" and no action, which the site refuses.
    const form = new URLSearchParams(await bodyText(input, init));
    const token = /^XXXX\.DUMMY\.TOKEN\.XXXX(?:\.([A-Za-z0-9_-]{1,32}))?$/.exec(form.get("response") ?? "");
    if (form.get("secret") !== TEST_SECRET || !token) return json(200, { success: false, "error-codes": ["invalid-input-response"] });
    const answer = token[1] ? { hostname: "shafiqhasancpa.com", action: token[1] } : { hostname: "example.com" };
    return json(200, { success: true, challenge_ts: new Date().toISOString(), ...answer, "error-codes": [] });
  }

  if (url.hostname === "api.resend.com") {
    const email = JSON.parse(await bodyText(input, init));
    if (String(email.subject).includes("Fail Both")) return json(500, { name: "internal_server_error", message: "stub" });
    // As Resend does: a second send with the same Idempotency-Key (within 24 hours) gets
    // the first answer and sends nothing (the daily job's Monday email, Stage 8).
    const sent = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const key = sent.get("idempotency-key");
    if (key && sentKeys.has(key)) return json(200, { id: sentKeys.get(key) });
    const id = `stub-email-${++emails}`;
    if (key) sentKeys.set(key, id);
    const replyTo = email.reply_to ?? null;
    record({ kind: "email", subject: email.subject, replyTo, to: email.to, idempotencyKey: key });
    return json(200, { id });
  }

  if (SUPABASE && url.origin === new URL(SUPABASE).origin) {
    if (method === "POST" && url.pathname === "/rest/v1/leads") {
      const row = JSON.parse(await bodyText(input, init));
      const rows = Array.isArray(row) ? row : [row];
      const nameOf = (r) => [r.first_name, r.last_name].filter(Boolean).join(" ");
      if (rows.some((r) => nameOf(r).includes("Fail Both"))) return json(500, { code: "XX000", message: "stub" });
      for (const r of rows) record({ kind: "row", form: r.form, name: nameOf(r), keys: Object.keys(r).sort() });
      return new Response(null, { status: 201 });
    }
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const answer = await handleSupabaseAdmin(url, method, await bodyText(input, init), headers, record);
    if (answer) return answer;
    return json(404, { message: "stub: not handled" });
  }

  if (/(^|\.)resend\.com$|(^|\.)supabase\.(co|com|in)$|cloudflare\.com$/.test(url.hostname)) {
    throw new Error(`e2e stub: refused a real call to ${url.hostname}`);
  }
  return realFetch(input, init);
};
