import type { Locator, Page } from "@playwright/test";
import { test } from "@playwright/test";
import { adminText as t, adminUse, expect, openMenu, signIn } from "./admin-helpers";
import { open } from "./helpers";
import { PUBLIC_ROUTES, site } from "./routes";

test.use(adminUse);
test.describe.configure({ timeout: 180_000 });

/*
 * Site polish (the owner, 2026-12-18):
 * 1. One logo size on every screen: 48px tall from 761px, 40px on phones, in the header,
 *    the footer, the admin menu, the admin's phone top bar and the sign-in screens.
 * 2. Every admin logo links to the public home page in a new tab.
 * 3. From 1081px a picture beside text is as tall as the text, edges in line, up to 600px.
 * 4. No short orange line before a section label.
 */
const loaded = async (img: Locator) => {
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  return (await img.boundingBox())!;
};
const logoH = (page: Page) => (page.viewportSize()!.width <= 760 ? 40 : 48);

test("the logo is one size on every screen: the header's (40px on phones, 48px from 761px)", async ({ page }) => {
  const h = logoH(page);
  await open(page, "/");
  const header = await loaded(page.locator("header.site-header a[href='/'] img").first());
  expect(header.height, "header").toBeCloseTo(h, 0);
  const footerLogo = page.locator("footer.site-footer a.footer-logo img");
  await footerLogo.scrollIntoViewIfNeeded();
  expect((await loaded(footerLogo)).height, "footer").toBeCloseTo(h, 0);

  await page.goto("/admin/login");
  const signInLogo = page.locator(".adm-signin .adm-logo img");
  expect((await loaded(signInLogo)).height, "sign-in").toBeCloseTo(h, 0);

  await signIn(page);
  if (page.viewportSize()!.width <= 760) {
    expect((await loaded(page.locator(".adm-topbar > .adm-logo img"))).height, "top bar").toBeCloseTo(h, 0);
  }
  const menu = await openMenu(page);
  expect((await loaded(menu.locator(".adm-logo img"))).height, "menu").toBeCloseTo(h, 0);

  // The icons-only menu (761–1080px): the mark alone, 48px square.
  if (page.viewportSize()!.width > 760) {
    await page.setViewportSize({ width: 900, height: 900 });
    const mark = await loaded(page.locator(".adm-sidebar .adm-logo img"));
    expect(mark.height).toBeCloseTo(48, 0);
    expect(mark.width).toBeCloseTo(48, 0);
  }
});

test("every admin logo links to the public home page in a new tab, and says so", async ({ page }) => {
  const name = t.header.site_home.replace("{firm}", site.business.name);
  const checkLink = async (link: Locator) => {
    await expect(link).toHaveAttribute("href", "/");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    // A hidden logo (the other layout's) has no accessible name; the visible ones say where they go.
    if (await link.isVisible()) await expect(link).toHaveAccessibleName(name);
  };
  await page.goto("/admin/login");
  const signInLink = page.locator(".adm-signin a.adm-logo");
  await expect(signInLink).toBeVisible();
  await checkLink(signInLink);

  await signIn(page);
  const logos = await page.locator("a.adm-logo").all();
  expect(logos.length).toBeGreaterThan(0);
  for (const link of logos) await checkLink(link);
  const menu = await openMenu(page);
  const link = menu.locator("a.adm-logo");
  await expect(link).toBeVisible();
  await checkLink(link);
  // It opens the home page in a new tab; the admin stays where it was.
  const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
  await tab.waitForLoadState("domcontentloaded");
  expect(new URL(tab.url()).pathname).toBe("/");
  await expect(page).toHaveURL(/\/admin\/leads$/);
  await tab.close();
  // The Dashboard stays one tap away: the menu's first item.
  await expect(menu.locator("a:not(.adm-logo)").first()).toHaveAccessibleName(t.header.dashboard);
});

