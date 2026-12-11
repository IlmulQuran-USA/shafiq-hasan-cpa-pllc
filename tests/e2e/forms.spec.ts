import { existsSync, readFileSync } from "node:fs";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { STUB_LOG } from "./form-env";
import { open, revealed, stubTurnstile, watchCsp } from "./helpers";

/*
 * Phase 4: the three lead forms really send (docs/04-ARCHITECTURE.md "How a form
 * submission flows"). The outside services are stand-ins (tests/e2e/form-env.ts):
 * Turnstile in the browser (stubTurnstile) and Cloudflare siteverify, Resend and
 * Supabase in the server (stubs/outside-services.mjs), which writes what it "sent"
 * and "stored" to STUB_LOG. A name containing "Fail Both" makes the email and the
 * database both fail.
 *
 * Chromium and WebKit, at 375 and 1440.
 */

interface StubEntry {
  kind: "email" | "row";
  subject?: string;
  replyTo?: string | null;
  form?: string;
  name?: string;
  keys?: string[];
}

/** What the stand-ins received for one lead, found by its unique name. */
function received(marker: string): StubEntry[] {
  if (!existsSync(STUB_LOG)) return [];
  return readFileSync(STUB_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as StubEntry)
    .filter((e) => (e.subject ?? "").includes(marker) || (e.name ?? "").includes(marker));
}

/** A name no other test uses, so its email and row can be found in the log. */
const uniqueName = (info: TestInfo, prefix = "Test") => `${prefix} ${info.project.name} ${info.retry}${Date.now().toString(36)}`;

/** The submit button, scrolled clear of the phone's bottom bar, then clicked. */
async function send(form: Locator, name: string) {
  const button = form.getByRole("button", { name });
  await button.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await button.click();
}

/** People take longer than 3 seconds; anything faster is dropped as a bot. */
const humanPause = (page: Page) => page.waitForTimeout(3_200);

const FORMS = [
  {
    variant: "full",
    url: "/contact",
    button: "Send Message",
    stored: "contact",
    firstField: "First name",
    async fill(form: Locator, name: string) {
      const [first, ...rest] = name.split(" ");
      await form.getByRole("textbox", { name: "First name" }).fill(first);
      await form.getByRole("textbox", { name: "Last name" }).fill(rest.join(" "));
      await form.getByRole("textbox", { name: "Email" }).fill("visitor@example.com");
      await form.getByRole("textbox", { name: "Phone" }).fill("214-555-0100");
      await form.getByRole("radio", { name: "Email" }).check();
      await form.getByRole("combobox", { name: "Service needed" }).selectOption("Tax Services");
      await form.getByRole("textbox", { name: "Message" }).fill("Line one\nLine two");
    },
  },
  {
    variant: "short",
    url: "/",
    button: "Send Message",
    stored: "home",
    firstField: "Name",
    async fill(form: Locator, name: string) {
      await form.getByRole("textbox", { name: "Name" }).fill(name);
      await form.getByRole("textbox", { name: "Email" }).fill("visitor@example.com");
      await form.getByRole("textbox", { name: "Phone" }).fill("214-555-0101");
      await form.getByRole("combobox", { name: "Service needed" }).selectOption("Payroll Services");
      await form.getByRole("radio", { name: "Phone" }).check();
    },
  },
  {
    variant: "callback",
    url: "/free-consultation",
    button: "Request a Call",
    stored: "callback",
    firstField: "Name",
    async fill(form: Locator, name: string) {
      await form.getByRole("textbox", { name: "Name" }).fill(name);
      await form.getByRole("textbox", { name: "Phone" }).fill("214-555-0102");
      await form.getByRole("combobox", { name: "Service needed" }).selectOption("IRS Problem");
      await form.getByRole("combobox", { name: "Best time to call" }).selectOption("Morning");
    },
  },
] as const;

