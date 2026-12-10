import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { isPhone, open, revealed, scrollThrough, settled } from "./helpers";
import { PUBLIC_ROUTES } from "./routes";

/*
 * Accessibility of the public site (DESIGN.md §12), in Chromium and WebKit at 375
 * and 1440:
 * - axe (WCAG 2.0, 2.1 and 2.2, levels A and AA) on every public route once every
 *   section has appeared, and with each popover open and each form showing errors:
 *   no violation of any impact;
 * - tap targets on the whole page (top bar, header, page, footer, bottom bar): at
 *   least 44×44 on phones and 24×24 on desktops;
 * - a keyboard pass: skip link, focus order and a visible, unhidden focus on every
 *   route, the popovers, the three forms and their errors, the map and the booking
 *   section;
 * - reduced motion: nothing moves or scales, only fades remain.
 *
 * Tab-order checks run in Chromium only: WebKit, like Safari, skips links on Tab
 * unless the person turns that on in the browser's settings, which a page cannot change.
 */

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoAxeViolations(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  const found = violations.map((v) => `[${v.impact}] ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(found.filter((f) => /^\[(serious|critical)\]/.test(f)), `${where}: serious or critical`).toEqual([]);
  expect(found, `${where}: any impact`).toEqual([]);
}

/** Every visible link, button, summary, field and choice row on the page that is smaller than the minimum. */
async function smallTargets(page: Page) {
  return page.evaluate((phone) => {
    const min = phone ? 44 : 24;
    const controls = [...document.querySelectorAll("a[href], button, summary, select, textarea, input:not([type=hidden])")];
    return controls
      .filter((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: false }))
      .map((el) => {
        // A checkbox or radio is tapped through its label row; a whole card that is a link counts as one target.
        const target = (el.matches("input[type=checkbox], input[type=radio]") && el.closest("label")) || el.closest(".card:has(.card-link)") || el;
        const r = target.getBoundingClientRect();
        return { el: `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`, w: Math.round(r.width), h: Math.round(r.height) };
      })
      .filter((t) => t.w < min || t.h < min)
      .map((t) => `${t.el} ${t.w}×${t.h}`);
  }, isPhone(page));
}

/** Open a page and let every scroll reveal play, then go back to the top: what a reader has seen. */
async function readThrough(page: Page, url: string) {
  const errors = await open(page, url);
  await scrollThrough(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await settled(page);
  return errors;
}

const isOpen = (popover: Locator) => popover.evaluate((el) => el.matches(":popover-open"));
const chromiumOnly = () => test.skip(test.info().project.name.startsWith("webkit"), "Tab skips links in WebKit by default (see the note at the top)");

test.describe("every public route", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`${route.path}: axe finds nothing; every tap target is large enough`, async ({ page }) => {
      await readThrough(page, route.path);
      await expectNoAxeViolations(page, route.path);
      expect(await smallTargets(page), route.path).toEqual([]);
    });
  }
});

test.describe("axe in every state", () => {
  test("the mobile menu, open", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) > 1080, "the menu button shows at 1080px and below");
    await readThrough(page, "/");
    await page.locator('button[popovertarget="mobile-menu"]:not([popovertargetaction])').click();
    await expect.poll(() => isOpen(page.locator("#mobile-menu"))).toBe(true);
    await settled(page);
    await expectNoAxeViolations(page, "mobile menu open");
    expect(await smallTargets(page)).toEqual([]);
  });

  test("the Services dropdown, open", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) <= 1080, "desktop menu only");
    await readThrough(page, "/");
    await page.locator('button[popovertarget="services-menu"]').click();
    await expect.poll(() => isOpen(page.locator("#services-menu"))).toBe(true);
    await settled(page);
    await expectNoAxeViolations(page, "Services dropdown open");
  });

  test("search, open, with results and with none", async ({ page }) => {
    await readThrough(page, "/");
    const panel = page.locator("#site-search");
    await page.locator('button[popovertarget="site-search"]:not([popovertargetaction])').click();
    await expect.poll(() => isOpen(panel)).toBe(true);
    await panel.getByRole("searchbox").fill("tax");
    await expect(panel.getByRole("link").first()).toBeVisible();
    await settled(page);
    await expectNoAxeViolations(page, "search with results");
    expect(await smallTargets(page)).toEqual([]);
    await panel.getByRole("searchbox").fill("zzzz");
    await expect(panel.getByText("No pages found.")).toBeVisible();
    await expectNoAxeViolations(page, "search with no result");
  });

  for (const { url, button } of [
    { url: "/contact", button: "Send Message" },
    { url: "/", button: "Send Message" },
    { url: "/free-consultation", button: "Request a Call" },
  ]) {
    test(`${url}: the form showing its errors`, async ({ page }) => {
      await readThrough(page, url);
      const form = page.locator('[data-section="contact_form"] form');
      await revealed(form);
      const send = form.getByRole("button", { name: button });
      await send.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await send.click();
      await expect(form.getByRole("alert")).toBeVisible();
      await settled(page);
      await expectNoAxeViolations(page, `${url} form errors`);
      expect(await smallTargets(page)).toEqual([]);
    });
  }
});

test.describe("keyboard", () => {
  test("skip link: the first Tab shows it; Enter moves focus to the page content", async ({ page }) => {
    chromiumOnly();
    await open(page, "/about");
    await page.keyboard.press("Tab");
    const skip = page.locator("a.skip-link");
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    const box = (await skip.boundingBox())!;
    expect(box.width).toBeGreaterThan(40);
    expect(box.height).toBeGreaterThanOrEqual(isPhone(page) ? 44 : 24);
    await page.keyboard.press("Enter");
    await expect(page.locator("main#main")).toBeFocused();
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.querySelector("main")!.contains(document.activeElement))).toBe(true);
  });

  for (const route of PUBLIC_ROUTES) {
    test(`${route.path}: Tab visits everything in reading order, each focus visible and not hidden`, async ({ page }) => {
      chromiumOnly();
      await readThrough(page, route.path);
      expect(await page.locator("[tabindex]:not([tabindex='-1']):not([tabindex='0'])").count(), "no positive tabindex").toBe(0);

      const stops: { region: number; what: string; ring: boolean; covered: string | null }[] = [];
      for (let i = 0; i < 250; i++) {
        await page.keyboard.press("Tab");
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const regions = [".skip-link", ".preview-bar", ".top-bar", "header.site-header", "main", "footer", ".bottom-bar"];
          const region = regions.findIndex((sel) => el.closest(sel));
          // The ring is on the element, or on the whole card when the card's title link is focused.
          const ringOn = (node: Element) => {
            const style = getComputedStyle(node);
            return (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== "none";
          };
          const card = el.matches(".card-link") ? el.closest(".card") : null;
          const ring = ringOn(el) || (!!card && ringOn(card));
          // WCAG 2.4.11: the focused element is not hidden by the sticky header or the bottom bar.
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 10));
          const covered = hit && !el.contains(hit) && !hit.contains(el) ? (hit.closest("header, .bottom-bar, .top-bar")?.className ?? hit.tagName) : null;
          return { region, what: `${el.tagName.toLowerCase()} "${(el.textContent ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 30)}"`, ring, covered };
        });
        if (!stop) break;
        if (stops.length > 0 && stops[0].what === stop.what && stops[0].region === stop.region) break; // wrapped around
        stops.push(stop);
      }

      expect(stops.length, "something to Tab to").toBeGreaterThan(5);
      expect(stops.filter((s) => s.region === 4).length, "stops inside the page content").toBeGreaterThan(0);
      expect(stops.filter((s) => s.region < 0).map((s) => s.what), "every stop is in a known part of the page").toEqual([]);
      const backwards = stops.flatMap((s, i) => (i > 0 && s.region < stops[i - 1].region ? [`${stops[i - 1].what} → ${s.what}`] : []));
      expect(backwards, "top bar, header, page, footer, bottom bar: in that order").toEqual([]);
      expect(stops.filter((s) => !s.ring).map((s) => s.what), "a visible focus ring on every stop").toEqual([]);
      expect(stops.filter((s) => s.covered).map((s) => `${s.what} under ${s.covered}`), "no focus hidden").toEqual([]);
    });
  }

  test("mobile menu: Enter opens it, Tab goes into it, Escape closes it and returns focus", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) > 1080, "the menu button shows at 1080px and below");
    chromiumOnly();
    await open(page, "/about");
    const button = page.locator('button[popovertarget="mobile-menu"]:not([popovertargetaction])');
    const menu = page.locator("#mobile-menu");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => isOpen(menu)).toBe(true);
    await page.keyboard.press("Tab");
    expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(menu)).toBe(false);
    await expect(button).toBeFocused();
  });

  test("Services dropdown: Enter opens it, Tab reaches the five services, Escape returns focus", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) <= 1080, "desktop menu only");
    chromiumOnly();
    await open(page, "/about");
    const toggle = page.locator('button[popovertarget="services-menu"]');
    const panel = page.locator("#services-menu");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => isOpen(panel)).toBe(true);
    const reached: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      if (await panel.evaluate((el) => el.contains(document.activeElement))) reached.push(await page.evaluate(() => document.activeElement!.textContent!.trim()));
    }
    expect(reached.length).toBeGreaterThanOrEqual(5);
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(panel)).toBe(false);
  });

  test("search: Enter opens it with the box focused, Tab reaches a result, Enter follows it", async ({ page }) => {
    chromiumOnly();
    await open(page, "/about");
    const button = page.locator('button[popovertarget="site-search"]:not([popovertargetaction])');
    const panel = page.locator("#site-search");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => isOpen(panel)).toBe(true);
    await expect(panel.getByRole("searchbox")).toBeFocused();
    await page.keyboard.type("payroll");
    const result = panel.getByRole("link", { name: /Payroll Services/ });
    await expect(result).toBeVisible();
    for (let i = 0; i < 5 && !(await result.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(result).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/services\/payroll$/);
    await expect.poll(() => isOpen(panel)).toBe(false);

    await button.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => isOpen(panel)).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(panel)).toBe(false);
    await expect(button).toBeFocused();
  });

  for (const { url, button, first } of [
    { url: "/contact", button: "Send Message", first: "First name" },
    { url: "/", button: "Send Message", first: "Name" },
    { url: "/free-consultation", button: "Request a Call", first: "Name" },
  ]) {
    test(`${url}: the form by keyboard alone: Tab reaches the button, Enter shows the errors and focuses the first`, async ({ page }) => {
      chromiumOnly();
      await open(page, url);
      const form = page.locator('[data-section="contact_form"] form');
      await revealed(form);
      const firstField = form.getByRole("textbox", { name: first, exact: true });
      await firstField.focus();
      const send = form.getByRole("button", { name: button });
      const visited: string[] = [];
      for (let i = 0; i < 40 && !(await send.evaluate((el) => el === document.activeElement)); i++) {
        await page.keyboard.press("Tab");
        visited.push(await page.evaluate(() => (document.activeElement as HTMLInputElement).name || document.activeElement!.tagName));
      }
      await expect(send, `reached through: ${visited.join(", ")}`).toBeFocused();
      // The honeypot is never a stop.
      expect(visited).not.toContain("website");
      await page.keyboard.press("Enter");
      await expect(form.getByRole("alert")).toBeVisible();
      await expect(firstField).toBeFocused();
      await expect(firstField).toHaveAttribute("aria-invalid", "true");
      const describedBy = await firstField.getAttribute("aria-describedby");
      await expect(form.locator(`[id="${describedBy}"]`)).toBeVisible();
    });
  }

  test("map: Tab reaches Show map; Space opens and closes it", async ({ page }) => {
    chromiumOnly();
    await page.route(/^https:\/\/([a-z]+\.)?google\.com\/maps/, (route) => route.fulfill({ status: 200, body: "" }));
    await open(page, "/dev/components");
    const summary = page.locator("#map summary");
    await summary.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    // Start from the element before it and Tab in, as a keyboard user would.
    await page.evaluate(() => {
      const all = [...document.querySelectorAll<HTMLElement>("a[href], button, summary, input, select, textarea")].filter((el) => el.checkVisibility());
      const before = all[all.indexOf(document.querySelector<HTMLElement>("#map summary")!) - 1];
      before.focus();
    });
    await page.keyboard.press("Tab");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.locator("#map details")).toHaveAttribute("open");
    await page.keyboard.press("Space");
    await expect(page.locator("#map details")).not.toHaveAttribute("open");
  });

  test("booking section (Free Consultation): Tab reaches its Call button, with a visible focus", async ({ page }) => {
    chromiumOnly();
    await open(page, "/free-consultation");
    const section = page.locator('[data-section="booking"]');
    await revealed(section);
    const call = section.getByRole("link", { name: /Call 214-256-4111/ });
    await page.evaluate(() => {
      const all = [...document.querySelectorAll<HTMLElement>("a[href], button, summary, input, select, textarea")].filter((el) => el.checkVisibility());
      const target = document.querySelector<HTMLElement>('[data-section="booking"] a[href^="tel:"]')!;
      all[all.indexOf(target) - 1].focus();
    });
    await page.keyboard.press("Tab");
    await expect(call).toBeFocused();
    expect(await call.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  for (const url of ["/", "/about", "/services/tax", "/free-consultation"]) {
    test(`${url}: nothing moves or scales, on scroll or on hover; content is all there`, async ({ page }) => {
      await open(page, url);
      const moving: string[] = [];
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= height; y += 400) {
        await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
        moving.push(
          ...(await page.evaluate(() => {
            const identity = (v: string) => {
              if (!v || v === "none") return true;
              try {
                return new DOMMatrix(v).isIdentity;
              } catch {
                return /^(0(px)?\s*){1,3}$|^1(\s+1){0,2}$/.test(v.trim());
              }
            };
            const found: string[] = [];
            for (const a of document.getAnimations()) {
              const target = (a.effect as KeyframeEffect).target as Element | null;
              for (const frame of (a.effect as KeyframeEffect).getKeyframes()) {
                for (const prop of ["transform", "translate", "scale", "rotate"]) {
                  const value = (frame as Record<string, unknown>)[prop];
                  if (typeof value === "string" && !identity(value)) found.push(`${target?.className ?? "?"}: ${prop} ${value}`);
                }
              }
            }
            return found;
          })),
        );
      }
      expect([...new Set(moving)], "animations that move or scale").toEqual([]);

      // Hover: a button and a card stay where they are.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      for (const selector of ["main .btn", "main .card"]) {
        const el = page.locator(selector).first();
        if ((await el.count()) === 0) continue;
        await el.scrollIntoViewIfNeeded();
        await el.hover();
        await settled(page);
        const moved = await el.evaluate((node) => {
          const s = getComputedStyle(node);
          const still = (v: string) => v === "none" || /^(0px\s*)+$/.test(v) || /^1(\s+1)*$/.test(v) || v === "matrix(1, 0, 0, 1, 0, 0)";
          return [s.transform, s.translate, s.scale, s.rotate].filter((v) => !still(v) && v !== "0deg");
        });
        expect(moved, `${selector} on hover`).toEqual([]);
      }

      // Every section is fully visible without scrolling into it first.
      const faded = await page.locator("main [data-section]").evaluateAll((els) =>
        els.filter((el) => Number(getComputedStyle(el).opacity) < 1).map((el) => el.getAttribute("data-section")),
      );
      expect(faded).toEqual([]);
    });
  }
});
