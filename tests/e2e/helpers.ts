import { expect, type Locator, type Page } from "@playwright/test";

/*
 * Shared waits for the e2e tests. Measure only once motion has finished: a box
 * measured mid-animation is a few pixels off, and a slow CI runner catches it there.
 */

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 760;

/**
 * Wait until every time-based animation (popover slide-in, FAQ answer, page
 * cross-fade) has finished. Scroll-driven animations are left out: they are always
 * "running" because their clock is the scroll position (the header shadow, the
 * section reveals; use `revealed()` for those). The spinner loops forever and is
 * left out too.
 */
export async function settled(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.timeline === document.timeline && a.playState === "running")
      .every((a) => a.effect?.getComputedTiming().iterations === Infinity),
  );
}

/**
 * Elements on the first screen (scrolled to the top) whose scroll reveal has not
 * finished. It should be empty: a reveal that starts on the first screen sits
 * part-faded until the visitor scrolls (DESIGN.md §9 rule 4).
 */
export async function stuckOnFirstScreen(page: Page) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => ["reveal", "grow-x"].includes((a as CSSAnimation).animationName))
      .filter((a) => (a.effect?.getComputedTiming().progress ?? 1) < 1)
      .map((a) => (a.effect as KeyframeEffect).target as Element)
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
      })
      .map((el) => el.outerHTML.slice(0, 100)),
  );
}

/**
 * Scroll an element to the middle of the screen and wait until its scroll-driven
 * reveal (fade and rise, DESIGN.md §9) and those of everything inside it are
 * complete, so it is fully visible and in its final place.
 */
export async function revealed(locator: Locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect
    .poll(() =>
      locator.evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline !== document.timeline)
          .every((a) => (a.effect?.getComputedTiming().progress ?? 1) >= 1),
      ),
    )
    .toBe(true);
  await settled(locator.page());
}
