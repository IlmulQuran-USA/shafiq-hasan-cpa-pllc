import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const staff = { supabase: { rpc: vi.fn() }, userId: "staff" };
const staffOrNull = vi.fn();
vi.mock("@/lib/admin/guard", () => ({ staffOrNull: () => staffOrNull() }));

const { csvCell, csvFileName, csvWhen, leadsCsv, CSV_COLUMNS } = await import("@/lib/admin/csv");
const { POST } = await import("@/app/admin/(protected)/leads/export/route");

const lead = (over: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  created_at: "2026-12-09T15:00:00.000Z",
  form: "contact",
  first_name: "Ann",
  last_name: "Lee",
  company: null,
  email: "ann@example.test",
  phone: "214-555-0100",
  preferred_contact: "Email",
  industry: null,
  service: "Tax Preparation",
  best_time: null,
  heard_from: null,
  wants_updates: true,
  message: 'Line one, "quoted"\nLine two',
  status: "new" as const,
  staff_note: null,
  // Stage 3 columns: not in the CSV (CSV_COLUMNS), present in the rows the export reads.
  assigned_to: null,
  follow_up_on: null,
  outcome: null,
  closed_at: null,
  email_norm: "lead@example.test",
  phone_digits: "2145550100",
  ...over,
});

const post = (headers: Record<string, string>, fields: Record<string, string> = {}) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  return new Request("https://admin.example.test/admin/leads/export", { method: "POST", headers, body });
};
const SAME = { origin: "https://admin.example.test", host: "admin.example.test", "sec-fetch-site": "same-origin" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  staffOrNull.mockResolvedValue(staff);
  staff.supabase.rpc.mockResolvedValue({ data: [lead()], error: null });
});

describe("CSV cells (formula injection, owner decision D6)", () => {
  it("a cell that a spreadsheet would run gets a leading quote mark", () => {
    for (const risky of [
      "=1+1",
      "+1 214 555 0100",
      "-2",
      "@SUM(A1)",
      "\tx",
      "\rx",
      '=HYPERLINK("http://evil.test","x")',
    ]) {
      expect(csvCell(risky).startsWith(`"'`), risky).toBe(true);
    }
    expect(csvCell("214-555-0100")).toBe('"214-555-0100"');
    expect(csvCell("a=b")).toBe('"a=b"');
  });

  it("every cell is quoted; quotes doubled; empty for missing", () => {
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe('""');
    expect(csvCell("a,b\nc")).toBe('"a,b\nc"');
  });
});

describe("the file", () => {
  it("BOM, header row from content/admin.json, CRLF rows, labels instead of codes", () => {
    const csv = leadsCsv([
      lead(),
      lead({ first_name: "=cmd", status: "spam", wants_updates: false, form: "callback" }),
    ]);
    expect(csv.startsWith("﻿")).toBe(true);
    const rows = csv.slice(1).split("\r\n");
    expect(rows).toHaveLength(4); // header, two leads, final empty
    expect(rows[0].split(",")).toHaveLength(CSV_COLUMNS.length);
    expect(rows[0]).toContain('"Received"');
    expect(rows[2]).toContain(`"'=cmd"`);
    expect(rows[2]).toContain('"Spam"');
    expect(rows[2]).toContain('"Call-back request"');
    expect(rows[1]).toContain('"Line one, ""quoted""\nLine two"');
    // The lead's id first, then the time it came in (Central, 24-hour).
    expect(rows[0].startsWith('"Lead ID","Received"')).toBe(true);
    expect(rows[1]).toMatch(/^"[0-9a-f-]{36}","2026-12-09 09:00",/);
  });

  it("received: Central time, 24-hour, standard time and daylight time", () => {
    expect(csvWhen("2026-12-10T03:00:00Z")).toBe("2026-12-09 21:00");
    expect(csvWhen("2026-07-04T19:03:00Z")).toBe("2026-07-04 14:03");
    expect(csvWhen("2026-12-09T06:05:00Z")).toBe("2026-12-09 00:05");
  });

  it("file name: day in Central time, the filter when there is one", () => {
    const at = new Date("2026-12-10T03:00:00Z"); // still 9 December in Texas
    expect(csvFileName(null, at)).toBe("leads-2026-12-09.csv");
    expect(csvFileName("new", at)).toBe("leads-new-2026-12-09.csv");
  });
});

describe("POST /admin/leads/export", () => {
  it("from another site, or without an Origin: refused before anything is read", async () => {
    for (const headers of <Record<string, string>[]>[
      { ...SAME, "sec-fetch-site": "cross-site" },
      { ...SAME, "sec-fetch-site": "same-site" },
      { ...SAME, "sec-fetch-site": "none" },
      // Both headers must agree (spec §5): one alone is not enough.
      { ...SAME, origin: "https://evil.test" },
      { ...SAME, origin: "null" },
      { host: "admin.example.test", "sec-fetch-site": "same-origin" },
      { origin: "https://admin.example.test", host: "admin.example.test" },
      { host: "admin.example.test" },
    ]) {
      expect((await POST(post(headers))).status).toBe(403);
    }
    expect(staffOrNull).not.toHaveBeenCalled();
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("Origin this host and Sec-Fetch-Site same-origin: accepted (behind a proxy, X-Forwarded-Host is the host)", async () => {
    expect((await POST(post(SAME))).status).toBe(200);
    expect(
      (await POST(post({ ...SAME, host: "internal:3000", "x-forwarded-host": "admin.example.test" }))).status,
    ).toBe(200);
  });

  it("not staff: 401; the database down: 503; nothing read", async () => {
    staffOrNull.mockResolvedValueOnce(null);
    expect((await POST(post(SAME))).status).toBe(401);
    staffOrNull.mockRejectedValueOnce(new Error("down"));
    expect((await POST(post(SAME))).status).toBe(503);
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("an unknown status is refused", async () => {
    expect((await POST(post(SAME, { status: "everything" }))).status).toBe(400);
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("staff: a private, uncached CSV download through admin_export_leads", async () => {
    const res = await POST(post(SAME, { status: "new" }));
    expect(res.status).toBe(200);
    expect(staff.supabase.rpc).toHaveBeenCalledWith("admin_export_leads", { p_status: "new" });
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="leads-new-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.text()).toContain('"Ann"');
  });

  it("a database error: 503, and the log has the code only", async () => {
    staff.supabase.rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "ann@example.test" } });
    expect((await POST(post(SAME))).status).toBe(503);
    expect(JSON.stringify((console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls)).not.toContain(
      "ann@",
    );
  });
});
