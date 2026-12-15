import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { isPhone, layoutProblems, open, revealed, scrollThrough, settled, stuckOnFirstScreen, watchCsp } from "./helpers";

/*
 * Phase 3c pages against the production build, in preview mode (the default
 * CONTENT_MODE): Contact, Free Consultation, Career, Privacy Policy, Disclaimer,
 * Thank You and the 404 page. Each page's sections in order, title, canonical and
 * indexing, the first screen, layout at phone and desktop widths; then the forms, the
 * booking section, the map that loads nothing until opened, sitemap.xml and
 * robots.txt, and the phone layouts of the owner decisions F8, F9 and F12.
 */

type Json = {
  title: string;
  noindex?: boolean;
  no_cta?: boolean;
  sections: { type: string; review?: string; reviewed?: boolean; hide_if_todo?: boolean; button?: unknown }[];
};
const read = (file: string) => JSON.parse(readFileSync(path.join(process.cwd(), "content/pages", file), "utf8")) as Json;

const PAGES = [
  { path: "/contact", json: read("contact.json") },
  { path: "/free-consultation", json: read("free-consultation.json") },
  { path: "/career", json: read("career.json") },
  { path: "/privacy", json: read("privacy.json") },
  { path: "/disclaimer", json: read("disclaimer.json") },
  { path: "/thank-you", json: read("thank-you.json") },
] as const;

/** Requests to the Google Maps embed host, counted from the start of a test. */
function watchMapHost(page: Page) {
  const hits: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (/(^|\.)google\.com$/.test(url.hostname) && url.pathname.startsWith("/maps")) hits.push(r.url());
  });
  return hits;
}

