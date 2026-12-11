/**
 * The visit counter's part of the launch guard (src/lib/forms/launch-guard.ts): with
 * CONTENT_MODE=production and the firm's setting "on", the content gate refuses the
 * build unless VISIT_TOKEN is set and long enough (32 random bytes, base64url: 43
 * characters). Otherwise the live site would count nothing without saying so. No
 * `server-only` here: the gate imports it from Node. It reports the name only, never
 * the value, and never passes the value on.
 */
export function visitEnvProblems(env: Record<string, string | undefined>, counter: string): string[] {
  if (counter !== "on") return [];
  const token = env.VISIT_TOKEN?.trim() ?? "";
  if (!token) return ["VISIT_TOKEN is not set (visit counter is on)."];
  if (token.length < 43)
    return ["VISIT_TOKEN is too short (visit counter): use 32 random bytes (see the Stage 6 owner steps)."];
  return [];
}
