import "server-only";
import { formEnv } from "./env";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Checks a Turnstile token with Cloudflare (server-side validation; the widget alone
 * protects nothing). Fails closed: no secret, no token, a network error, a timeout
 * or any answer other than `success: true` is a failure. Tokens are single-use and
 * valid for 300 seconds, so a retry needs a new token from the widget.
 */
export async function verifyTurnstile(token: string, ip: string | null): Promise<boolean> {
  const secret = formEnv().turnstileSecret;
  if (!secret || !token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch(SITEVERIFY, { method: "POST", body, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: unknown };
    return data.success === true;
  } catch {
    return false;
  }
}
