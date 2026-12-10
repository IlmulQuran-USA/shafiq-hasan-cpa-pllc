import { expect, type Locator, type Page } from "@playwright/test";

/*
 * Shared waits for the e2e tests. Measure only once motion has finished: a box
 * measured mid-animation is a few pixels off, and a slow CI runner catches it there.
 */

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) <= 760;

/**
 * Wait until every time-based animation (popover slide-in, FAQ answer, page
 * cross-fade) has finished, and every scroll-driven one (the header shadow, the
 * section reveals) shows the current scroll position. Scroll-driven animations are
 * always "running" because their clock is the scroll position; WebKit moves that clock
 * a frame or more after a scroll, so a check made right after `scrollTo` could read a
 * reveal still half-way from where the page was before (CI, /about in WebKit: a heading
 * read at partial opacity). They are read again after two frames until nothing has
 * moved. The spinner loops forever and is left out. Use `revealed()` to wait for a
 * reveal to finish.
 */
export async function settled(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.timeline === document.timeline && a.playState === "running")
      .every((a) => a.effect?.getComputedTiming().iterations === Infinity),
  );
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const read = () =>
          document
            .getAnimations()
            .filter((a) => a.timeline !== document.timeline)
            .map((a) => a.effect?.getComputedTiming().progress ?? null)
            .join();
        const before = read();
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return read() === before;
      }),
    )
    .toBe(true);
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

/**
 * A stand-in for Cloudflare's Turnstile script: `render` hands the form the dummy
 * token of Cloudflare's testing keys with the widget's `action` added
 * ("XXXX.DUMMY.TOKEN.XXXX.lead-contact"), `reset` hands a new one. The stubbed
 * siteverify (tests/e2e/stubs/outside-services.mjs) answers such a token as a real
 * widget on the live site would: the site's hostname and that action. `tokenAction`
 * changes what goes in: null gives the bare dummy token, which siteverify answers as
 * Cloudflare's testing keys do (hostname "example.com", no action); a string puts
 * that action in instead of the widget's. Like the real widget it opens a frame from
 * Cloudflare's host (hidden, answered locally), so the CSP `frame-src` is exercised.
 */
const turnstileStub = (tokenAction?: string | null) => `(() => {
  const widgets = {};
  let n = 0;
  const forced = ${tokenAction === undefined ? "undefined" : JSON.stringify(tokenAction)};
  const tokenFor = (o) => {
    const action = forced === undefined ? o.action : forced;
    return action ? "XXXX.DUMMY.TOKEN.XXXX." + action : "XXXX.DUMMY.TOKEN.XXXX";
  };
  const give = (id) => setTimeout(() => widgets[id] && widgets[id].callback && widgets[id].callback(tokenFor(widgets[id])), 30);
  window.turnstile = {
    render(el, options) {
      const id = "stub-" + ++n;
      widgets[id] = options;
      const host = typeof el === "string" ? document.querySelector(el) : el;
      host.setAttribute("data-turnstile-stub", "rendered");
      const frame = document.createElement("iframe");
      frame.src = "https://challenges.cloudflare.com/cdn-cgi/challenge-platform/stub-frame";
      frame.title = "Turnstile stand-in";
      frame.style.display = "none";
      host.appendChild(frame);
      give(id);
      return id;
    },
    reset: give,
    remove(id) { delete widgets[id]; },
  };
})();`;

/**
 * Answers every request to Cloudflare's Turnstile host with the stand-in above (the
 * script) or an empty page (the frame), so no test depends on Cloudflare. Pass a list
 * to record the addresses of the script requests.
 */
const turnstileStubbed = new WeakSet<Page>();
export async function stubTurnstile(page: Page, requests?: string[], { tokenAction }: { tokenAction?: string | null } = {}) {
  // Once per page: a later route would be asked first and hide the recording one.
  if (turnstileStubbed.has(page)) return;
  turnstileStubbed.add(page);
  await page.route("https://challenges.cloudflare.com/**", (route) => {
    const url = route.request().url();
    if (!url.includes("/turnstile/v0/api.js")) {
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Turnstile stand-in</title>" });
    }
    requests?.push(url);
    return route.fulfill({ contentType: "text/javascript", body: turnstileStub(tokenAction) });
  });
}

/**
 * Collects every Content Security Policy violation of a page, from the
 * `securitypolicyviolation` event and the browser's own console report. Call before
 * the first `goto`. An empty list at the end means nothing was blocked.
 */
export async function watchCsp(page: Page) {
  const violations: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      console.warn(`csp-violation: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
    );
  });
  page.on("console", (m) => {
    const text = m.text();
    if (text.startsWith("csp-violation:") || /Content Security Policy|Content-Security-Policy|Refused to (load|execute|apply|frame|connect|evaluate)/i.test(text)) {
      violations.push(text);
    }
  });
  return violations;
}

/**
 * Open a page and collect what goes wrong while it is used: console errors, page
 * errors and failed responses (400 or more). Returns the list, filled as it happens.
 * Turnstile is answered by the stand-in (`stubTurnstile`).
 */
export async function open(page: Page, url: string, errors: string[] = []) {
  await stubTurnstile(page);
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  return errors;
}

/** Scroll through the whole page so every reveal has played. */
export async function scrollThrough(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 300) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  }
}

/**
 * The tap-target and overflow check of every page: nothing wider than the screen,
 * and every link, button and summary in <main> at least 44×44 on phones and 24×24
 * on desktops (DESIGN.md §12). A whole card that is a link counts as one target.
 */
export async function layoutProblems(page: Page) {
  return page.evaluate((phone) => {
    const vw = document.documentElement.clientWidth;
    const min = phone ? 44 : 24;
    const small = [...document.querySelectorAll("main a, main button, main summary")]
      .filter((el) => (el as HTMLElement).offsetParent !== null || el.tagName === "SUMMARY")
      .map((el) => {
        const target = el.closest(".card:has(.card-link)") ?? el;
        const r = target.getBoundingClientRect();
        return { el: `${el.tagName} ${(el.textContent ?? "").trim().slice(0, 30)}`, w: r.width, h: r.height };
      })
      .filter((t) => t.w < min || t.h < min);
    return { overflow: document.documentElement.scrollWidth > vw, small };
  }, isPhone(page));
}
