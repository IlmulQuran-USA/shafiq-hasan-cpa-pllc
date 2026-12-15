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
    expect(auditDetail("export", { rows: 1, status: "contacted" })).toBe(
      `${s.contacted}, 1 row`,
    );
    expect(auditDetail("view_list", { page: 2, status: "booked" })).toBe(
      `${s.booked}, page 2`,
    );
  });

  it("names a status change in words", () => {
    expect(auditDetail("status_changed", { from: "new", to: "booked" })).toBe(
      `${s.new} to ${s.booked}`,
    );
  });

  it("is empty when there is nothing more to say", () => {
    expect(auditDetail("view_lead", null)).toBe("");
    expect(auditDetail("note_changed", {})).toBe("");
  });

  it("names the person of a team change when their name is known, never their id", () => {
    const id = crypto.randomUUID();
    const names = new Map([[id, "Staff Two"]]);
    expect(
      auditDetail(
        "role_changed",
        { person: id, from: "staff", to: "owner" },
        names,
      ),
    ).toBe("Staff Two: Staff to Owner");
    expect(
      auditDetail("role_changed", { person: id, from: "staff", to: "owner" }),
    ).toBe("Staff to Owner");
    expect(
      auditDetail("member_added", { person: id, role: "staff" }, names),
    ).toBe("Staff Two");
    expect(auditDetail("member_removed", { person: id, role: "staff" })).toBe(
      "",
    );
  });

  it("says who changed an authenticator or password when it was someone else", () => {
    const owner = crypto.randomUUID();
    const names = new Map([[owner, "Owner One"]]);
    expect(auditDetail("mfa_enrolled", { type: "totp" })).toBe(
      "Authenticator app",
    );
    expect(auditDetail("mfa_removed", { type: "totp", by: owner }, names)).toBe(
      "Authenticator app, by Owner One",
    );
    expect(auditDetail("mfa_removed", { type: "totp", by: null }, names)).toBe(
      "Authenticator app, by someone outside the admin",
    );
    expect(auditDetail("password_changed", {})).toBe("");
    expect(auditDetail("password_changed", { by: null })).toBe(
      "by someone outside the admin",
    );
  });

  it("an export (Stage 4): the filter, the rows and the owner's reason", () => {
    expect(
      auditDetail("export", {
        view: "all",
        status: "new",
        rows: 3,
        reason: "Monthly backup",
      }),
    ).toBe(`${s.new}, 3 rows. Reason: Monthly backup`);
  });

  it("the Audit log's own file (Stage 4): its own action; the detail is the row count", () => {
    expect(adminText.actions.audit_downloaded).toBe("Downloaded the Audit log");
    expect(
      auditDetail("audit_downloaded", { person: crypto.randomUUID(), rows: 1 }),
    ).toBe("1 row");
    expect(
      auditDetail("audit_downloaded", {
        from: "2026-12-01",
        to: "2026-12-10",
        rows: 20000,
      }),
    ).toBe("20000 rows");
  });

  it("a delete (Stage 4): which lead it was, why, and how many notes went with it; never more", () => {
    const at = "2026-12-09T15:03:00Z";
    expect(
      auditDetail("deleted", {
        form: "home",
        received_at: at,
        reason: "Test from our team",
        notes: 2,
      }),
    ).toMatch(
      /^Home page form, received Dec 9, 2026.*\. Reason: Test from our team\. 2 notes removed$/,
    );
    expect(
      auditDetail("deleted", {
        form: "contact",
        received_at: at,
        reason: "Duplicate request",
        notes: 1,
      }),
    ).toMatch(/1 note removed$/);
    // Deleted outside the admin (no reason was given): said plainly.
    expect(
      auditDetail("deleted", {
        form: "callback",
        received_at: at,
        reason: null,
        notes: 0,
      }),
    ).toMatch(
      /^Call-back request, received .*\. No reason \(outside the admin\)$/,
    );
    // A delete row from before Stage 4 has no detail.
    expect(auditDetail("deleted", {})).toBe("");
  });

  it("the retention rule (After v2, P4): its delete says so, with no person; its change reads in months or Off", async () => {
    const { isRetentionDelete } = await import("@/lib/admin/audit-detail");
    const at = "2025-12-09T15:03:00Z";
    const row = {
      form: "contact",
      received_at: at,
      reason: "retention",
      notes: 2,
    };
    expect(auditDetail("deleted", row)).toMatch(
      /^Contact form, received Dec 9, 2025.*\. Reason: the firm's retention rule\. 2 notes removed$/,
    );
    expect(isRetentionDelete("deleted", row)).toBe(true);
    // An owner's reason is 10 characters or more, so it is never the word "retention" alone.
    expect(
      isRetentionDelete("deleted", { ...row, reason: "retention of old data" }),
    ).toBe(false);
    expect(isRetentionDelete("deleted", { ...row, reason: null })).toBe(false);
    expect(isRetentionDelete("export", row)).toBe(false);
    const change = (from: number | null, to: number | null) =>
      auditDetail("retention_changed", { from, to } as unknown as Parameters<
        typeof auditDetail
      >[1]);
    expect(change(null, 12)).toBe("Off to 12 months");
    expect(change(12, 36)).toBe("12 months to 36 months");
    expect(change(24, null)).toBe("24 months to Off");
  });

  it("shows the page of My activity", () => {
    expect(auditDetail("view_activity", { page: 3 })).toBe("page 3");
  });

  it("Stage 5: the team's and the firm's rule's rows, in words (never an id)", () => {
    const id = crypto.randomUUID();
    const names = new Map([[id, "Staff Two"]]);
    expect(
      auditDetail("member_invited", {
        email: "new@example.test",
        role: "staff",
      }),
    ).toBe("new@example.test as Staff");
    expect(
      auditDetail("member_invited", {
        person: id,
        email: "new@example.test",
        role: "owner",
        resend: true,
      }),
    ).toBe("new@example.test as Owner, sent again");
    expect(
      auditDetail("member_restored", { person: id, role: "staff" }, names),
    ).toBe("Staff Two as Staff");
    expect(
      auditDetail(
        "member_removed",
        { person: id, role: "staff", reason: "Left the firm in March." },
        names,
      ),
    ).toBe("Staff Two. Reason: Left the firm in March.");
    expect(
      auditDetail(
        "member_removed",
        { person: id, role: "staff", withdrawn: true },
        names,
      ),
    ).toBe("Staff Two: invitation withdrawn");
    expect(auditDetail("mfa_reset", { person: id, factors: 1 }, names)).toBe(
      "Staff Two: 1 authenticator removed",
    );
    expect(auditDetail("mfa_reset", { person: id, factors: 0 }, names)).toBe(
      "Staff Two: 0 authenticators removed",
    );
    expect(
      auditDetail("mfa_policy_changed", { from: "required", to: "optional" }),
    ).toBe("Required for everyone to Optional for staff");
    expect(
      auditDetail("sign_in_blocked", { person: id, ok: true }, names),
    ).toBe("Staff Two");
    expect(
      auditDetail(
        "sign_in_blocked",
        { person: id, ok: false, code: "auth:500" },
        names,
      ),
    ).toBe("Staff Two: did not work (auth:500). Try again from the Team page.");
    // An unknown person: nothing rather than an id.
    expect(auditDetail("mfa_reset", { person: id, factors: 1 })).toBe("");
  });
});
