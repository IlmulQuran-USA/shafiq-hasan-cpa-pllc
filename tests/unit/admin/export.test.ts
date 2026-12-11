import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mfa = { listFactors: vi.fn(), challengeAndVerify: vi.fn() };
const staff = { supabase: { rpc: vi.fn(), auth: { mfa } }, userId: "owner", role: "owner" };
const staffOrNull = vi.fn();
vi.mock("@/lib/admin/guard", () => ({ staffOrNull: () => staffOrNull() }));

const { csvCell, csvFileName, csvWhen, leadsCsv, CSV_COLUMNS } = await import("@/lib/admin/csv");
const { POST } = await import("@/app/admin/(protected)/leads/export/route");
const { POST: AUDIT_POST } = await import("@/app/admin/(protected)/audit/export/route");
const { auditCsv, auditFileName } = await import("@/lib/admin/csv");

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
const REASON = "Monthly backup for the firm";
const ok = (fields: Record<string, string> = {}) => post(SAME, { reason: REASON, ...fields });
const errorOf = async (res: Response) => ((await res.json()) as { error: string }).error;
/** The file as sent, with its byte-order mark (Response.text() drops it). */
const fileOf = async (res: Response) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer());

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  staffOrNull.mockResolvedValue(staff);
  staff.supabase.rpc.mockResolvedValue({ data: [lead()], error: null });
  mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: "factor" }] }, error: null });
  mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null });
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

