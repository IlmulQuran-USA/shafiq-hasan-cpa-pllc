import { expect, test, type Locator, type Page } from "@playwright/test";

/*
 * The three popovers of the shared layout: mobile menu, Services dropdown, search.
 * Each must open, close on Escape, close on an outside click (where there is an
 * outside), and close after a navigation. Native popovers only: no menu library.
 */

const isOpen = (popover: Locator) => popover.evaluate((el) => el.matches(":popover-open"));
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 760;

/** Start on a page that exists, so a link to "/" is a real client-side navigation. */
async function start(page: Page) {
  await page.goto("/dev/components/transition");
  await page.waitForLoadState("networkidle");
}

/**
 * Wait until the open transition (`@starting-style` fade and slide) has finished.
 * Measured mid-slide, a panel is still a few pixels off screen; on a slow CI runner
 * that is what the first measurement sees. Only time-based animations count: the
 * header shadow runs on a scroll timeline and is always "running", and the spinner
 * loops forever.
 */
async function settled(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.timeline === document.timeline && a.playState === "running")
      .every((a) => a.effect?.getComputedTiming().iterations === Infinity),
  );
}

/** Fully inside the viewport, with a real size, once the open transition is over. */
async function expectUsablyPlaced(page: Page, panel: Locator) {
  await settled(page);
  const box = await panel.boundingBox();
  const vp = page.viewportSize()!;
  expect(box, "panel has a box").not.toBeNull();
  expect(box!.width).toBeGreaterThan(200);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);
}

test.describe("mobile menu", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) > 1080, "menu button shows at 1080px and below");

  test("opens, closes on Escape and the close button, and after a navigation", async ({ page }) => {
    await start(page);
    const menu = page.locator("#mobile-menu");
    const openButton = page.locator('button[popovertarget="mobile-menu"]:not([popovertargetaction])');

    await openButton.click();
    await expect.poll(() => isOpen(menu)).toBe(true);
    await expectUsablyPlaced(page, menu.getByRole("navigation"));

    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(menu)).toBe(false);

    // Full screen: there is no "outside" to click, so the close button does it.
    await openButton.click();
    await expect.poll(() => isOpen(menu)).toBe(true);
    await menu.locator('button[popovertargetaction="hide"]').click();
    await expect.poll(() => isOpen(menu)).toBe(false);

    await openButton.click();
    await menu.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(() => isOpen(menu)).toBe(false);
  });
});

test.describe("Services dropdown", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) <= 1080, "desktop menu only");

  test("opens in a usable place, closes on Escape, outside click and navigation", async ({ page }) => {
    await start(page);
    const panel = page.locator("#services-menu");
    const toggle = page.locator('button[popovertarget="services-menu"]');

    await toggle.click();
    await expect.poll(() => isOpen(panel)).toBe(true);
    await expect(panel.getByRole("link")).toHaveCount(5);
    await expectUsablyPlaced(page, panel);

    const anchored = await page.evaluate(() => CSS.supports("anchor-name: --a"));
    const panelBox = (await panel.boundingBox())!;
    const toggleBox = (await toggle.boundingBox())!;
    test.info().annotations.push({
      type: "services-panel",
      description: `anchor positioning ${anchored ? "supported" : "NOT supported (centered fallback)"}; panel at x=${Math.round(panelBox.x)} y=${Math.round(panelBox.y)}, toggle bottom y=${Math.round(toggleBox.y + toggleBox.height)}`,
    });
    if (anchored) expect(panelBox.y).toBeGreaterThanOrEqual(toggleBox.y + toggleBox.height - 1);

    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(panel)).toBe(false);

    // Keyboard: Enter opens it, Escape closes it and focus returns to the button.
    // (Opened with a mouse, WebKit does not focus the button, like Safari.)
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => isOpen(panel)).toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(panel)).toBe(false);
    await expect(toggle).toBeFocused();

    await toggle.click();
    await expect.poll(() => isOpen(panel)).toBe(true);
    await page.mouse.click(20, 600);
    await expect.poll(() => isOpen(panel)).toBe(false);

    // The service pages arrive in Phase 3, so record the popover closing as the link is used.
    await toggle.click();
    await panel.evaluate((el) =>
      el.addEventListener("toggle", (e) => {
        if ((e as ToggleEvent).newState === "closed") sessionStorage.setItem("services-closed", "1");
      }),
    );
    await panel.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/services\/accounting-bookkeeping$/);
    expect(await page.evaluate(() => sessionStorage.getItem("services-closed"))).toBe("1");
  });
});

test.describe("Services dropdown without anchor positioning", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) <= 1080, "desktop menu only");

  // Chromium and current WebKit support anchor positioning, so the `@supports not`
  // fallback in globals.css never runs here. Apply the same two declarations it uses
  // (Safari before 26 and other older browsers get them) and check the result.
  test("still opens in a usable place and closes the same way", async ({ page }) => {
    await start(page);
    await page.addStyleTag({ content: "#services-menu { inset: 0 !important; margin: auto !important; }" });
    const panel = page.locator("#services-menu");
    await page.locator('button[popovertarget="services-menu"]').click();
    await expect.poll(() => isOpen(panel)).toBe(true);
    await expectUsablyPlaced(page, panel);
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(panel)).toBe(false);
  });
});

test.describe("search", () => {
  test("loads the index on open, finds pages, closes on Escape, outside click and navigation", async ({ page }) => {
    await start(page);
    const panel = page.locator("#site-search");
    const openButton = page.locator('button[popovertarget="site-search"]:not([popovertargetaction])');
    const input = panel.getByRole("searchbox");

    // The index is not fetched on page load.
    const indexRequests: string[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/search-index.json")) indexRequests.push(r.url());
    });
    await page.waitForTimeout(300);
    expect(indexRequests).toHaveLength(0);

    await openButton.click();
    await expect.poll(() => isOpen(panel)).toBe(true);
    await expect(input).toBeFocused();
    await expectUsablyPlaced(page, panel);
    await expect.poll(() => indexRequests.length).toBe(1);

    await input.fill("payroll");
    await expect(panel.getByRole("link", { name: /Payroll Services/ })).toBeVisible();
    await input.fill("zzzz");
    await expect(panel.getByText("No pages found.")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(panel)).toBe(false);

    await openButton.click();
    await expect.poll(() => isOpen(panel)).toBe(true);
    // Outside: below the panel, on the dimmed page.
    await settled(page);
    const box = (await panel.boundingBox())!;
    await page.mouse.click(10, Math.min(box.y + box.height + 40, page.viewportSize()!.height - 10));
    await expect.poll(() => isOpen(panel)).toBe(false);

    await openButton.click();
    await input.fill("dallas");
    await panel.getByRole("link", { name: /Dallas CPA/ }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(() => isOpen(panel)).toBe(false);
    expect(indexRequests).toHaveLength(1);
  });
});

test("no WhatsApp anywhere in the layout", async ({ page }) => {
  await start(page);
  await expect(page.locator("body")).not.toContainText(/whatsapp/i);
  await expect(page.locator('a[href*="wa.me"], a[href*="whatsapp"]')).toHaveCount(0);
  if (isPhone(page)) await expect(page.locator(".bottom-bar")).toBeVisible();
});
