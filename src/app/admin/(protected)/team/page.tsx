import type { Metadata } from "next";
import { InviteDialog, RowActions } from "@/components/admin/team-dialogs";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { fill, formatWhen } from "@/lib/admin/format";
import { requireOwnerPage } from "@/lib/admin/guard";
import { isTeamDone, isWarning, parseTeam, type TeamRow } from "@/lib/admin/team";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.team.title };

const t = adminText.team;
const roles = adminText.header.roles;

/** A person's state in words: Active, Invitation sent, Removed, and whether sign-in is blocked. */
/** The person's state, each as a pill: [text, tone]. */
function status(r: TeamRow): [string, Tone][] {
  if (r.removed) return r.banned ? [[t.status.removed, "muted"]] : [[t.status.removed, "muted"], [t.status.not_blocked, "bad"]];
  if (r.banned) return [[t.status.blocked, "bad"]];
  return [r.accepted ? [t.status.active, "ok"] : [t.status.invited, "info"]];
}

type Tone = "ok" | "info" | "muted" | "bad";

/** Admin v3 C: a pill with a dot, the same as a lead's status (DESIGN.md section 14). */
function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`adm-status adm-pill-${tone}`}>{children}</span>;
}

/** Up to two letters for the circle beside a name: the first of the first and last word. */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = (w: string | undefined) => (w ? Array.from(w)[0] : "");
  return (first(words[0]) + (words.length > 1 ? first(words.at(-1)) : "")).toLocaleUpperCase("en-US");
}

/**
 * /admin/team, owners only (docs/admin-v2-plan.md C8, I; checklist 6.1 to 6.6): everyone
 * who can use the admin and everyone who could, with their role, authenticator, last
 * sign-in and state; per person the changes that apply; "Invite a person". team_list()
 * writes its own "viewed the team" row. A staff member gets the "not found" page.
 * Phones: each person is a card (the table's rows, labelled), as on the Audit log.
 */
export default async function TeamPage({ searchParams }: PageProps<"/admin/team">) {
  const { supabase, codeAt } = await requireOwnerPage();
  const params = await searchParams;
  const { data, error } = await supabase.rpc("team_list");
  if (error) throw new AdminUnavailable(rpcCode(error));
  const team = parseTeam(data);
  if (!team) throw new AdminUnavailable("team-shape");
  const done = isTeamDone(params.done) ? params.done : null;
  const members = team.rows.filter((r) => !r.removed);
  // L11: under the Optional rule, the people (current members) without an authenticator.
  const noFactor = team.policy === "optional" ? members.filter((r) => !r.hasFactor).length : 0;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-title">{t.title}</h1>
          <p className="adm-intro">{t.intro}</p>
        </div>
        <InviteDialog codeAt={codeAt} />
      </div>

      {done && (
        <p className={isWarning(done) ? "adm-done adm-done-warning" : "adm-done"} role="status">
          {t.done[done]}
        </p>
      )}
      {noFactor > 0 && (
        <p className="adm-done adm-done-warning">
          {noFactor === 1 ? t.no_factor_one : fill(t.no_factor_many, { n: noFactor })}
        </p>
      )}
      {members.length === 1 && team.rows.length === 1 && <p className="adm-empty adm-team-alone">{t.only_you}</p>}

      <div className="adm-panel adm-table-wrap">
        <table className="adm-table adm-team">
          <caption className="adm-sr">{t.list_label}</caption>
          <thead>
            <tr>
              <th scope="col">{t.columns.name}</th>
              <th scope="col">{t.columns.email}</th>
              <th scope="col">{t.columns.role}</th>
              <th scope="col">{t.columns.authenticator}</th>
              <th scope="col">{t.columns.last_sign_in}</th>
              <th scope="col">{t.columns.status}</th>
              <th scope="col">{t.columns.actions}</th>
            </tr>
          </thead>
          <tbody>
            {team.rows.map((r) => (
              <tr key={r.userId} data-removed={r.removed ? "" : undefined}>
                <th scope="row" data-label={t.columns.name}>
                  <span className="adm-team-name">
                    <span className="adm-avatar" aria-hidden="true">
                      {initials(r.name)}
                    </span>
                    <span>
                      {r.name}
                      {r.userId === team.me && <span className="adm-team-you"> ({t.you})</span>}
                    </span>
                  </span>
                </th>
                <td data-label={t.columns.email} className="adm-team-email">
                  {r.email}
                </td>
                <td data-label={t.columns.role}>
                  {r.role ? (
                    <Pill tone={r.role === "owner" ? "info" : "muted"}>{roles[r.role]}</Pill>
                  ) : (
                    <span className="adm-none">—</span>
                  )}
                </td>
                <td data-label={t.columns.authenticator}>
                  {r.hasFactor ? <Pill tone="ok">{t.factor_yes}</Pill> : <Pill tone="bad">{t.factor_no}</Pill>}
                </td>
                <td data-label={t.columns.last_sign_in} className="adm-nowrap">
                  {r.lastSignInAt ? (
                    <time dateTime={r.lastSignInAt}>{formatWhen(r.lastSignInAt)}</time>
                  ) : (
                    <span className="adm-none">{t.never}</span>
                  )}
                </td>
                <td data-label={t.columns.status}>
                  <span className="adm-team-status">
                    {status(r).map(([s, tone]) => (
                      <Pill key={s} tone={tone}>
                        {s}
                      </Pill>
                    ))}
                  </span>
                </td>
                <td data-label={t.columns.actions}>
                  <RowActions row={r} me={team.me} codeAt={codeAt} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
