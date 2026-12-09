import { defineConfig } from "@playwright/test";
import { formEnv } from "./tests/e2e/form-env";

/*
 * End-to-end tests against the production build (`npm run build` first).
 * Chromium and WebKit (Safari's engine: many visitors use an iPhone), each at a
 * phone width (375) and a desktop width (1440).
 */
const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${port}`;
/** The admin specs' address (tests/e2e/admin-helpers.ts uses the same rule). */
const tlsPort = Number(process.env.PLAYWRIGHT_TLS_PORT ?? port + 343);
const adminBaseURL = `https://127.0.0.1:${tlsPort}`;

const phone = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true };
const desktop = { viewport: { width: 1440, height: 900 } };

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium-375", use: { browserName: "chromium", ...phone } },
    { name: "chromium-1440", use: { browserName: "chromium", ...desktop } },
    { name: "webkit-375", use: { browserName: "webkit", ...phone } },
    { name: "webkit-1440", use: { browserName: "webkit", ...desktop } },
  ],
  webServer: [
    {
      // 127.0.0.1: `next start` may otherwise listen on IPv6 only.
      command: `npx next start -H 127.0.0.1 -p ${port}`,
      url: baseURL,
      // Never reuse a running server: it would not have the stubs of the outside services,
      // and the form tests would send real email and write real rows.
      reuseExistingServer: false,
      timeout: 120_000,
      // The forms' outside services are stubbed in the server process (tests/e2e/form-env.ts).
      env: formEnv,
    },
    {
      // HTTPS in front of the same server for the admin specs: the admin's session cookie
      // is Secure, and WebKit outside macOS never sends one over http (tests/e2e/stubs/tls-proxy.mjs).
      command: "node tests/e2e/stubs/tls-proxy.mjs",
      url: `${adminBaseURL}/robots.txt`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { PLAYWRIGHT_PORT: String(port), PLAYWRIGHT_TLS_PORT: String(tlsPort) },
    },
  ],
});
