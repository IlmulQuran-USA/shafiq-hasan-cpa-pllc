import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validCallback, validContact, validHome } from "./fixtures";

/*
 * Every branch of the Server Action, with the outside services mocked at the module
 * boundary: nothing here sends an email, calls Cloudflare or writes to Supabase.
 */

vi.mock("server-only", () => ({}));

class Redirect extends Error {
  constructor(public url: string) {
    super(`NEXT_REDIRECT ${url}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }),
}));

const sendLeadEmail = vi.fn();
const storeLead = vi.fn();
const verifyTurnstile = vi.fn();
vi.mock("@/lib/forms/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/forms/email")>()),
  sendLeadEmail: (...args: unknown[]) => sendLeadEmail(...args),
}));
vi.mock("@/lib/forms/store", () => ({ storeLead: (...args: unknown[]) => storeLead(...args) }));
vi.mock("@/lib/forms/turnstile", () => ({ verifyTurnstile: (...args: unknown[]) => verifyTurnstile(...args) }));

const { submitLead } = await import("@/actions/submit-lead");

const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);
const envelope = { website: "", elapsed: 10_000, token: "XXXX.DUMMY.TOKEN.XXXX" };

/** Runs the action; a redirect comes back as { redirect: url }. */
async function run(input: unknown) {
  try {
    return await submitLead(input);
  } catch (e) {
    if (e instanceof Redirect) return { redirect: e.url };
    throw e;
  }
}

let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  sendLeadEmail.mockReset().mockResolvedValue({ ok: true });
  storeLead.mockReset().mockResolvedValue({ ok: true });
  verifyTurnstile.mockReset().mockResolvedValue(true);
  errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  errorLog.mockRestore();
});

const nothingHappened = () => {
  expect(verifyTurnstile).not.toHaveBeenCalled();
  expect(sendLeadEmail).not.toHaveBeenCalled();
  expect(storeLead).not.toHaveBeenCalled();
};

describe("submitLead: step 1, bots get a pretend success and nothing is stored", () => {
  it("honeypot filled → /thank-you, nothing checked, sent or stored", async () => {
    expect(await run({ ...validContact, ...envelope, website: "https://spam.example" })).toEqual({ redirect: "/thank-you" });
    nothingHappened();
  });

  it("sent under 3 seconds after the form showed → /thank-you, nothing sent or stored", async () => {
    expect(await run({ ...validHome, ...envelope, elapsed: 2_999 })).toEqual({ redirect: "/thank-you" });
    nothingHappened();
  });

  it("no fill time, a fill time that is not a number or is negative, or no honeypot field at all → treated as a bot", async () => {
    for (const bad of [{ elapsed: undefined }, { elapsed: "10000" }, { elapsed: Number.NaN }, { elapsed: -5_000 }, { website: undefined }]) {
      expect(await run({ ...validHome, ...envelope, ...bad })).toEqual({ redirect: "/thank-you" });
    }
    nothingHappened();
  });

  it("the bot check runs before validation (an invalid bot submission still looks accepted)", async () => {
    expect(await run({ ...envelope, website: "x", form: "nope" })).toEqual({ redirect: "/thank-you" });
    nothingHappened();
  });
});

describe("submitLead: step 2, validation", () => {
  it("invalid fields → field error codes; no Turnstile call, nothing sent or stored", async () => {
    const result = await run({ ...validContact, ...envelope, email: "nope", service: "Something else" });
    expect(result).toEqual({ status: "invalid", fields: { email: "email", service: "choose" } });
    nothingHappened();
  });

  it("not an object at all → treated as a bot (no honeypot field), nothing happens", async () => {
    for (const input of [null, "text", 42, []]) {
      const result = await run(input);
      expect(result).toEqual({ redirect: "/thank-you" }); // no honeypot field: treated as a bot
    }
    nothingHappened();
  });
});

describe("submitLead: step 3, Turnstile", () => {
  it("Cloudflare says no → verify_failed; nothing sent or stored", async () => {
    verifyTurnstile.mockResolvedValue(false);
    expect(await run({ ...validCallback, ...envelope })).toEqual({ status: "verify_failed" });
    expect(verifyTurnstile).toHaveBeenCalledWith("XXXX.DUMMY.TOKEN.XXXX", "203.0.113.7", "lead-callback");
    expect(sendLeadEmail).not.toHaveBeenCalled();
    expect(storeLead).not.toHaveBeenCalled();
  });

  it("asks Cloudflare for each form's own action", async () => {
    for (const [lead, action] of [
      [validContact, "lead-contact"],
      [validHome, "lead-home"],
      [validCallback, "lead-callback"],
    ] as const) {
      verifyTurnstile.mockClear();
      await run({ ...lead, ...envelope });
      expect(verifyTurnstile).toHaveBeenCalledWith(expect.any(String), "203.0.113.7", action);
    }
  });

  it("missing, empty or oversized token → verify_failed without calling Cloudflare", async () => {
    for (const token of [undefined, "", 123, "x".repeat(2049)]) {
      expect(await run({ ...validCallback, ...envelope, token })).toEqual({ status: "verify_failed" });
    }
    nothingHappened();
  });
});

describe("submitLead: steps 4–6, email first, then the database", () => {
  it("both succeed → email, then insert, then /thank-you", async () => {
    const order: string[] = [];
    sendLeadEmail.mockImplementation(async () => (order.push("email"), { ok: true }));
    storeLead.mockImplementation(async () => (order.push("db"), { ok: true }));
    expect(await run({ ...validContact, ...envelope })).toEqual({ redirect: "/thank-you" });
    expect(order).toEqual(["email", "db"]);
    // The email is the built one; the stored lead is the validated one (no envelope fields).
    expect(sendLeadEmail.mock.calls[0][0].subject).toBe("New website request: Contact page form, Ada Lovelace");
    expect(storeLead.mock.calls[0][0]).toEqual(validContact);
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("email fails, database works → still /thank-you; the failure is logged without the lead", async () => {
    sendLeadEmail.mockResolvedValue({ ok: false, reason: "resend:validation_error" });
    expect(await run({ ...validHome, ...envelope })).toEqual({ redirect: "/thank-you" });
    expect(storeLead).toHaveBeenCalledOnce();
    expect(errorLog).toHaveBeenCalledWith("[submitLead] lead email not sent (resend:validation_error)");
  });

  it("email works, database fails → still /thank-you; the failure is logged without the lead", async () => {
    storeLead.mockResolvedValue({ ok: false, reason: "db:23514" });
    expect(await run({ ...validHome, ...envelope })).toEqual({ redirect: "/thank-you" });
    expect(errorLog).toHaveBeenCalledWith("[submitLead] lead not stored (db:23514)");
  });

  it("both fail → send_failed (the form shows the phone number)", async () => {
    sendLeadEmail.mockResolvedValue({ ok: false, reason: "email-not-configured" });
    storeLead.mockResolvedValue({ ok: false, reason: "db-not-configured" });
    expect(await run({ ...validCallback, ...envelope })).toEqual({ status: "send_failed" });
    expect(errorLog).toHaveBeenCalledTimes(2);
  });

  it("nothing a visitor typed ever reaches the log", async () => {
    sendLeadEmail.mockResolvedValue({ ok: false, reason: "resend:error" });
    storeLead.mockResolvedValue({ ok: false, reason: "db:error" });
    await run({ ...validContact, ...envelope });
    const logged = JSON.stringify(errorLog.mock.calls);
    for (const value of ["Ada", "Lovelace", "ada@example.com", "555-0100", "Hello", "DUMMY"]) {
      expect(logged).not.toContain(value);
    }
  });
});
