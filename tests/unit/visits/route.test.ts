import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The /v route (src/app/v/route.ts, docs/admin-v2-plan.md G2 to G4, L7): the same empty
 * 204 for every request, never cached, no cookie; a counted visit is written after the
 * answer, with the publishable key and the server's token, never the secret key.
 * Stand-in values only: the "database" is a fetch stand-in; no request leaves the test.
 */

vi.mock("server-only", () => ({}));
const later: (() => unknown)[] = [];
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void later.push(fn) }));
let on = true;
vi.mock("@/lib/visits/hosts", () => ({
  counterOn: () => on,
  liveHosts: () => ["www.shafiqhasancpa.com", "shafiqhasancpa.com"],
}));

const TOKEN = `stand-in-token-${crypto.randomUUID()}`;
const SECRET = `stand-in-secret-${crypto.randomUUID()}`;
const PUBLISHABLE = `stand-in-publishable-${crypto.randomUUID()}`;
const IP = "203.0.113.7";
const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1";

const beacon = (init: { method?: string; query?: string; headers?: Record<string, string> } = {}) =>
  new Request(`https://www.shafiqhasancpa.com/v${init.query ?? "?p=%2Fservices%2Ftax&r=google&e=1"}`, {
    method: init.method ?? "GET",
    headers: {
      host: "www.shafiqhasancpa.com",
      "sec-fetch-site": "same-origin",
      "sec-fetch-mode": "cors",
      "sec-fetch-dest": "empty",
      "x-visit": "1",
      referer: "https://www.shafiqhasancpa.com/services/tax",
      "user-agent": UA,
      "x-real-ip": IP,
      ...init.headers,
    },
  });

const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
const errors = vi.spyOn(console, "error").mockImplementation(() => {});

async function load() {
  vi.resetModules();
  return import("@/app/v/route");
}
function expectEmpty204(res: Response) {
  expect(res.status).toBe(204);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(res.headers.get("set-cookie")).toBeNull();
  expect(res.body).toBeNull();
}

beforeEach(() => {
  later.length = 0;
  on = true;
  fetchMock.mockClear();
  errors.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.stub.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE);
  vi.stubEnv("SUPABASE_SECRET_KEY", SECRET);
  vi.stubEnv("VISIT_TOKEN", TOKEN);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("/v while the counter is off (the default)", () => {
  it("answers the beacon's own request with an empty 204 and writes nothing", async () => {
    on = false;
    const { GET } = await load();
    expectEmpty204(GET(beacon()));
    expect(later).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("/v while the counter is on", () => {
  it("answers at once, then writes after the answer: record_visit with the publishable key and the token, never the secret key", async () => {
    const { GET } = await load();
    expectEmpty204(GET(beacon()));
    expect(fetchMock).not.toHaveBeenCalled(); // nothing before the answer
    expect(later).toHaveLength(1);
    await later[0]();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://supabase.stub.test/rest/v1/rpc/record_visit");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers).toEqual({ apikey: PUBLISHABLE, "Content-Type": "application/json" });
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      p_token: TOKEN,
      p_path: "/services/tax",
      p_source: "google",
      p_entry: true,
      p_visitor: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    const sent = JSON.stringify([url, init]);
    expect(sent).not.toContain(SECRET);
    expect(sent).not.toContain(IP);
    expect(sent).not.toContain("iPhone");
  });

  it("answers every refused request the same way and writes nothing", async () => {
    const { GET } = await load();
    for (const r of [
      beacon({ headers: { "sec-fetch-site": "cross-site" } }),
      beacon({ headers: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" } }),
      beacon({ headers: { host: "preview.vercel.app" } }),
      beacon({ query: "?p=%2Fadmin%2Fleads&r=direct&e=0" }),
      beacon({ query: "?p=%2F&r=google&e=1&extra=1" }),
    ]) {
      expectEmpty204(GET(r));
    }
    expect(later).toHaveLength(0);
  });

  it("HEAD never runs the GET handler and counts nothing", async () => {
    const { HEAD } = await load();
    expectEmpty204(HEAD());
    expect(later).toHaveLength(0);
  });

  it("a failed write is logged with a short code only: never the token, the page, an address or a browser string", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    const { GET } = await load();
    GET(beacon());
    await later[0]();
    expect(errors).toHaveBeenCalledWith("[visits] record failed (http:401)");
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    GET(beacon());
    await later[1]();
    expect(errors).toHaveBeenLastCalledWith("[visits] record failed (network)");
    const logged = JSON.stringify(errors.mock.calls);
    for (const s of [TOKEN, PUBLISHABLE, IP, "/services/tax", "iPhone"]) expect(logged).not.toContain(s);
  });

  it("without VISIT_TOKEN nothing is sent, and it says so once, by name", async () => {
    vi.stubEnv("VISIT_TOKEN", "");
    const { GET } = await load();
    GET(beacon());
    GET(beacon());
    await later[0]();
    await later[1]();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(errors.mock.calls).toEqual([["[visits] not configured (missing variable)"]]);
  });
});
