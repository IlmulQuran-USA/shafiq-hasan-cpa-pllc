import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { formEnv } from "./env";
import type { Lead } from "./schema";

type LeadRow = Database["public"]["Tables"]["leads"]["Insert"];

const orNull = (v: string) => (v === "" ? null : v);

/**
 * The `leads` row for a lead (docs/05-DATABASE.md). The one-name forms (Home,
 * call-back) store the name in `first_name`, the table's one required name column.
 * The status is left to the table's default (`new`).
 */
export function leadRow(lead: Lead): LeadRow {
  switch (lead.form) {
    case "contact":
      return {
        form: lead.form,
        first_name: lead.first_name,
        last_name: lead.last_name,
        company: orNull(lead.company),
        email: lead.email,
        phone: lead.phone,
        preferred_contact: lead.preferred_contact,
        service: lead.service,
        industry: orNull(lead.industry),
        heard_from: orNull(lead.heard_about),
        wants_updates: lead.reminders,
        message: orNull(lead.message),
      };
    case "home":
      return {
        form: lead.form,
        first_name: lead.name,
        email: lead.email,
        phone: lead.phone,
        preferred_contact: lead.preferred_contact,
        service: lead.service,
        message: orNull(lead.message),
      };
    case "callback":
      return {
        form: lead.form,
        first_name: lead.name,
        phone: lead.phone,
        service: lead.service,
        best_time: orNull(lead.best_time),
      };
  }
}

export type StoreResult = { ok: true } | { ok: false; reason: string };

/**
 * Inserts the lead with the secret key (the only writer of `leads`; RLS gives the
 * public nothing). Never throws. The failure reason is the Postgres or HTTP code
 * only: Postgres error details can quote the row, so they are never logged.
 */
export async function storeLead(lead: Lead): Promise<StoreResult> {
  const env = formEnv();
  if (!env.supabaseUrl || !env.supabaseSecret) return { ok: false, reason: "db-not-configured" };
  try {
    const supabase = createClient<Database>(env.supabaseUrl, env.supabaseSecret, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      // A paused or slow project fails after 8 seconds instead of holding the visitor.
      db: { timeout: 8_000 },
    });
    const { error } = await supabase.from("leads").insert(leadRow(lead));
    if (error) return { ok: false, reason: `db:${String(error.code ?? "error").slice(0, 20)}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: `db-exception:${err instanceof Error ? err.name : "unknown"}` };
  }
}
