import { describe, expect, it } from "vitest";
import { auditDetail } from "@/lib/admin/audit-detail";
import { adminText } from "@/lib/admin/text";

const s = adminText.statuses;

describe("auditDetail", () => {
  it("says 1 row for one exported row, and N rows otherwise", () => {
    expect(auditDetail("export", { rows: 1 })).toBe("1 row");
    expect(auditDetail("export", { rows: 0 })).toBe("0 rows");
    expect(auditDetail("export", { rows: 12 })).toBe("12 rows");
  });

  it("puts the filter first", () => {
    expect(auditDetail("export", { rows: 1, status: "contacted" })).toBe(`${s.contacted}, 1 row`);
    expect(auditDetail("view_list", { page: 2, status: "booked" })).toBe(`${s.booked}, page 2`);
  });

  it("names a status change in words", () => {
    expect(auditDetail("status_changed", { from: "new", to: "booked" })).toBe(`${s.new} to ${s.booked}`);
  });

  it("is empty when there is nothing more to say", () => {
    expect(auditDetail("view_lead", null)).toBe("");
    expect(auditDetail("note_changed", {})).toBe("");
  });

  it("names the person of a team change when their name is known, never their id", () => {
    const id = crypto.randomUUID();
    const names = new Map([[id, "Staff Two"]]);
    expect(auditDetail("role_changed", { person: id, from: "staff", to: "owner" }, names)).toBe(
      "Staff Two: Staff to Owner",
    );
    expect(auditDetail("role_changed", { person: id, from: "staff", to: "owner" })).toBe("Staff to Owner");
    expect(auditDetail("member_added", { person: id, role: "staff" }, names)).toBe("Staff Two");
    expect(auditDetail("member_removed", { person: id, role: "staff" })).toBe("");
  });

  it("says who changed an authenticator or password when it was someone else", () => {
    const owner = crypto.randomUUID();
    const names = new Map([[owner, "Owner One"]]);
    expect(auditDetail("mfa_enrolled", { type: "totp" })).toBe("Authenticator app");
    expect(auditDetail("mfa_removed", { type: "totp", by: owner }, names)).toBe("Authenticator app, by Owner One");
    expect(auditDetail("mfa_removed", { type: "totp", by: null }, names)).toBe(
      "Authenticator app, by someone outside the admin",
    );
    expect(auditDetail("password_changed", {})).toBe("");
    expect(auditDetail("password_changed", { by: null })).toBe("by someone outside the admin");
  });

  it("an export (Stage 4): the filter, the rows and the owner's reason", () => {
    expect(auditDetail("export", { view: "all", status: "new", rows: 3, reason: "Monthly backup" })).toBe(
      `${s.new}, 3 rows. Reason: Monthly backup`,
    );
  });

  it("the Audit log's own file (Stage 4): its own action; the detail is the row count", () => {
    expect(adminText.actions.audit_downloaded).toBe("Downloaded the Audit log");
    expect(auditDetail("audit_downloaded", { person: crypto.randomUUID(), rows: 1 })).toBe("1 row");
    expect(auditDetail("audit_downloaded", { from: "2026-12-01", to: "2026-12-10", rows: 20000 })).toBe("20000 rows");
  });

  it("a delete (Stage 4): which lead it was, why, and how many notes went with it; never more", () => {
    const at = "2026-12-09T15:03:00Z";
    expect(auditDetail("deleted", { form: "home", received_at: at, reason: "Test from our team", notes: 2 })).toMatch(
      /^Home page form, received Dec 9, 2026.*\. Reason: Test from our team\. 2 notes removed$/,
    );
    expect(auditDetail("deleted", { form: "contact", received_at: at, reason: "Duplicate request", notes: 1 })).toMatch(
      /1 note removed$/,
    );
    // Deleted outside the admin (no reason was given): said plainly.
    expect(auditDetail("deleted", { form: "callback", received_at: at, reason: null, notes: 0 })).toMatch(
      /^Call-back request, received .*\. No reason \(outside the admin\)$/,
    );
    // A delete row from before Stage 4 has no detail.
    expect(auditDetail("deleted", {})).toBe("");
  });

  it("shows the page of My activity", () => {
    expect(auditDetail("view_activity", { page: 3 })).toBe("page 3");
  });
});