for (const f of FORMS) {
  test.describe(`${f.variant} form (${f.url})`, () => {
    const formOf = (page: Page) => page.locator('[data-section="contact_form"] form');

    test("Turnstile loads only once the visitor shows interest, in its reserved 65px box", async ({ page }) => {
      const turnstile: string[] = [];
      await stubTurnstile(page, turnstile);
      await open(page, f.url);
      const form = formOf(page);
      // Page load (and settling) asks Cloudflare for nothing.
      expect(turnstile).toEqual([]);
      const box = form.locator(".turnstile-box");
      expect((await box.boundingBox())!.height).toBeGreaterThanOrEqual(65);
      await form.getByRole("textbox", { name: f.firstField }).focus();
      await expect(box).toHaveAttribute("data-turnstile-stub", "rendered");
      expect(turnstile.length).toBe(1);
      expect(turnstile[0]).toContain("render=explicit");
    });

    test("field errors: announced, linked to their fields, focus on the first wrong one; nothing is sent", async ({ page }) => {
      const posts: string[] = [];
      await open(page, f.url);
      page.on("request", (r) => r.method() === "POST" && posts.push(r.url()));
      const form = formOf(page);
      await revealed(form);
      await send(form, f.button);

      const first = form.getByRole("textbox", { name: f.firstField });
      await expect(first).toBeFocused();
      await expect(first).toHaveAttribute("aria-invalid", "true");
      const describedBy = await first.getAttribute("aria-describedby");
      await expect(form.locator(`[id="${describedBy}"]`)).toHaveText("Please fill in this field.");
      await expect(form.getByRole("alert")).toHaveText("Please check the fields marked in red.");
      await expect(form.getByRole("combobox", { name: "Service needed" })).toHaveAttribute("aria-invalid", "true");

      // A wrong value gets its own message; fixing a field clears its error.
      const phone = form.getByRole("textbox", { name: "Phone" });
      await phone.fill("12");
      await expect(phone).toHaveAttribute("aria-invalid", "true");
      await expect(form.locator(`[id="${await phone.getAttribute("aria-describedby")}"]`)).toHaveText(
        "Please enter a phone number with 7 to 15 digits.",
      );
      await phone.fill("214-555-0100");
      await expect(phone).not.toHaveAttribute("aria-invalid", "true");
      expect(posts).toEqual([]);
    });

    test("success: email and row are sent, then /thank-you, with no CSP violation and no cookie", async ({ page }, info) => {
      const violations = await watchCsp(page);
      const cookies: string[] = [];
      // Every response's headers are read before the check below, which waits for them
      // all. A response that comes after the check (the page closing at the end of the
      // test) is not read: its headers may be gone with the page, and an error from a
      // listener after the test would fail the whole run although every test passed.
      const reads: Promise<void>[] = [];
      let checked = false;
      page.on("response", (r) => {
        if (checked) return;
        reads.push(
          r.headerValue("set-cookie").then((set) => {
            // Only the site's own responses (the test server); Cloudflare's host is a stand-in here.
            if (set && new URL(r.url()).hostname === "127.0.0.1") cookies.push(`${r.request().method()} ${r.url()}`);
          }),
        );
      });
      await open(page, f.url);
      const form = formOf(page);
      await revealed(form);
      const name = uniqueName(info);
      await f.fill(form, name);
      await humanPause(page);
      await send(form, f.button);
      await expect(page).toHaveURL(/\/thank-you$/);
      await expect(page.locator("main h1:visible")).toHaveText("Thank you!");

      const got = received(name);
      const email = got.find((e) => e.kind === "email");
      const row = got.find((e) => e.kind === "row");
      expect(email?.subject).toContain(name);
      expect(email?.replyTo ?? null).toBe(f.variant === "callback" ? null : "visitor@example.com");
      expect(row?.form).toBe(f.stored);
      // Only the table's columns; never an SSN, a date of birth, an address or a file.
      for (const key of row?.keys ?? []) expect(key).not.toMatch(/ssn|birth|address|file|website|token|elapsed/);
      // The static public CSP let the form, Turnstile and the Server Action work, and the
      // site set no cookie on the way (docs/06-SECURITY.md → "Headers").
      expect(violations).toEqual([]);
      checked = true;
      await Promise.all(reads);
      expect(cookies).toEqual([]);
    });

    test("honeypot filled: the visitor sees Thank You, nothing is sent or stored", async ({ page }, info) => {
      await open(page, f.url);
      const form = formOf(page);
      await revealed(form);
      const name = uniqueName(info, "Bot");
      await f.fill(form, name);
      await form.locator('input[name="website"]').evaluate((el: HTMLInputElement) => (el.value = "https://spam.example"));
      await humanPause(page);
      await send(form, f.button);
      await expect(page).toHaveURL(/\/thank-you$/);
      expect(received(name)).toEqual([]);
    });

    test("connection lost while sending: the same error with the phone number, not a crash page", async ({ page }, info) => {
      await open(page, f.url);
      const form = formOf(page);
      await revealed(form);
      await f.fill(form, uniqueName(info, "Offline"));
      await humanPause(page);
      // The Server Action request never reaches the server.
      await page.route(`**${f.url === "/" ? "/" : f.url}`, (route) =>
        route.request().method() === "POST" ? route.abort("internetdisconnected") : route.fallback(),
      );
      await send(form, f.button);
      const alert = form.getByRole("alert");
      await expect(alert).toContainText("Sorry, we could not send your request. Please call us instead.");
      await expect(alert.getByRole("link", { name: /Call 214-256-4111/ })).toHaveAttribute("href", "tel:+12142564111");
      await expect(form.getByRole("textbox", { name: f.firstField })).not.toHaveValue("");
      await expect(form.getByRole("button", { name: f.button })).toBeEnabled();
    });

    test("email and database both fail: an error with the phone number; the entries stay", async ({ page }, info) => {
      await open(page, f.url);
      const form = formOf(page);
      await revealed(form);
      const name = uniqueName(info, "Fail Both");
      await f.fill(form, name);
      await humanPause(page);
      await send(form, f.button);

      const alert = form.getByRole("alert");
      await expect(alert).toContainText("Sorry, we could not send your request. Please call us instead.");
      await expect(alert.getByRole("link", { name: /Call 214-256-4111/ })).toHaveAttribute("href", "tel:+12142564111");
      expect(new URL(page.url()).pathname).toBe(f.url);
      await expect(form.getByRole("textbox", { name: f.firstField })).not.toHaveValue("");
      await expect(form.getByRole("button", { name: f.button })).toBeEnabled();
      expect(received(name)).toEqual([]);
    });
  });
}

