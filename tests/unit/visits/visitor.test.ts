import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { visitorValue } = await import("@/lib/visits/visitor");
const { visitEnvProblems } = await import("@/lib/visits/launch-guard");

/* L8: the value for a person that leaves the server (docs/admin-v2-plan.md G3). */

const TOKEN = `stand-in-${crypto.randomUUID()}`;
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1";
const NOON = new Date("2026-12-11T18:00:00Z"); // Dec 11, noon Central

describe("visitorValue", () => {
  it("is 64 hex characters that hold neither the address nor the browser string", () => {
    const v = visitorValue(TOKEN, "203.0.113.7", UA, NOON)!;
    expect(v).toMatch(/^[0-9a-f]{64}$/);
    expect(v).not.toContain(Buffer.from("203.0.113.7").toString("hex"));
    // Keyed: not the plain SHA-256 of what it is made from, which anyone could rebuild.
    expect(v).not.toBe(createHash("sha256").update(`2026-12-11\n203.0.113.7\n${UA}`).digest("hex"));
  });

  it("is the same for the same person on the same Central day, and differs the next day, by person and by token", () => {
    const a = visitorValue(TOKEN, "203.0.113.7", UA, NOON);
    expect(visitorValue(TOKEN, "203.0.113.7", UA, new Date("2026-12-12T05:59:00Z"))).toBe(a); // 11:59 pm Central
    expect(visitorValue(TOKEN, "203.0.113.7", UA, new Date("2026-12-12T06:00:00Z"))).not.toBe(a); // midnight Central
    expect(visitorValue(TOKEN, "203.0.113.8", UA, NOON)).not.toBe(a);
    expect(visitorValue(TOKEN, "203.0.113.7", `${UA} x`, NOON)).not.toBe(a);
    expect(visitorValue(`${TOKEN}-other`, "203.0.113.7", UA, NOON)).not.toBe(a);
  });

  it("without an address there is no value (the visit still counts, the person does not)", () => {
    expect(visitorValue(TOKEN, null, UA, NOON)).toBeNull();
  });
});

describe("visitEnvProblems: the launch guard for the counter", () => {
  const good = "a".repeat(43);
  it("asks nothing while the counter is off", () => {
    expect(visitEnvProblems({}, "off")).toEqual([]);
  });
  it("needs VISIT_TOKEN of 32 random bytes when it is on, and names it without its value", () => {
    expect(visitEnvProblems({}, "on")).toEqual(["VISIT_TOKEN is not set (visit counter is on)."]);
    const short = visitEnvProblems({ VISIT_TOKEN: "short-secret-value" }, "on");
    expect(short).toHaveLength(1);
    expect(short[0]).not.toContain("short-secret-value");
    expect(visitEnvProblems({ VISIT_TOKEN: good }, "on")).toEqual([]);
  });
});
