import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * recordLeadCountry (src/lib/visits/record.ts, Admin v3): one call to record_lead_country
 * with the publishable key and the counter's token; only the country is sent. Stand-in
 * values only: the "database" is a fetch stand-in.
 */
vi.mock("server-only", () => ({}));

const TOKEN = `stand-in-token-${crypto.randomUUID()}`;
const SECRET = `stand-in-secret-${crypto.randomUUID()}`;
const PUBLISHABLE = `stand-in-publishable-${crypto.randomUUID()}`;
const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
const errors = vi.spyOn(console, "error").mockImplementation(() => {});

async function load() {
  vi.resetModules();
  return import("@/lib/visits/record");
}

beforeEach(() => {
  fetchMock.mockClear();
  errors.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.stub.test/");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE);
  vi.stubEnv("SUPABASE_SECRET_KEY", SECRET);
  vi.stubEnv("VISIT_TOKEN", TOKEN);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("recordLeadCountry", () => {
  it("posts the token and the country only, with the publishable key, never the secret key", async () => {
    const { recordLeadCountry } = await load();
    await recordLeadCountry("US");
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://supabase.stub.test/rest/v1/rpc/record_lead_country");
    expect(init.headers).toEqual({ apikey: PUBLISHABLE, "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({ p_token: TOKEN, p_country: "US" });
    expect(JSON.stringify([url, init])).not.toContain(SECRET);
  });

  it("without the token or the address nothing is sent", async () => {
    vi.stubEnv("VISIT_TOKEN", "");
    await (await load()).recordLeadCountry("US");
    vi.stubEnv("VISIT_TOKEN", TOKEN);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    await (await load()).recordLeadCountry("US");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a failure is logged with a short code only: never the token or the country", async () => {
    const { recordLeadCountry } = await load();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    await recordLeadCountry("BD");
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await recordLeadCountry("BD");
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("t"), { name: "TimeoutError" }));
    await recordLeadCountry("BD");
    expect(errors.mock.calls).toEqual([
      ["[visits] lead country failed (http:401)"],
      ["[visits] lead country failed (network)"],
      ["[visits] lead country failed (timeout)"],
    ]);
    const logged = JSON.stringify(errors.mock.calls);
    for (const s of [TOKEN, PUBLISHABLE, "BD"]) expect(logged).not.toContain(s);
  });
});
