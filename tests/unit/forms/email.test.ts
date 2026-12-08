import { describe, expect, it, vi } from "vitest";
import { validCallback, validContact, validHome, site } from "./fixtures";
import type { Lead } from "@/lib/forms/schema";

vi.mock("server-only", () => ({}));
const { buildLeadEmail, escapeHtml, headerSafe, leadRows } = await import("@/lib/forms/email");

describe("the lead email to the firm", () => {
  it("subject and rows use the content's words; Reply-To is the lead's email", () => {
    const email = buildLeadEmail(validContact as Lead, site);
    expect(email.subject).toBe("New website request: Contact page form, Ada Lovelace");
    expect(email.replyTo).toBe("ada@example.com");
    expect(email.text).toContain(`${site.form.first_name}: Ada`);
    expect(email.text).toContain(`${site.form.reminders}: No`);
    // Empty optional fields are left out.
    expect(email.text).not.toContain(`${site.form.company}:`);
  });

  it("the call-back form has no email, so no Reply-To", () => {
    const email = buildLeadEmail(validCallback as Lead, site);
    expect(email.replyTo).toBeUndefined();
    expect(email.subject).toBe("New website request: Free Consultation call-back form, Alan Turing");
    expect(leadRows(validCallback as Lead, site)).toContainEqual([site.form.best_time, "Morning"]);
  });

  it("escapes every value in the HTML body", () => {
    const lead = { ...validHome, name: `<img src=x onerror="alert(1)">`, message: `<script>alert('x')</script> & "q"` } as Lead;
    const { html } = buildLeadEmail(lead, site);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt; &amp; &quot;q&quot;");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("no line break can reach a header (subject, Reply-To)", () => {
    // The schema already makes one-line fields one line; the builder checks again.
    const lead = { ...validHome, name: "Eve\r\nBcc: victim@example.com", email: "eve@example.com\r\nX: y" } as Lead;
    const email = buildLeadEmail(lead, site);
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.replyTo).not.toMatch(/[\r\n]/);
    expect(headerSafe("a\u0000b\u2028c\td")).toBe("a b c d");
  });

  it("escapeHtml covers the five special characters", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});
