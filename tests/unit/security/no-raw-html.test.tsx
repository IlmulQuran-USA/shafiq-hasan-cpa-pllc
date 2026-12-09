import { ESLint } from "eslint";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JsonLd } from "@/components/layout/json-ld";

/*
 * The public CSP allows inline scripts (docs/06-SECURITY.md → accepted risk), so raw
 * HTML must never reach a page: the lint rule refuses every raw-HTML sink outside the
 * JSON-LD component, and the JSON-LD output is escaped.
 */
const eslint = new ESLint();
const errorsIn = async (code: string, filePath: string) =>
  (await eslint.lintText(code, { filePath })).flatMap((r) => r.messages.filter((m) => m.ruleId === "no-restricted-syntax"));

describe("lint: no raw HTML outside the JSON-LD component", () => {
  it("refuses dangerouslySetInnerHTML, innerHTML, insertAdjacentHTML and document.write", { timeout: 60_000 }, async () => {
    const samples = [
      `export const A = () => <div dangerouslySetInnerHTML={{ __html: "x" }} />;`,
      `import { createElement } from "react"; export const B = () => createElement("div", { dangerouslySetInnerHTML: { __html: "x" } });`,
      `export function c(el: HTMLElement) { el.innerHTML = "x"; }`,
      `export function d(el: HTMLElement) { el.outerHTML = "x"; }`,
      `export function e(el: HTMLElement) { el.insertAdjacentHTML("beforeend", "x"); }`,
      `export function f() { document.write("x"); }`,
    ];
    for (const code of samples) {
      expect(await errorsIn(code, "src/components/sections/sample.tsx"), code).toHaveLength(1);
    }
  });

  it("allows the JSON-LD component, and the real file passes", { timeout: 60_000 }, async () => {
    const [result] = await eslint.lintFiles(["src/components/layout/json-ld.tsx"]);
    expect(result.errorCount).toBe(0);
    expect(await errorsIn(`export const A = () => <div dangerouslySetInnerHTML={{ __html: "x" }} />;`, "src/components/layout/json-ld.tsx")).toEqual([]);
  });
});

describe("JSON-LD output", () => {
  it("cannot close its script tag or open a comment, whatever the content holds", () => {
    const data = { name: "</script><script>alert(1)</script>", note: "<!-- x -->", tag: "<b>&amp;</b>" };
    const html = renderToStaticMarkup(<JsonLd data={data} />);
    expect(html.startsWith('<script type="application/ld+json">')).toBe(true);
    expect(html.endsWith("</script>")).toBe(true);
    const body = html.slice('<script type="application/ld+json">'.length, -"</script>".length);
    expect(body).not.toContain("<");
    expect(JSON.parse(body)).toEqual(data);
  });
});
