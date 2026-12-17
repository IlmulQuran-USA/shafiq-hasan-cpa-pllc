import { DashIcon, type DashIconName } from "@/components/admin/charts/dash-icons";
import type { NoteKind } from "@/lib/admin/leads-data";

/*
 * Admin v3 C: the small tinted icon tile beside a line of the timeline, My activity and
 * the Audit log. The same tile as the Dashboard's cards (DESIGN.md section 14), smaller;
 * decorative, since the words beside it name the action. One colour per kind of action.
 */

type Mark = { icon: DashIconName; tone: string };

const VIEW: Mark = { icon: "views", tone: "adm-tone-cat-7" };
const MARKS: Record<string, Mark> = {
  export: { icon: "download", tone: "adm-tone-cat-2" },
  audit_downloaded: { icon: "download", tone: "adm-tone-cat-2" },
  status_changed: { icon: "status", tone: "adm-tone-st-new" },
  bulk_changed: { icon: "status", tone: "adm-tone-st-new" },
  closed: { icon: "closed", tone: "adm-tone-st-booked" },
  note_added: { icon: "note", tone: "adm-tone-cat-3" },
  note_changed: { icon: "note", tone: "adm-tone-cat-3" },
  contact_logged: { icon: "contacted", tone: "adm-tone-st-contacted" },
  assigned: { icon: "assign", tone: "adm-tone-cat-6" },
  follow_up_set: { icon: "first", tone: "adm-tone-cat-5" },
  deleted: { icon: "trash", tone: "adm-tone-st-spam" },
  member_invited: { icon: "people", tone: "adm-tone-cat-4" },
  member_added: { icon: "people", tone: "adm-tone-cat-4" },
  role_changed: { icon: "people", tone: "adm-tone-cat-4" },
  member_removed: { icon: "people", tone: "adm-tone-cat-4" },
  member_restored: { icon: "people", tone: "adm-tone-cat-4" },
  mfa_reset: { icon: "lock", tone: "adm-tone-cat-1" },
  mfa_enrolled: { icon: "lock", tone: "adm-tone-cat-1" },
  mfa_removed: { icon: "lock", tone: "adm-tone-cat-1" },
  password_changed: { icon: "lock", tone: "adm-tone-cat-1" },
  mfa_policy_changed: { icon: "lock", tone: "adm-tone-cat-1" },
  sign_in_blocked: { icon: "lock", tone: "adm-tone-st-spam" },
  sign_in_unblocked: { icon: "lock", tone: "adm-tone-cat-1" },
  retention_changed: { icon: "settings", tone: "adm-tone-cat-2" },
  template_added: { icon: "settings", tone: "adm-tone-cat-2" },
  template_changed: { icon: "settings", tone: "adm-tone-cat-2" },
  template_removed: { icon: "settings", tone: "adm-tone-cat-2" },
};

const NOTE_MARKS: Record<NoteKind, Mark> = {
  note: { icon: "note", tone: "adm-tone-cat-3" },
  carried_over: { icon: "note", tone: "adm-tone-cat-3" },
  emailed: { icon: "mail", tone: "adm-tone-st-contacted" },
  no_answer: { icon: "contacted", tone: "adm-tone-st-contacted" },
  voicemail: { icon: "contacted", tone: "adm-tone-st-contacted" },
  spoke: { icon: "contacted", tone: "adm-tone-st-contacted" },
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
  return <Tile mark={MARKS[action] ?? (action.startsWith("view_") ? VIEW : { icon: "total", tone: "adm-tone-cat-7" })} />;
}

/** The tile for a note or a logged contact. */
export function NoteMark({ kind }: { kind: NoteKind }) {
  return <Tile mark={NOTE_MARKS[kind]} />;
}
