import { Mail, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ContactForm,
  CopyNumber,
  FollowUpForm,
  NextDayForm,
  NoteForm,
  PersonForm,
  StatusForm,
} from "@/components/admin/lead-work";
import { ActionMark, NoteMark } from "@/components/admin/action-mark";
import { DeleteDialog } from "@/components/admin/owner-dialogs";
import { AdminUnavailable, rpcCode } from "@/lib/admin/access";
import { auditDetail, type AuditDetail } from "@/lib/admin/audit-detail";
import { addDays, formatDay, nextBusinessDay } from "@/lib/admin/dates";
import { byDay, fill, formatTime, formatWhen, fullName, isUuid, type LeadStatus } from "@/lib/admin/format";
import { requireStaffPage } from "@/lib/admin/guard";
import { timeline, type LeadFull } from "@/lib/admin/leads-data";
import { readTemplates } from "@/lib/admin/templates";
import { adminText } from "@/lib/admin/text";

export const metadata: Metadata = { title: adminText.lead.details };

const t = adminText.lead;
const formText = adminText.forms as Record<string, string>;
const statusText = adminText.statuses as Record<LeadStatus, string>;
const outcomeText = adminText.outcomes as Record<string, string>;
const actionText = adminText.actions as Record<string, string>;
const kindText = t.kinds as Record<string, string>;
const doneText = t.done as Record<string, string>;

/**
 * A lead's email as a mailto: link only when it cannot add headers (?bcc=, &body=). The
 * public forms refuse these characters since Phase 6 (src/lib/forms/schema.ts); this
 * still guards rows stored before that.
 */
