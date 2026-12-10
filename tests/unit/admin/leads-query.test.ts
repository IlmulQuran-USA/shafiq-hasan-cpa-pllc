import { describe, expect, it } from "vitest";
import { auditDetail } from "@/lib/admin/audit-detail";
import { addDays, formatDay, formatDayShort, nextBusinessDay } from "@/lib/admin/dates";
import { timeline, type HistoryRow, type Note } from "@/lib/admin/leads-data";
import {
  badDates,
  DEFAULT_QUERY,
  filtered,
  leadsArgs,
  leadsHref,
  readLeadsQuery,
  safeBack,
} from "@/lib/admin/leads-query";

const ID = crypto.randomUUID();

describe("the Leads table's address", () => {
  it("nothing given: all leads, newest first, page 1, 20 a page", () => {
    expect(readLeadsQuery({})).toEqual(DEFAULT_QUERY);
    expect(DEFAULT_QUERY).toMatchObject({ view: "all", sort: "received", dir: "desc", page: 1, size: 20 });
  });

  it("reads known values only; anything else falls back to the default", () => {
    const q = readLeadsQuery({
      view: "overdue",
      q: "  Ann  ",
      status: "booked",
      form: "callback",
      service: "Tax Preparation",
      person: ID,
      from: "2026-12-01",
      to: "2026-12-31",
      sort: "follow_up",
      dir: "asc",
      page: "3",
      size: "30",
    });
    expect(q).toEqual({
      view: "overdue",
      q: "Ann",
      status: "booked",
      form: "callback",
      service: "Tax Preparation",
      person: ID,
      from: "2026-12-01",
      to: "2026-12-31",
      sort: "follow_up",
      dir: "asc",
      page: 3,
      size: 30,
    });
    const bad = readLeadsQuery({
      view: "everything",
      q: "x".repeat(101),
      status: "deleted",
      form: "chat",
      person: "1; drop",
      from: "2026-02-30",
      to: "31/12/2026",
      sort: "email",
      dir: "up",
      page: "-1",
      size: "25",
    });
    expect(bad).toEqual(DEFAULT_QUERY);
    expect(readLeadsQuery({ person: "none" }).person).toBe("none");
    // A repeated key: the first one counts.
    expect(readLeadsQuery({ status: ["new", "spam"] }).status).toBe("new");
  });

  it("dates the wrong way round are caught before anything is read", () => {
    expect(badDates(readLeadsQuery({ from: "2026-12-10", to: "2026-12-01" }))).toBe(true);
    expect(badDates(readLeadsQuery({ from: "2026-12-01", to: "2026-12-01" }))).toBe(false);
  });

  it("filtered: a search or a filter, never the view or the sort alone", () => {
    expect(filtered(readLeadsQuery({ view: "mine", sort: "name" }))).toBe(false);
    expect(filtered(readLeadsQuery({ q: "ann" }))).toBe(true);
    expect(filtered(readLeadsQuery({ person: "none" }))).toBe(true);
  });

  it("links leave defaults out and go back to page 1 on any change", () => {
    const q = readLeadsQuery({ view: "mine", q: "a&b", page: "4" });
    expect(leadsHref(q)).toBe("/admin/leads?view=mine&q=a%26b");
    expect(leadsHref(q, { page: 4 })).toBe("/admin/leads?view=mine&q=a%26b&page=4");
    expect(leadsHref(q, { size: 10 })).toBe("/admin/leads?view=mine&q=a%26b&size=10");
    expect(leadsHref(DEFAULT_QUERY)).toBe("/admin/leads");
    // Each link it makes is a way back the bulk action accepts.
    expect(safeBack(leadsHref(q, { page: 4, service: "Bookkeeping & Payroll", from: "2026-12-01" }))).not.toBe(
      "/admin/leads",
    );
  });

  it("the database gets the person or 'given to no one', never both", () => {
    expect(leadsArgs(readLeadsQuery({ person: "none" }))).toMatchObject({ p_person: undefined, p_unassigned: true });
    expect(leadsArgs(readLeadsQuery({ person: ID }))).toMatchObject({ p_person: ID, p_unassigned: false });
  });
});