/*
 * Turnstile: the server accepts a token only from the live site's hostnames and only
 * for the form it was made for (docs/06-SECURITY.md → "Forms"). Each refused token
 * gets the "could not confirm" message; nothing is sent or stored.
 */
const REFUSED_TOKENS = [
  { what: "a token from Cloudflare's testing keys (hostname example.com, no action)", tokenAction: null },
  { what: "a token made for another form (the home form's action on /contact)", tokenAction: "lead-home" },
] as const;
for (const { what, tokenAction } of REFUSED_TOKENS) {
  test(`Turnstile: ${what} is refused; nothing is sent`, async ({ page }, info) => {
    await stubTurnstile(page, undefined, { tokenAction });
    await open(page, "/contact");
    const form = page.locator('[data-section="contact_form"] form');
    await revealed(form);
    const name = uniqueName(info, "Refused");
    await FORMS[0].fill(form, name);
    await humanPause(page);
    await send(form, "Send Message");
    await expect(form.getByRole("alert")).toContainText("We could not confirm that a person sent this form.");
    expect(new URL(page.url()).pathname).toBe("/contact");
    expect(received(name)).toEqual([]);
  });
}

test("no form asks for a file, an SSN, a date of birth or bank details (docs/06-SECURITY.md → Data kept small)", async ({ page }) => {
  for (const f of FORMS) {
    await open(page, f.url);
    const form = page.locator('[data-section="contact_form"] form');
    await expect(form.locator('input[type="file"]')).toHaveCount(0);
    const fields = await form.locator("input, select, textarea").evaluateAll((els) =>
      els.map((el) => {
        const id = el.getAttribute("id");
        const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent : "";
        return `${el.getAttribute("name") ?? ""} | ${el.getAttribute("autocomplete") ?? ""} | ${label ?? ""}`;
      }),
    );
    expect(fields.length).toBeGreaterThan(3);
    for (const field of fields) {
      expect(field, f.url).not.toMatch(/ssn|social security|birth|dob|bday|bank|routing|account number|tax id|ein|itin|file|upload/i);
    }
  }
});

test("a form request over 64 KB is refused before the action runs; a smaller one goes through", async ({ page }, info) => {
  // A real submission, stopped before it leaves the browser: its Server Action id and body.
  const sent: { action: string; body: string }[] = [];
  await page.route("**/contact", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    sent.push({ action: route.request().headers()["next-action"] ?? "", body: route.request().postData() ?? "" });
    return route.abort();
  });
  await open(page, "/contact");
  const form = page.locator('[data-section="contact_form"] form');
  await revealed(form);
  await FORMS[0].fill(form, uniqueName(info, "Probe"));
  await humanPause(page);
  await send(form, "Send Message");
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  const { action, body } = sent[0];
  expect(action).not.toBe("");

  // The same lead under a new name, sent as the browser sends it, padded with a second
  // argument the action ignores (the lead itself refuses unknown fields).
  const post = (name: string, padding: number) => {
    const args = JSON.parse(body) as unknown[];
    const [first, ...rest] = name.split(" ");
    args[0] = { ...(args[0] as Record<string, unknown>), first_name: first, last_name: rest.join(" ") };
    args[1] = "x".repeat(padding);
    return page.request.post("/contact", {
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" },
      data: JSON.stringify(args),
      maxRedirects: 0,
    });
  };

  const big = uniqueName(info, "Big");
  const refused = await post(big, 70 * 1024);
  expect(refused.status()).toBeGreaterThanOrEqual(400);
  expect(received(big)).toEqual([]);

  const small = uniqueName(info, "Small");
  const accepted = await post(small, 30 * 1024);
  expect(accepted.status()).toBeLessThan(400);
  await expect.poll(() => received(small).map((e) => e.kind).sort()).toEqual(["email", "row"]);
});

test("the form's JavaScript is part of the first load only on the three pages with a form", async ({ request }) => {
  const scripts = async (url: string) => {
    // Script tags and the chunk lists of client components in the page's flight data.
    const html = await (await request.get(url)).text();
    return new Set([...html.matchAll(/\/_next\/static\/chunks\/[\w.-]+\.js/g)].map((m) => m[0]));
  };
  const [home, contact, consult, about, privacy] = await Promise.all(
    ["/", "/contact", "/free-consultation", "/about", "/privacy"].map(scripts),
  );
  // Chunks the three form pages share and the pages without a form do not load.
  const formChunks = [...contact].filter((s) => home.has(s) && consult.has(s) && !about.has(s) && !privacy.has(s));
  expect(formChunks.length).toBeGreaterThan(0);
});