const PLAIN_EMAIL = /^[^\s@?&=%#]+@[^\s@?&=%#]+$/;
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/**
 * /admin/leads/[id]: one lead (docs/admin-v2-plan.md I). Left: the details, quick actions
 * and earlier requests from the same person. Right: the work (person, status, follow-up,
 * contact log, notes) and one timeline. admin_lead reads it all and logs the view.
 */
export default async function LeadPage({ params, searchParams }: PageProps<"/admin/leads/[id]">) {
  const { supabase, userId, role, codeAt } = await requireStaffPage();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const query = await searchParams;
  const done = typeof query.done === "string" && query.done in doneText ? query.done : null;
  const missedCall = done === "contact" && (query.kind === "no_answer" || query.kind === "voicemail");
  // P3: the assignment is saved; the email telling the person was not sent.
  const mailFailed = done === "assigned" && query.mail === "failed";

  // The note templates (P2) come alongside; if they cannot be read, the page shows no picker.
  const [got, templateList] = await Promise.all([
    supabase.rpc("admin_lead", { p_id: id }),
    supabase.rpc("settings_note_templates"),
  ]);
  const templates = readTemplates(templateList.data) ?? [];
  if (got.error) throw new AdminUnavailable(rpcCode(got.error));
  const found = got.data as LeadFull | null;
  if (!found) notFound();
  const { lead, today, others, people } = found;
  const items = timeline(found.notes ?? [], found.history ?? []);
  const nextDay = nextBusinessDay(today);

  const name = fullName(lead.first_name, lead.last_name);
  const names = new Map(people.map((p) => [p.user_id, p.name]));
  // A former member still has a name in the record (people), so the lead's person shows.
  if (lead.assigned_to && lead.assignee) names.set(lead.assigned_to, lead.assignee);
  const none = <span className="adm-none">{t.none}</span>;
  const plainEmail = lead.email && PLAIN_EMAIL.test(lead.email) ? lead.email : null;
  const fields: [string, React.ReactNode][] = [
    [t.fields.form, formText[lead.form] ?? lead.form],
    [t.fields.first_name, lead.first_name],
    [t.fields.last_name, lead.last_name ?? none],
    [t.fields.company, lead.company ?? none],
    [t.fields.email, lead.email ? plainEmail ? <a href={`mailto:${plainEmail}`}>{lead.email}</a> : lead.email : none],
    [t.fields.phone, lead.phone ? <a href={telHref(lead.phone)}>{lead.phone}</a> : none],
    [t.fields.preferred_contact, lead.preferred_contact ?? none],
    [t.fields.industry, lead.industry ?? none],
    [t.fields.service, lead.service ?? none],
    [t.fields.best_time, lead.best_time ?? none],
    [t.fields.heard_from, lead.heard_from ?? none],
    [t.fields.wants_updates, lead.wants_updates ? t.yes : t.no],
  ];

  const [titleBefore, titleAfter = ""] = t.title.split("{name}");
  return (
    <>
      <p className="adm-back">
        <Link href="/admin/leads" prefetch={false}>
          {t.back}
        </Link>
      </p>
      <div className="adm-page-head">
        <div>
          {/* bdi: a name in a right-to-left script keeps its own direction. */}
          <h1 className="adm-title">
            {titleBefore}
            <bdi>{name}</bdi>
            {titleAfter}
          </h1>
          <p className="adm-intro">
            {t.received} <time dateTime={lead.created_at}>{formatWhen(lead.created_at)}</time>
            {lead.assignee && (
              <>
                {" · "}
                {fill(t.intro_person, { name: lead.assignee })}
              </>
            )}
          </p>
        </div>
        <div className="adm-lead-badges">
          <span className={`adm-status adm-status-${lead.status}`}>{statusText[lead.status]}</span>
          {lead.status === "closed" && lead.outcome && <span className="adm-outcome">{outcomeText[lead.outcome]}</span>}
          {lead.due && <DueBadge due={lead.due} />}
        </div>
      </div>

      {done && (
        <div className={mailFailed ? "adm-done adm-done-warning" : "adm-done"} role="status">
          <p>{doneText[done]}</p>
          {mailFailed && <p>{t.mail_failed}</p>}
          {/* L6: after a missed call, the next business day in one click. */}
          {missedCall && lead.follow_up_on !== nextDay && (
            <NextDayForm id={lead.id} day={nextDay} label={fill(t.next_day, { date: formatDay(nextDay) })} />
          )}
        </div>
      )}

      <Steps status={lead.status} />

      <div className="adm-lead">
        <div className="adm-side">
          <section className="adm-panel" aria-labelledby="adm-details-h">
            <h2 id="adm-details-h" className="adm-h2">
              {t.details}
            </h2>
            {(lead.phone || plainEmail) && (
              <div className="adm-quick" role="group" aria-label={t.quick}>
                {lead.phone && (
                  <a href={telHref(lead.phone)} className="btn btn-primary">
                    <Phone aria-hidden="true" />
                    {t.call}
                  </a>
                )}
                {plainEmail && (
                  <a href={`mailto:${plainEmail}`} className="btn btn-outline">
                    <Mail aria-hidden="true" />
                    {t.email}
                  </a>
                )}
                {lead.phone && <CopyNumber number={lead.phone} />}
              </div>
            )}
            <dl className="adm-fields">
              {fields.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    <bdi>{value}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
            <h3 className="adm-h3">{t.fields.message}</h3>
            {lead.message ? (
              <p className="adm-message" dir="auto">
                {lead.message}
              </p>
            ) : (
              <p>{none}</p>
            )}
          </section>

          {others.length > 0 && (
            <section className="adm-panel" aria-labelledby="adm-others-h">
              <h2 id="adm-others-h" className="adm-h2">
                {t.others}
              </h2>
              <p className="adm-aside">{t.others_intro}</p>
              <ul className="adm-others">
                {others.map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/leads/${o.id}`} prefetch={false}>
                      {fill(t.other_lead, { form: formText[o.form] ?? o.form, date: formatWhen(o.created_at) })}
                    </Link>
                    <span className={`adm-status adm-status-${o.status}`}>{statusText[o.status]}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* C6: only an owner deletes, for a duplicate, a test or spam (a dialog asks why). */}
          {role === "owner" && (
            <div className="adm-delete-one">
              <DeleteDialog
                leads={[{ id: lead.id, received: formatWhen(lead.created_at) }]}
                codeAt={codeAt}
                label={adminText.owner.delete.button_one}
                hint={adminText.owner.delete.hint_one}
              />
            </div>
          )}
        </div>

        <div className="adm-side">
          <section className="adm-panel adm-work" aria-labelledby="adm-work-h">
            <h2 id="adm-work-h" className="adm-h2">
              {t.work}
            </h2>
            <PersonForm id={lead.id} assignedTo={lead.assigned_to} people={people} me={userId} />
            <StatusForm
              id={lead.id}
              status={lead.status}
              outcome={lead.outcome === "not_recorded" ? null : lead.outcome}
            />
            <FollowUpForm id={lead.id} on={lead.follow_up_on} today={today} max={addDays(today, 730)} />
          </section>

          <section className="adm-panel" aria-labelledby="adm-contact-h">
            <h2 id="adm-contact-h" className="adm-h2">
              {t.contact}
            </h2>
            <ContactForm id={lead.id} templates={templates} />
          </section>

          <section className="adm-panel" aria-labelledby="adm-note-h">
            <h2 id="adm-note-h" className="adm-h2">
              {t.add_note}
            </h2>
            <NoteForm id={lead.id} templates={templates} />
          </section>

          <section className="adm-panel" aria-labelledby="adm-timeline-h">
            <h2 id="adm-timeline-h" className="adm-h2">
              {t.timeline}
            </h2>
            {items.length === 0 ? (
              <p className="adm-none">{t.timeline_empty}</p>
            ) : (
              <div className="adm-history">
                {byDay(items, (item) => item.at).map((day) => (
                  <div key={day.key} className="adm-tl-day">
                    <h3 className="adm-tl-day-head">{day.head}</h3>
                    <ol>
                      {day.rows.map((item, i) =>
                        item.type === "note" ? (
                          <li
                            key={`n${item.note.id}`}
                            className={item.note.kind === "note" ? "adm-tl-note" : "adm-tl-contact"}
                          >
                            <NoteMark kind={item.note.kind} />
                            <div className="adm-tl-text">
                              <span className="adm-history-what">{kindText[item.note.kind]}</span>
                              {item.note.body && (
                                <p className="adm-tl-body" dir="auto">
                                  {item.note.body}
                                </p>
                              )}
                              <span className="adm-history-meta">
                                <time dateTime={item.at} title={formatWhen(item.at)}>
                                  {formatTime(item.at)}
                                </time>{" "}
                                {item.note.author ? fill(t.history_by, { name: item.note.author }) : t.author_unknown}
                              </span>
                            </div>
                          </li>
                        ) : (
                          <li key={`h${day.key}-${i}`}>
                            <ActionMark action={item.row.action} />
                            <div className="adm-tl-text">
                              <span className="adm-history-what">
                                {item.times > 1
                                  ? fill(t.times, {
                                      action: actionText[item.row.action] ?? item.row.action,
                                      n: item.times,
                                    })
                                  : (actionText[item.row.action] ?? item.row.action)}
                                {detailText(item.row.action, item.row.detail as AuditDetail, names)}
                              </span>
                              <span className="adm-history-meta">
                                <time dateTime={item.at} title={formatWhen(item.at)}>
                                  {formatTime(item.at)}
                                </time>{" "}
                                {item.row.staff_name ? fill(t.history_by, { name: item.row.staff_name }) : t.history_unknown}
                              </span>
                            </div>
                          </li>
                        ),
                      )}
                    </ol>
                  </div>
                ))}
              </div>
            )}
            {/* The owner can also see this lead's rows in the Audit log (C5), with the log's filters. */}
            {role === "owner" && (
              <p className="adm-aside adm-check">
                <Link href={`/admin/audit?lead=${lead.id}`} prefetch={false}>
                  {t.full_record}
                </Link>
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function detailText(action: string, detail: AuditDetail, names: ReadonlyMap<string, string>) {
  const text = auditDetail(action, detail, names);
  return text ? ` (${text})` : "";
}

const STEPS = ["new", "contacted", "booked", "closed"] as const;

/**
 * Admin v3 C: New → Contacted → Booked → Closed, with the lead's place in it. A step
 * before the lead's status is done; spam is outside the steps and says so instead.
 */
function Steps({ status }: { status: LeadStatus }) {
  if (status === "spam") return <p className="adm-steps-spam">{t.step_spam}</p>;
  const at = STEPS.indexOf(status);
  return (
    <ol className="adm-steps" aria-label={t.steps_label}>
      {STEPS.map((s, i) => (
        <li
          key={s}
          className={i < at ? "adm-step adm-step-done" : i === at ? "adm-step adm-step-now" : "adm-step"}
          aria-current={i === at ? "step" : undefined}
        >
          <span className="adm-step-dot" aria-hidden="true">
            {i < at && (
              <svg viewBox="0 0 16 16" width="12" height="12" focusable="false">
                <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </span>
          <span className="adm-step-name">
            {statusText[s]}
            {i < at && <span className="adm-sr">, {t.step_done}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function DueBadge({ due }: { due: "today" | "overdue" }) {
  return <span className={`adm-due adm-due-${due}`}>{due === "today" ? t.due_today : t.overdue}</span>;
}
