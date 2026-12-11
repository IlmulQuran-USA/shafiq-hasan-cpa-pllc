import "server-only";
import { createHmac } from "node:crypto";

/**
 * The day's value for one person (L8, docs/admin-v2-plan.md G3): a keyed SHA-256 of the
 * Central date, the address and the browser string, with the server's token as the
 * key. Only this value goes to the database, which salts it again with a random salt
 * kept for that day only, counts it once, and deletes it with the day. The address and
 * browser string are never sent or kept. No address: no value (the visit still counts).
 */
export function visitorValue(token: string, ip: string | null, userAgent: string, now = new Date()): string | null {
  if (!ip) return null;
  const day = now.toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  return createHmac("sha256", token).update(`${day}\n${ip}\n${userAgent}`).digest("hex");
}
