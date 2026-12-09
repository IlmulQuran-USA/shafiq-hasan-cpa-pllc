import "server-only";
import { formEnv } from "./env";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * The hostnames the lead forms are served on: the same list as the lead-form widget's
 * hostname list in Cloudflare (docs/08-SETUP.md). A constant on purpose, not a
 * variable: nothing at run time can widen it. Cloudflare's testing keys answer
 * "example.com", which is not on the list, so a testing key can never pass here; the
 * tests answer siteverify with their own stand-in (tests/e2e/stubs/outside-services.mjs).
 */
export const TURNSTILE_HOSTNAMES: readonly string[] = ["shafiqhasancpa.com", "www.shafiqhasancpa.com", "dev.shafiqhasancpa.com"];

/**
 * Checks a Turnstile token with Cloudflare (server-side validation; the widget alone
 * protects nothing). Fails closed: no secret, no token, a network error, a timeout
 * or any answer other than `success: true` is a failure. Cloudflare also says where
 * the token was made: the `hostname` must be one of ours and the `action` must be
 * this form's (docs/06-SECURITY.md → "Forms"). Tokens are single-use and valid for
 * 300 seconds, so a retry needs a new token from the widget.
 */
export async function verifyTurnstile(token: string, ip: string | null, action: string): Promise<boolean> {
  const secret = formEnv().turnstileSecret;
  if (!secret || !token || !action) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch(SITEVERIFY, { method: "POST", body, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: unknown; hostname?: unknown; action?: unknown };
    return (
      data.success === true &&
      typeof data.hostname === "string" &&
      TURNSTILE_HOSTNAMES.includes(data.hostname) &&
      data.action === action
    );
  } catch {
    return false;
  }
}