for (const { path: url, json } of PAGES) {
  test.describe(url, () => {
    test("a static page: every section of its JSON in order, title, canonical, one H1, CTA band unless no_cta", async ({ page }) => {
      const response = await page.goto(url);
      expect(response?.status()).toBe(200);
      await page.waitForLoadState("networkidle");
      await expect(page).toHaveTitle(json.title);
      const types = await page.locator("main [data-section]").evaluateAll((els) => els.map((el) => el.getAttribute("data-section")));
      expect(types).toEqual(json.sections.map((s) => s.type));
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${url}$`));
      await expect(page.getByText(/^Needs review before publishing:/)).toHaveCount(
        json.sections.filter((s) => s.review && !s.reviewed).length,
      );
      await expect(page.locator("[data-cta-band]")).toHaveCount(json.no_cta ? 0 : 1);
      // Preview deployments are never indexed; a noindex page is not indexed in any mode.
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    });

    test("the first screen is there at once, nothing animating in", async ({ page }) => {
      await open(page, url);
      const banner = page.locator('[data-section="banner"]');
      await expect(banner.locator("h1")).toBeInViewport();
      expect(await banner.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
      if (json.sections[0].button) {
        await expect(banner.getByRole("link", { name: /Call 214-256-4111/ })).toHaveAttribute("href", "tel:+12142564111");
      }
      expect(await stuckOnFirstScreen(page)).toEqual([]);
    });

    test("no horizontal overflow; tap targets are large enough; no errors while scrolling", async ({ page }) => {
      const errors = await open(page, url);
      await scrollThrough(page);
      await settled(page);
      const { overflow, small } = await layoutProblems(page);
      expect(overflow).toBe(false);
      expect(small).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe("404", () => {
  test("an unknown address: 404 status, the site header and footer, the 404 content, noindex", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    const json = read("404.json");
    await expect(page).toHaveTitle(json.title);
    await expect(page.locator("main h1")).toHaveText("Page not found");
    await expect(page.locator("header").first()).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
    // Next.js adds its own noindex tag to a 404; every robots tag must say noindex.
    const robots = await page.locator('meta[name="robots"]').evaluateAll((els) => els.map((el) => el.getAttribute("content")));
    expect(robots.length).toBeGreaterThan(0);
    for (const content of robots) expect(content).toMatch(/noindex/);
    const banner = page.locator('[data-section="banner"]');
    await expect(banner.getByRole("link", { name: "Go to home page" })).toHaveAttribute("href", "/");
    await expect(banner.getByRole("link", { name: /Call 214-256-4111/ })).toHaveAttribute("href", "tel:+12142564111");
    await expect(page.locator("[data-cta-band]")).toHaveCount(0);
  });

  test("an unknown service address is the same branded 404", async ({ page }) => {
    const response = await page.goto("/services/not-a-service");
    expect(response?.status()).toBe(404);
    await expect(page.locator("main h1")).toHaveText("Page not found");
  });

  test("no overflow, large enough tap targets, the way back works", async ({ page }) => {
    // Wait for the page to settle (hydrated) before clicking, like the other tests.
    await open(page, "/no-such-page");
    const { overflow, small } = await layoutProblems(page);
    expect(overflow).toBe(false);
    expect(small).toEqual([]);
    await page.locator('[data-section="banner"]').getByRole("link", { name: "Go to home page" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("more ways forward: Services and Contact under the button (menu labels), no search box in the page", async ({ page }) => {
    await open(page, "/no-such-page");
    const links = page.locator('[data-section="banner"] .banner-links');
    await expect(links.getByRole("link")).toHaveCount(2);
    await expect(links.getByRole("link", { name: "Services" })).toHaveAttribute("href", "/services");
    await expect(links.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
    await expect(page.locator("main").getByRole("searchbox")).toHaveCount(0);
    await links.getByRole("link", { name: "Contact" }).click();
    await expect(page).toHaveURL(/\/contact$/);
  });
});

test.describe("Contact", () => {
  test("the full form, the contact details, and no map while its link is missing (nothing from Google)", async ({ page }) => {
    const maps = watchMapHost(page);
    await open(page, "/contact");
    const form = page.locator('[data-section="contact_form"] form');
    for (const name of ["First name", "Last name", "Company name", "Email", "Phone", "Message"]) {
      await expect(form.getByRole("textbox", { name })).toBeVisible();
    }
    await expect(form.getByRole("combobox", { name: "Industry" })).toBeVisible();
    await expect(form.getByRole("checkbox", { name: "Send me tax deadline reminders and tips" })).toBeVisible();
    await expect(form.getByRole("button", { name: "Send Message" })).toBeEnabled();
    await expect(form.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");

    const details = page.locator(".contact-details");
    await revealed(details);
    await expect(details.getByRole("link", { name: "214-256-4111" })).toHaveAttribute("href", "tel:+12142564111");
    await expect(details.getByText("214-279-0011")).toBeVisible();
    await expect(details.getByRole("link", { name: /Get directions/ })).toHaveAttribute("target", "_blank");
    if (!isPhone(page)) {
      // Desktop: the details sit beside the form, not under it.
      const [f, d] = await Promise.all([form.boundingBox(), details.boundingBox()]);
      if ((page.viewportSize()?.width ?? 0) > 1080) expect(d!.x).toBeGreaterThan(f!.x + f!.width - 1);
    }
    await expect(page.locator(".map-details")).toHaveCount(0);
    expect(maps).toEqual([]);
  });

  test("the Privacy Policy link under the form opens the Privacy Policy", async ({ page }) => {
    await open(page, "/contact");
    const link = page.locator('[data-section="contact_form"]').getByRole("link", { name: "Privacy Policy" });
    await revealed(link);
    await link.click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.locator("main h1:visible")).toHaveText("Privacy Policy");
  });

  test("desktop: the details stay in view beside the long form (phone, address, hours)", async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) <= 1080, "one column below 1081px");
    await open(page, "/contact");
    const details = page.locator(".contact-details");
    await revealed(details);
    const submit = page.locator('[data-section="contact_form"]').getByRole("button", { name: "Send Message" });
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport();
    await expect(details).toBeInViewport({ ratio: 1 });
  });
});

test.describe("Map (the component of the Contact page, on /dev/components with a sample address)", () => {
  test("nothing is requested from the map host until the visitor opens it; then the map loads", async ({ page }) => {
    // Answer the map host locally: the test never depends on Google, and counts requests.
    await page.route(/^https:\/\/([a-z]+\.)?google\.com\/maps/, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>map</title>" }),
    );
    const maps = watchMapHost(page);
    const violations = await watchCsp(page);
    await page.goto("/dev/components");
    await page.waitForLoadState("networkidle");
    const details = page.locator("#map details.map-details");
    // In view, closed: still nothing.
    await details.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    expect(maps, "requests to the map host before opening").toEqual([]);
    await expect(details).not.toHaveAttribute("open");

    await details.locator("summary").click();
    await expect(details).toHaveAttribute("open");
    await expect.poll(() => maps.length, { message: "the map loads once opened" }).toBeGreaterThan(0);
    const frame = details.locator("iframe");
    await expect(frame).toHaveAttribute("title", "Map of our office");
    await expect(frame).toBeVisible();
    // The frame fills its fixed box, so the map arriving never resizes anything.
    const [frameBox, boxHeight] = await Promise.all([
      frame.boundingBox(),
      details.locator(".map-frame").evaluate((el) => el.clientHeight),
    ]);
    expect(Math.round(frameBox!.height)).toBe(boxHeight);
    // The public CSP allows the map's frame host (frame-src): nothing was blocked.
    expect(violations).toEqual([]);
  });

  test("the summary is a large enough tap target and works with the keyboard", async ({ page }) => {
    await page.route(/^https:\/\/([a-z]+\.)?google\.com\/maps/, (route) => route.fulfill({ status: 200, body: "" }));
    await page.goto("/dev/components");
    const summary = page.locator("#map summary");
    await summary.scrollIntoViewIfNeeded();
    const box = (await summary.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#map details")).toHaveAttribute("open");
  });
});

test.describe("Free Consultation", () => {
  test("no booking section (Q26, D31): no frame; the banner line (D34) and What to expect, no yellow marker", async ({
    page,
  }) => {
    await open(page, "/free-consultation");
    await expect(page.locator('[data-section="booking"]')).toHaveCount(0);
    await expect(page.locator("main iframe")).toHaveCount(0);
    const banner = page.locator('[data-section="banner"]');
    await expect(banner.locator(".banner-text")).toHaveText(
      "Free consultations are approximately 30 minutes with the CPA and are available both in person and online, by appointment.",
    );
    await expect(banner.locator("mark.todo")).toHaveCount(0);
    const text = page.locator('[data-section="text"]');
    await expect(text.getByRole("heading", { name: "What to expect" })).toBeVisible();
    await expect(text.getByRole("link", { name: "945-230-8904" })).toHaveAttribute("href", "tel:+19452308904");
    await expect(text.getByRole("link", { name: "info@shcpausa.com" })).toHaveAttribute("href", "mailto:info@shcpausa.com");
    await expect(text.locator("mark.todo")).toHaveCount(0);
  });

  test("the call-back form: name, phone, service, best time to call (Any time), Request a Call", async ({ page }) => {
    await open(page, "/free-consultation");
    const form = page.locator('[data-section="contact_form"] form');
    await revealed(form);
    await expect(form.getByRole("textbox", { name: "Name" })).toBeVisible();
    await expect(form.getByRole("textbox", { name: "Phone" })).toBeVisible();
    await expect(form.getByRole("combobox", { name: "Service needed" })).toBeVisible();
    await expect(form.getByRole("combobox", { name: "Best time to call" })).toHaveValue("Any time");
    await expect(form.getByRole("button", { name: "Request a Call" })).toBeEnabled();
    await expect(form.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  });
});

test.describe("Thank You", () => {
  test("Back to home and Call; noindex", async ({ page }) => {
    await open(page, "/thank-you");
    const banner = page.locator('[data-section="banner"]');
    await expect(banner.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
    await expect(banner.getByRole("link", { name: /Call 214-256-4111/ })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});

test.describe("sitemap.xml and robots.txt (preview build)", () => {
  test("robots.txt disallows everything; the sitemap lists nothing", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const text = await robots.text();
    expect(text).toMatch(/User-Agent: \*/i);
    expect(text).toMatch(/Disallow: \/\s*$/m);
    expect(text).not.toMatch(/Sitemap:/);
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).not.toContain("<url>");
  });
});

test.describe("owner decisions on the Phase 3b review", () => {
  test("F12: every service page shows the pricing note again (D17), with its Free Consultation button", async ({ page }) => {
    const slugs = ["accounting-bookkeeping", "tax", "payroll", "irs-representation", "business-formation-consulting"];
    for (const slug of slugs) {
      await open(page, `/services/${slug}`);
      const pricing = page.locator('[data-section="pricing_note"]');
      await expect(pricing, slug).toHaveCount(1);
      await expect(pricing.getByRole("heading", { name: "Pricing" }), slug).toBeVisible();
      await expect(pricing, slug).toContainText("Our fees are competitively determined based on a careful assessment of your needs and the specific services required. We discuss and agree on the pricing with each client individually.");
      await expect(pricing.getByRole("link", { name: "Free Consultation" }), slug).toHaveAttribute("href", "/free-consultation");
    }
  });

  test("F8: on phones the About values are a compact list (icon beside the text); four in a row on desktops", async ({ page }) => {
    await open(page, "/about");
    const list = page.locator('[data-section="features"] .feature-list');
    const items = list.locator(".feature-item");
    await revealed(items.nth(3));
    const boxes = await items.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    if (isPhone(page)) {
      for (const box of boxes) expect(box.height).toBeLessThan(110);
      expect((await list.boundingBox())!.height).toBeLessThan(500);
      const [icon, title] = await Promise.all([
        items.nth(0).locator(".card-icon").boundingBox(),
        items.nth(0).locator(".card-title").boundingBox(),
      ]);
      expect(title!.x).toBeGreaterThan(icon!.x + icon!.width);
    } else {
      expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1);
    }
  });

  test("F9: on phones the grouped industries are compact rows, one icon per group", async ({ page }) => {
    await open(page, "/industries");
    const grid = page.locator('[data-section="icon_grid"]');
    await scrollThrough(page);
    await settled(page);
    if (isPhone(page)) {
      await expect(grid.locator(".industry-tile .industry-icon").first()).toBeHidden();
      await expect(grid.locator(".industry-group-icon").first()).toBeVisible();
      const height = (await grid.boundingBox())!.height;
      expect(height).toBeLessThan(2200);
    } else {
      await expect(grid.locator(".industry-tile .industry-icon").first()).toBeVisible();
      await expect(grid.locator(".industry-group-icon").first()).toBeHidden();
    }
  });
});