describe("follow-up days (firm time, Monday to Friday)", () => {
  it("the next business day skips the weekend", () => {
    expect(nextBusinessDay("2026-12-14")).toBe("2026-12-15"); // Monday → Tuesday
    expect(nextBusinessDay("2026-12-17")).toBe("2026-12-18"); // Thursday → Friday
    expect(nextBusinessDay("2026-12-18")).toBe("2026-12-21"); // Friday → Monday
    expect(nextBusinessDay("2026-12-19")).toBe("2026-12-21"); // Saturday → Monday
    expect(nextBusinessDay("2026-12-20")).toBe("2026-12-21"); // Sunday → Monday
    expect(nextBusinessDay("2026-12-31")).toBe("2027-01-01"); // across the year
  });

  it("adds calendar days across months and daylight saving; formats the day itself", () => {
    expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-12-11", 730)).toBe("2028-12-10");
    expect(formatDay("2026-12-14")).toBe("Dec 14, 2026");
    expect(formatDayShort("2026-12-14")).toBe("Mon, Dec 14");
  });
});

describe("one timeline: notes and history, newest first", () => {
  const note = (id: number, at: string, kind: Note["kind"] = "note"): Note => ({
    id,
    at,
    kind,
    body: kind === "note" ? `note ${id}` : null,
    author_id: null,
    author: null,
  });
  const row = (at: string, action: string): HistoryRow => ({ at, action, detail: {}, user_id: null, staff_name: null });

  it("leaves out a note's own log row; a note comes before its change at the same moment", () => {
    const items = timeline(
      [note(2, "2026-12-10T15:00:00Z", "no_answer"), note(1, "2026-12-09T15:00:00Z")],
      [
        row("2026-12-10T15:00:00Z", "status_changed"),
        row("2026-12-10T15:00:00Z", "contact_logged"),
        row("2026-12-09T15:00:00Z", "note_added"),
        row("2026-12-08T15:00:00Z", "note_changed"),
      ],
    );
    expect(items.map((i) => (i.type === "note" ? `note ${i.note.id}` : i.row.action))).toEqual([
      "note 2",
      "status_changed",
      "note 1",
      "note_changed",
    ]);
    expect(timeline([], [])).toEqual([]);
  });

  it("keeps every view (2.15); views in a row by the same person become one line with a count", () => {
    const view = (at: string, user: string | null) => ({ ...row(at, "view_lead"), user_id: user });
    const items = timeline(
      [note(1, "2026-12-10T12:00:00Z")],
      [
        view("2026-12-10T15:03:00Z", "a"),
        view("2026-12-10T15:02:00Z", "a"),
        view("2026-12-10T15:01:00Z", "a"),
        view("2026-12-10T14:00:00Z", "b"),
        view("2026-12-10T13:00:00Z", "a"),
        view("2026-12-10T11:00:00Z", "a"),
      ],
    );
    expect(
      items.map((i) => (i.type === "note" ? "note" : `${i.row.user_id} ${i.times} ${i.at.slice(11, 16)}`)),
    ).toEqual(["a 3 15:03", "b 1 14:00", "a 1 13:00", "note", "a 1 11:00"]);
  });
});

describe("log wording of Stage 3", () => {
  it("person, follow-up, outcome, contact, several leads, first contact", () => {
    const names = new Map([[ID, "Staff Two"]]);
    expect(auditDetail("assigned", { from: null, to: ID }, names)).toBe("no one to Staff Two");
    expect(auditDetail("assigned", { from: ID, to: crypto.randomUUID() }, names)).toBe(
      "Staff Two to a former team member",
    );
    expect(auditDetail("follow_up_set", { from: null, to: "2026-12-14" })).toBe("Dec 14, 2026");
    expect(auditDetail("follow_up_set", { from: "2026-12-14", to: null })).toBe("Dec 14, 2026 to no date");
    expect(auditDetail("closed", { outcome: "not_recorded" })).toBe("Not recorded (closed before v2)");
    expect(auditDetail("contact_logged", { kind: "voicemail" })).toBe("Left a voicemail");
    expect(auditDetail("bulk_changed", { count: 1 })).toBe("1 lead");
    expect(auditDetail("bulk_changed", { count: 12 })).toBe("12 leads");
    expect(auditDetail("status_changed", { from: "new", to: "contacted", cause: "first_contact" })).toBe(
      "New to Contacted, at the first contact",
    );
  });
});
