import { DashIcon, type DashIconName } from "@/components/admin/charts/dash-icons";
import type { NoteKind } from "@/lib/admin/leads-data";

/*
 * Admin v3 C: the small tinted icon tile beside a line of the timeline, My activity and
 * the Audit log. The same tile as the Dashboard's cards (DESIGN.md section 14), smaller;
 * decorative, since the words beside it name the action. One colour per kind of action.
 */

type Mark = { icon: DashIconName; tone: string };

const VIEW: Mark = { icon: "views", tone: "adm-tone-muted" };
const MARKS: Record<string, Mark> = {
  export: { icon: "download", tone: "adm-tone-cat-2" },
  audit_downloaded: { icon: "download", tone: "adm-tone-cat-2" },
  status_changed: { icon: "status", tone: "adm-tone-cat-1" },
  bulk_changed: { icon: "status", tone: "adm-tone-cat-1" },
  closed: { icon: "closed", tone: "adm-tone-cat-6" },
  note_added: { icon: "note", tone: "adm-tone-cat-3" },
  note_changed: { icon: "note", tone: "adm-tone-cat-3" },
  contact_logged: { icon: "contacted", tone: "adm-tone-cat-4" },
  assigned: { icon: "assign", tone: "adm-tone-cat-5" },
  follow_up_set: { icon: "first", tone: "adm-tone-cat-7" },
  deleted: { icon: "trash", tone: "adm-tone-cat-8" },
  member_invited: { icon: "people", tone: "adm-tone-primary" },
  member_added: { icon: "people", tone: "adm-tone-primary" },
  role_changed: { icon: "people", tone: "adm-tone-primary" },
  member_removed: { icon: "people", tone: "adm-tone-primary" },
  member_restored: { icon: "people", tone: "adm-tone-primary" },
  mfa_reset: { icon: "lock", tone: "adm-tone-primary" },
  mfa_enrolled: { icon: "lock", tone: "adm-tone-primary" },
  mfa_removed: { icon: "lock", tone: "adm-tone-primary" },
  password_changed: { icon: "lock", tone: "adm-tone-primary" },
  mfa_policy_changed: { icon: "lock", tone: "adm-tone-primary" },
  sign_in_blocked: { icon: "lock", tone: "adm-tone-cat-8" },
  sign_in_unblocked: { icon: "lock", tone: "adm-tone-primary" },
  retention_changed: { icon: "settings", tone: "adm-tone-primary" },
  template_added: { icon: "settings", tone: "adm-tone-primary" },
  template_changed: { icon: "settings", tone: "adm-tone-primary" },
  template_removed: { icon: "settings", tone: "adm-tone-primary" },
};

const NOTE_MARKS: Record<NoteKind, Mark> = {
  note: { icon: "note", tone: "adm-tone-cat-3" },
  carried_over: { icon: "note", tone: "adm-tone-cat-3" },
  emailed: { icon: "mail", tone: "adm-tone-cat-4" },
  no_answer: { icon: "contacted", tone: "adm-tone-cat-4" },
  voicemail: { icon: "contacted", tone: "adm-tone-cat-4" },
  spoke: { icon: "contacted", tone: "adm-tone-cat-4" },
};

function Tile({ mark }: { mark: Mark }) {
  return (
    <span className={`adm-mark ${mark.tone}`}>
      <DashIcon name={mark.icon} size={18} />
    </span>
  );
}

/** The tile for a line of the log (an action name from audit_log). */
export function ActionMark({ action }: { action: string }) {
  return <Tile mark={MARKS[action] ?? (action.startsWith("view_") ? VIEW : { icon: "total", tone: "adm-tone-muted" })} />;
}

/** The tile for a note or a logged contact. */
export function NoteMark({ kind }: { kind: NoteKind }) {
  return <Tile mark={NOTE_MARKS[kind]} />;
}
