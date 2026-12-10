import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

/*
 * The CI shards (scripts/lighthouse-shard.mjs). Each shard's config is lighthouserc.json
 * with only its share of the URLs, its own output folder, and the warm-up server
 * (scripts/lighthouse-serve.mjs: each route requested once before it is measured).
 * Everything that makes up the measurement and the budget stays exactly as it is.
 */

const dir = mkdtempSync(path.join(tmpdir(), "lh-shard-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

type Rc = {
  ci: { collect: Record<string, unknown> & { url: string[] }; assert: unknown; upload: Record<string, unknown> };
};
const base = JSON.parse(readFileSync("lighthouserc.json", "utf8")) as Rc;

function shard(n: number, total: number, ...extra: string[]) {
  const out = path.join(dir, `rc-${n}-${total}.json`);
  execFileSync(process.execPath, ["scripts/lighthouse-shard.mjs", String(n), String(total), out, ...extra]);
  return { out, rc: JSON.parse(readFileSync(out, "utf8")) as Rc };
}

describe("lighthouse-shard.mjs", () => {
  it("the shards measure every route exactly once", () => {
    const urls = [shard(1, 2), shard(2, 2)].flatMap((s) => s.rc.ci.collect.url);
    expect([...urls].sort()).toEqual([...base.ci.collect.url].sort());
  });

  it("only the URLs, the output folder and the warm-up server change; runs, settings and assertions do not", () => {
    const { out, rc } = shard(1, 2);
    expect(rc.ci.assert).toEqual(base.ci.assert);
    const without = (c: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(c).filter(([k]) => !["url", "startServerCommand", "startServerReadyTimeout"].includes(k)),
      );
    const { startServerCommand, startServerReadyTimeout } = rc.ci.collect;
    expect(without(rc.ci.collect)).toEqual(without(base.ci.collect));
    expect(startServerCommand).toBe(`node scripts/lighthouse-serve.mjs ${JSON.stringify(out)}`);
    expect(startServerReadyTimeout).toBeGreaterThanOrEqual(Number(base.ci.collect.startServerReadyTimeout));
    expect(rc.ci.upload).toEqual({ ...base.ci.upload, outputDir: ".lighthouseci/reports-1" });
  });

  it("--paths keeps only those routes (the photos job)", () => {
    const { rc } = shard(1, 1, "--paths=/,/about,/services/tax");
    expect(rc.ci.collect.url.map((u) => new URL(u).pathname)).toEqual(["/", "/about", "/services/tax"]);
  });
});
