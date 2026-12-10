import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const env = { turnstileSecret: "test-secret" as string | undefined };
vi.mock("@/lib/forms/env", () => ({ formEnv: () => env }));

const { verifyTurnstile, TURNSTILE_HOSTNAMES } = await import("@/lib/forms/turnstile");

/*
 * Server-side Turnstile check (docs/06-SECURITY.md → "Forms"): success alone is not
 * enough; the token must come from one of the live site's hostnames and carry this
 * form's action. Cloudflare's siteverify is replaced by a fake fetch.
 */
const fetchMock = vi.fn();
const answer = (body: Record<string, unknown>, status = 200) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const ok = { success: true, hostname: "shafiqhasancpa.com", action: "lead-contact", "error-codes": [] };

beforeEach(() => {
  env.turnstileSecret = "test-secret";
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("verifyTurnstile", () => {
  it("the hostname list is exactly the live site's three hostnames", () => {
    expect(TURNSTILE_HOSTNAMES).toEqual(["shafiqhasancpa.com", "www.shafiqhasancpa.com", "dev.shafiqhasancpa.com"]);
  });

  it("accepts a good token from each of those hostnames, for its own form", async () => {
    for (const hostname of TURNSTILE_HOSTNAMES) {
      answer({ ...ok, hostname });
      expect(await verifyTurnstile("token", "203.0.113.7", "lead-contact")).toBe(true);
    }
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const body = init.body as URLSearchParams;
    expect(body.get("secret")).toBe("test-secret");
    expect(body.get("response")).toBe("token");
    expect(body.get("remoteip")).toBe("203.0.113.7");
  });

  it.each([
    ["Cloudflare's testing keys (example.com, no action)", { success: true, hostname: "example.com" }],
    ["another site's hostname", { ...ok, hostname: "evil.example" }],
    ["a look-alike hostname", { ...ok, hostname: "shafiqhasancpa.com.evil.example" }],
    ["a vercel.app preview hostname", { ...ok, hostname: "shafiq-hasan-cpa-pllc.vercel.app" }],
    ["no hostname", { success: true, action: "lead-contact" }],
    ["no action", { success: true, hostname: "shafiqhasancpa.com" }],
    ["another form's action", { ...ok, action: "lead-home" }],
    ["an action in other case", { ...ok, action: "LEAD-CONTACT" }],
    ["success false", { ...ok, success: false, "error-codes": ["invalid-input-response"] }],
    ["success as a string", { ...ok, success: "true" }],
  ])("refuses %s", async (_what, body) => {
    answer(body);
    expect(await verifyTurnstile("token", null, "lead-contact")).toBe(false);
  });

  it("refuses without calling Cloudflare when the secret, the token or the action is missing", async () => {
    env.turnstileSecret = undefined;
    expect(await verifyTurnstile("token", null, "lead-contact")).toBe(false);
    env.turnstileSecret = "test-secret";
    expect(await verifyTurnstile("", null, "lead-contact")).toBe(false);
    expect(await verifyTurnstile("token", null, "")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses on an HTTP error, a network error or a body that is not JSON", async () => {
    answer(ok, 500);
    expect(await verifyTurnstile("token", null, "lead-contact")).toBe(false);
    fetchMock.mockRejectedValue(new Error("network"));
    expect(await verifyTurnstile("token", null, "lead-contact")).toBe(false);
    fetchMock.mockResolvedValue(new Response("not json", { status: 200 }));
    expect(await verifyTurnstile("token", null, "lead-contact")).toBe(false);
  });
});