describe("POST /admin/leads/export (owners only, C7)", () => {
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
      expect((await POST(post(headers, { reason: REASON }))).status).toBe(403);
    }
    expect(staffOrNull).not.toHaveBeenCalled();
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("Origin this host and Sec-Fetch-Site same-origin: accepted (behind a proxy, X-Forwarded-Host is the host)", async () => {
    expect((await POST(ok())).status).toBe(200);
    expect(
      (
        await POST(
          post({ ...SAME, host: "internal:3000", "x-forwarded-host": "admin.example.test" }, { reason: REASON }),
        )
      ).status,
    ).toBe(200);
  });

  it("not signed in: 401 (the dialog sends the person to sign in); the database down: 503; nothing read", async () => {
    staffOrNull.mockResolvedValueOnce(null);
    const res = await POST(ok());
    expect(res.status).toBe(401);
    expect(await errorOf(res)).toBe("expired");
    staffOrNull.mockRejectedValueOnce(new Error("down"));
    expect((await POST(ok())).status).toBe(503);
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("a staff member (not an owner) is refused before the form is read", async () => {
    staffOrNull.mockResolvedValueOnce({ ...staff, role: "staff" });
    const res = await POST(ok());
    expect(res.status).toBe(403);
    expect(await errorOf(res)).toBe("refused");
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
  });

  it("the reason: 10 to 300 characters after trimming, checked before the code", async () => {
    for (const reason of ["", "   short  ", "x".repeat(301)]) {
      const res = await POST(post(SAME, { reason, code: "123456" }));
      expect(res.status).toBe(422);
      expect(await errorOf(res)).toBe("reason");
    }
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
    expect((await POST(post(SAME, { reason: `  ${"x".repeat(300)}  ` }))).status).toBe(200);
  });

  it("the list's view, search and filters are sent; unknown values are left out; sorting and pages are not", async () => {
    const res = await POST(
      ok({
        view: "mine",
        q: "555-0101",
        status: "new",
        form: "contact",
        from: "2026-12-01",
        to: "2026-12-09",
        page: "3",
      }),
    );
    expect(res.status).toBe(200);
    expect(staff.supabase.rpc).toHaveBeenCalledWith("admin_export", {
      p_reason: REASON,
      p_search: "555-0101",
      p_status: "new",
      p_form: "contact",
      p_service: undefined,
      p_person: undefined,
      p_unassigned: false,
      p_from: "2026-12-01",
      p_to: "2026-12-09",
      p_view: "mine",
    });
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="leads-new-\d{4}-\d{2}-\d{2}\.csv"$/);
    await POST(ok({ status: "everything", view: "secret", person: "none" }));
    expect(staff.supabase.rpc).toHaveBeenLastCalledWith(
      "admin_export",
      expect.objectContaining({ p_status: undefined, p_view: "all", p_unassigned: true }),
    );
  });

  it("a private, uncached CSV download, the same file as before", async () => {
    const row = lead();
    staff.supabase.rpc.mockResolvedValueOnce({ data: [row], error: null });
    const res = await POST(ok());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await fileOf(res)).toBe(leadsCsv([row]));
  });

  it("the database's answer in the dialog's words; the log has the code only, never a reason or a lead", async () => {
    for (const [code, status, error] of [
      ["AD001", 422, "code_needed"],
      ["42501", 403, "refused"],
      ["22023", 400, "invalid"],
      ["57014", 503, "unavailable"],
    ] as const) {
      staff.supabase.rpc.mockResolvedValueOnce({ data: null, error: { code, message: "ann@example.test" } });
      const res = await POST(ok());
      expect(res.status).toBe(status);
      expect(await errorOf(res)).toBe(error);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
    const logged = JSON.stringify((console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls);
    expect(logged).not.toContain("ann@");
    expect(logged).not.toContain(REASON);
  });

  it("a code typed in the dialog is checked with Auth first (L2); a wrong one reads nothing", async () => {
    expect((await POST(ok({ code: " 123 456 " }))).status).toBe(200);
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: "factor", code: "123456" });
    expect(staff.supabase.rpc).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    for (const [answer, status, error] of [
      [{ status: 422, code: "mfa_verification_failed" }, 422, "code_wrong"],
      [{ status: 429, code: "over_request_rate_limit" }, 429, "rate_limited"],
      [{ status: 401, code: "session_expired" }, 401, "expired"],
      [{ status: 500, code: "unexpected_failure" }, 503, "unavailable"],
    ] as const) {
      mfa.listFactors.mockResolvedValueOnce({ data: { totp: [{ id: "factor" }] }, error: null });
      mfa.challengeAndVerify.mockResolvedValueOnce({ data: null, error: { name: "AuthApiError", ...answer } });
      const res = await POST(ok({ code: "654321" }));
      expect([res.status, await errorOf(res)]).toEqual([status, error]);
    }
    const short = await POST(ok({ code: "12345" }));
    expect([short.status, await errorOf(short)]).toEqual([422, "code_format"]);
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("no code typed: nothing is checked with Auth; the database decides whether the last one is recent", async () => {
    expect((await POST(ok({ code: "" }))).status).toBe(200);
    expect(mfa.listFactors).not.toHaveBeenCalled();
  });
});

describe("POST /admin/audit/export (owners only, L10)", () => {
  const LEAD = crypto.randomUUID();
  const AUDIT_ROW = {
    at: "2026-12-10T15:04:00Z",
    action: "status_changed",
    detail: { from: "new", to: "contacted" },
    lead_id: LEAD,
    staff_name: "Staff One",
  };
  const audit = (fields: Record<string, string> = {}) => {
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.set(k, v);
    return new Request("https://admin.example.test/admin/audit/export", { method: "POST", headers: SAME, body });
  };

  it("the filters are read like the page's; no reason is asked; the file has the page's words", async () => {
    staff.supabase.rpc.mockResolvedValueOnce({ data: { rows: [AUDIT_ROW], total: 1, people: [] }, error: null });
    const res = await AUDIT_POST(audit({ action: "status_changed", from: "2026-12-01", lead: "nope", person: "" }));
    expect(res.status).toBe(200);
    expect(staff.supabase.rpc).toHaveBeenCalledWith("admin_audit_export", {
      p_person: undefined,
      p_action: "status_changed",
      p_lead: undefined,
      p_from: "2026-12-01",
      p_to: undefined,
    });
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="audit-log-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const text = await fileOf(res);
    expect(text).toBe(auditCsv([AUDIT_ROW]));
    expect(text.split("\r\n")[1]).toBe(
      `"2026-12-10 09:04","Staff One","Changed the status","New to Contacted","${LEAD}"`,
    );
    expect([res.headers.get("x-audit-rows"), res.headers.get("x-audit-total")]).toEqual(["1", "1"]);
  });

  it("dates the wrong way round are refused before the database; staff are refused", async () => {
    const res = await AUDIT_POST(audit({ from: "2026-12-09", to: "2026-12-01" }));
    expect([res.status, await errorOf(res)]).toEqual([400, "invalid"]);
    staffOrNull.mockResolvedValueOnce({ ...staff, role: "staff" });
    expect((await AUDIT_POST(audit())).status).toBe(403);
    expect(staff.supabase.rpc).not.toHaveBeenCalled();
  });

  it("more entries than the file holds: the answer says how many of how many", async () => {
    staff.supabase.rpc.mockResolvedValueOnce({ data: { rows: [AUDIT_ROW], total: 25000, people: [] }, error: null });
    const res = await AUDIT_POST(audit());
    expect([res.headers.get("x-audit-rows"), res.headers.get("x-audit-total")]).toEqual(["1", "25000"]);
  });

  it("an old code: the dialog is told to ask for a new one", async () => {
    staff.supabase.rpc.mockResolvedValueOnce({ data: null, error: { code: "AD001" } });
    const res = await AUDIT_POST(audit());
    expect([res.status, await errorOf(res)]).toEqual([422, "code_needed"]);
  });
});

describe("the Audit log as a CSV", () => {
  it("formula-safe cells, someone outside the admin, a person's name in the detail", () => {
    const person = crypto.randomUUID();
    const text = auditCsv(
      [
        { at: "2026-12-10T15:04:00Z", action: "deleted", detail: null, lead_id: null, staff_name: null },
        {
          at: "2026-12-10T15:05:00Z",
          action: "member_added",
          detail: { person },
          lead_id: null,
          staff_name: "=HYPERLINK(1)",
        },
      ],
      new Map([[person, "Helper Two"]]),
    );
    const lines = text.split("\r\n");
    expect(lines[0]).toBe("\uFEFF" + '"When","Person","Action","Detail","Lead ID"');
    expect(lines[1]).toContain('"outside the admin","Deleted a lead"');
    expect(lines[2]).toContain(`"'=HYPERLINK(1)"`);
    expect(lines[2]).toContain("Helper Two");
    expect(auditFileName(new Date("2026-12-10T03:00:00Z"))).toBe("audit-log-2026-12-09.csv");
  });
});
