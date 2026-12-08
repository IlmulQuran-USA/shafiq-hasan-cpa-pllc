import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import realSite from "../../../content/site.json";
import { SERVICE_SLUGS } from "@/lib/content/schema";

/*
 * The five service pages are explicit static route files, not one /services/[slug]
 * route (owner decision 2026-12-08): an unknown /services/… address gets the static
 * 404 and no server code runs. These checks keep the route files, the content files,
 * the schema's slug list and the Services menu in step.
 */

const root = process.cwd();
const contentDir = path.join(root, "content/pages/services");
const routesDir = path.join(root, "src/app/(site)/services");

const contentSlugs = readdirSync(contentDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""))
  .sort();
const routeSlugs = readdirSync(routesDir)
  .filter((d) => statSync(path.join(routesDir, d)).isDirectory())
  .sort();

describe("service routes", () => {
  it("every file in content/pages/services has a route, and every route has a file", () => {
    expect(routeSlugs).toEqual(contentSlugs);
  });

  it("each route renders its own page through the shared ServicePage, with its own metadata", () => {
    for (const slug of routeSlugs) {
      const file = path.join(routesDir, slug, "page.tsx");
      expect(existsSync(file), file).toBe(true);
      const source = readFileSync(file, "utf8");
      expect(source, slug).toContain(`<ServicePage pageKey="services/${slug}" />`);
      expect(source, slug).toContain(`serviceMetadata("services/${slug}")`);
    }
  });

  it("no dynamic [slug] route is left under /services", () => {
    expect(readdirSync(routesDir).filter((d) => d.startsWith("["))).toEqual([]);
  });

  it("the schema's slug list and the Services menu name the same five pages", () => {
    expect([...SERVICE_SLUGS].sort()).toEqual(contentSlugs);
    const services = realSite.nav.find((item) => item.page === "services");
    const menu = (services?.children ?? []).map((c) => c.page.replace(/^services\//, "")).sort();
    expect(menu).toEqual(contentSlugs);
  });
});
