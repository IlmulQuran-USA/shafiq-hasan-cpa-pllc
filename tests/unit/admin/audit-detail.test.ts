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
});