test("section labels: no line before them, on every page; text, colour and size as before", async ({ page }) => {
  test.skip(page.viewportSize()!.width <= 760 && test.info().project.name.startsWith("webkit"), "Chromium covers the phone width.");
  let labels = 0;
  for (const route of PUBLIC_ROUTES) {
    await open(page, route.path);
    const found = await page.locator(".eyebrow").evaluateAll((els) =>
      els.map((e) => {
        const s = getComputedStyle(e);
        const before = getComputedStyle(e, "::before").content;
        const after = getComputedStyle(e, "::after").content;
        // Where the text starts, against the label's own left edge (text-align left).
        const range = document.createRange();
        range.selectNodeContents(e);
        const text = range.getBoundingClientRect();
        return {
          children: e.children.length ? [...e.children].map((c) => c.className).join(" ") : "",
          pseudo: [before, after].filter((c) => c !== "none" && c !== "normal").join(" "),
          size: s.fontSize,
          color: s.color,
          transform: s.textTransform,
          justify: s.justifyContent,
          indent: Math.round(text.left - e.getBoundingClientRect().left),
        };
      }),
    );
    for (const f of found) {
      labels++;
      // Text alone: no line element (a link or emphasis from the content may stay).
      expect(f.children, route.path).not.toMatch(/eyebrow-dash/);
      expect(f.pseudo, route.path).toBe("");
      expect(f.size, route.path).toBe("14px");
      expect(f.color, route.path).toBe("rgb(0, 92, 161)");
      expect(f.transform, route.path).toBe("uppercase");
      if (f.justify !== "center") expect(f.indent, route.path).toBe(0);
    }
  }
  expect(labels).toBeGreaterThan(10);
});

test("pictures beside text: from 1081px level with the text (up to 600px), filled, never stretched", async ({ page }) => {
  test.skip(page.viewportSize()!.width <= 760, "The rule is for wide screens; phones and tablets keep the photo's shape (checked below at 768).");
  const pages = ["/", "/about", "/services/tax", "/services/business-formation-consulting"];
  const SLOT = ":is(.hero-with-media, .banner-with-media, .split-grid, .highlight-row) > .section-media:not(.image-placeholder, .image-missing)";
  let checked = 0;
  for (const width of [768, 1081, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of pages) {
      await open(page, path);
      // The scroll reveal lifts a picture 16px until it is well inside the screen: off here.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll<HTMLElement>(".reveal, .reveal-group > *")) {
          el.style.setProperty("animation", "none", "important");
        }
      });
      const rows = await page.locator(SLOT).evaluateAll((els) =>
        els.map((el) => {
          const box = el.getBoundingClientRect();
          const text = [...el.parentElement!.children].find((c) => c !== el)!.getBoundingClientRect();
          const img = el.querySelector("img")!;
          return {
            top: box.top, bottom: box.bottom, width: box.width, height: box.height,
            textTop: text.top, textBottom: text.bottom, textHeight: text.height,
            fit: getComputedStyle(img).objectFit,
            imgW: img.getBoundingClientRect().width, imgH: img.getBoundingClientRect().height,
          };
        }),
      );
      for (const r of rows) {
        const where = `${path} at ${width}`;
        // The photo fills its box and is cut, never stretched.
        expect(r.fit, where).toBe("cover");
        expect(Math.abs(r.imgW - r.width), where).toBeLessThanOrEqual(1);
        expect(Math.abs(r.imgH - r.height), where).toBeLessThanOrEqual(1);
        if (width < 1081) {
          // Tablets: the photo's own shape, as before (4:3).
          expect(Math.abs(r.height - (r.width * 3) / 4), where).toBeLessThanOrEqual(1);
          continue;
        }
        expect(r.height, where).toBeLessThanOrEqual(600.5);
        if (r.textHeight <= 600) {
          // Top and bottom edges in line with the text column's.
          expect(Math.abs(r.top - r.textTop), where).toBeLessThanOrEqual(1);
          expect(Math.abs(r.bottom - r.textBottom), where).toBeLessThanOrEqual(1);
        } else {
          // Taller text: the photo at its largest sharp size, centred on the text.
          expect(Math.abs(r.height - 600), where).toBeLessThanOrEqual(1);
          expect(Math.abs((r.top + r.bottom) / 2 - (r.textTop + r.textBottom) / 2), where).toBeLessThanOrEqual(1);
        }
        checked++;
      }
    }
  }
  // Home (hero and split), About (split), two service banners, at 1081 and 1440.
  expect(checked).toBeGreaterThanOrEqual(10);
});
