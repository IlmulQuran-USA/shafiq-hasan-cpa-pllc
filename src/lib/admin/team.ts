import type { MfaPolicy, Role } from "@/lib/admin/access";
import { isUuid } from "@/lib/admin/format";

/*
 * The Team page's data (docs/admin-v2-plan.md C8): public.team_list()'s answer, read
 * strictly, and the outcomes the page can report after a change. Shared by the page,
 * its dialogs and the team action.
 */

export type TeamRow = {
  userId: string;
  name: string;
  email: string;
  role: Role | null;
  addedAt: string | null;
  lastSignInAt: string | null;
  hasFactor: boolean;
  removed: boolean;
  accepted: boolean;
  banned: boolean;
};

export type Team = { rows: TeamRow[]; policy: MfaPolicy; me: string };

/** What the page says after a change (?done=…); the `_not_…` and `_blocked` ones are warnings. */
export const TEAM_DONE = [
  "invited",
  "added",
  "restored",
  "restored_invited",
  "restored_not_sent",
  "restored_blocked",
  "role",
  "removed",
  "removed_not_blocked",
  "withdrawn",
  "withdrawn_not_blocked",
  "resent",
  "reset",
] as const;
export type TeamDone = (typeof TEAM_DONE)[number];
export const isTeamDone = (v: unknown): v is TeamDone => TEAM_DONE.includes(v as TeamDone);
/** An outcome that needs the owner's attention: something is left to retry. */
export const isWarning = (d: TeamDone) => /_not_|_blocked$/.test(d);

const str = (v: unknown) => (typeof v === "string" ? v : null);
const bool = (v: unknown) => v === true;

/** The database's answer, or null when it is not the expected shape (the page then shows its error). */
export function parseTeam(answer: unknown): Team | null {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return null;
  const { rows, policy, me } = answer as Record<string, unknown>;
  if (!Array.isArray(rows) || (policy !== "required" && policy !== "optional") || !isUuid(me)) return null;
  const out: TeamRow[] = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") return null;
    const o = r as Record<string, unknown>;
    if (!isUuid(o.user_id) || typeof o.name !== "string") return null;
    out.push({
      userId: o.user_id,
      name: o.name,
      email: str(o.email) ?? "",
      role: o.role === "owner" || o.role === "staff" ? o.role : null,
      addedAt: str(o.added_at),
      lastSignInAt: str(o.last_sign_in_at),
      hasFactor: bool(o.has_factor),
      removed: bool(o.removed),
      accepted: bool(o.accepted),
      banned: bool(o.banned),
    });
  }
  return { rows: out, policy, me };
}
