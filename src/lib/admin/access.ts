import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Who is asking, for every admin page, action and route handler (and, early, the
 * proxy). The same rule the database enforces in public.is_staff_mfa(): a verified
 * session at aal2 (password + authenticator code) and a row in `staff`. The database
 * also checks that the session still exists, so access ends at sign-out.
 *
 * - getClaims() verifies the access token's signature (locally with the project's
 *   asymmetric key, or with the Auth server). getSession() is never trusted here.
 * - is_staff_mfa runs in the database with the user's own token, so the answer is the
 *   database's, not a value from the cookie.
 */
export type Access =
  | { state: "signed-out" }
  | { state: "needs-mfa"; userId: string }
  | { state: "no-access"; userId: string }
  | { state: "staff"; userId: string };

export class AdminUnavailable extends Error {
  constructor(public readonly code: string) {
    super(`admin-unavailable:${code}`);
    this.name = "AdminUnavailable";
  }
}

export async function readAccess(supabase: SupabaseClient<Database>): Promise<Access> {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims || typeof claims.sub !== "string" || claims.sub === "") return { state: "signed-out" };
  const userId = claims.sub;
  if (claims.aal !== "aal2") return { state: "needs-mfa", userId };
  const { data: ok, error: dbError } = await supabase.rpc("is_staff_mfa");
  if (dbError) throw new AdminUnavailable(String(dbError.code ?? "rpc").slice(0, 20));
  return ok === true ? { state: "staff", userId } : { state: "no-access", userId };
}
