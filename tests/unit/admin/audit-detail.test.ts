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

  it("shows the page of My activity", () => {
    expect(auditDetail("view_activity", { page: 3 })).toBe("page 3");
  });
});
