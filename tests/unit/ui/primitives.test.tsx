// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, ...props }: ComponentProps<"a"> & { href: string }) => (
    <a href={href} data-next-link="" {...props} />
  ),
}));
vi.mock("next/image", () => ({
  default: ({ loading, alt, src, width, height, sizes }: ComponentProps<"img">) => (
    // eslint-disable-next-line @next/next/no-img-element -- a stand-in for next/image in tests
    <img loading={loading} alt={alt} src={String(src)} width={width} height={height} sizes={sizes} />
  ),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/elsewhere" }));
vi.mock("@/lib/content", () => ({ getSite: () => ({ business: { name: "Test Firm PLLC" } }) }));

const { Button, ButtonLink } = await import("@/components/ui/button");
const { Field } = await import("@/components/ui/field");
const { Input } = await import("@/components/ui/input");
const { Logo } = await import("@/components/ui/logo");
const { ContentText } = await import("@/components/preview/content-text");

afterEach(cleanup);

describe("Button", () => {
  it("is a type=button primary button by default", () => {
    render(<Button>Send</Button>);
    const b = screen.getByRole("button", { name: "Send" });
    expect(b.getAttribute("type")).toBe("button");
    expect(b.className).toContain("btn-primary");
  });

  it("loading keeps the text, adds a spinner, sets aria-busy and blocks clicks", () => {
    const { container } = render(<Button loading>Sending</Button>);
    const b = screen.getByRole("button", { name: "Sending" });
    expect(b.getAttribute("aria-busy")).toBe("true");
    expect((b as HTMLButtonElement).disabled).toBe(true);
    expect(container.querySelector("svg.spinner")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("ButtonLink", () => {
  it("uses next/link for site paths", () => {
    render(<ButtonLink href="/contact">Contact</ButtonLink>);
    expect(screen.getByRole("link").hasAttribute("data-next-link")).toBe(true);
  });

  it("uses a plain <a> for tel: and mailto:, in the same tab", () => {
    render(<ButtonLink href="tel:+19725550100">Call</ButtonLink>);
    const a = screen.getByRole("link");
    expect(a.hasAttribute("data-next-link")).toBe(false);
    expect(a.getAttribute("target")).toBeNull();
  });

  it("opens outside links in a new tab with rel=noopener noreferrer", () => {
    render(<ButtonLink href="https://example.com/portal">Portal</ButtonLink>);
    const a = screen.getByRole("link");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("treats protocol-relative URLs as outside links", () => {
    render(<ButtonLink href="//evil.example">X</ButtonLink>);
    expect(screen.getByRole("link").hasAttribute("data-next-link")).toBe(false);
  });
});

describe("Field", () => {
  it("connects label, hint, error and required to the control", () => {
    render(
      <Field id="email" label="Email" required hint="We reply in a day." error="Please enter your email.">
        {(p) => <Input type="email" {...p} />}
      </Field>,
    );
    const input = screen.getByLabelText(/Email/);
    expect(input.id).toBe("email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("email-hint email-error");
    expect((input as HTMLInputElement).required).toBe(true);
    expect(document.getElementById("email-error")?.textContent).toContain("Please enter your email.");
    expect(document.querySelector(".field-required")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("leaves aria-invalid and aria-describedby off a plain field", () => {
    render(<Field id="name" label="Name">{(p) => <Input {...p} />}</Field>);
    const input = screen.getByLabelText("Name");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("ContentText", () => {
  it("shows TODOs as yellow [markers] and keeps the rest as text", () => {
    const { container } = render(<p><ContentText text="Founded in {{TODO: year}}, Richardson." /></p>);
    expect(container.querySelector("mark.todo")?.textContent).toBe("[year]");
    expect(container.textContent).toBe("Founded in [year], Richardson.");
  });
});

describe("Logo", () => {
  it("uses the firm name as alt text and links home", () => {
    render(<Logo />);
    const img = screen.getByRole("img");
    expect(img.getAttribute("alt")).toBe("Test Firm PLLC");
    expect(img.getAttribute("loading")).toBe("eager");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/");
  });

  it("header: the trimmed colour logo (1009×256), 189×48, one 189px size (owner, 2026-12-17)", () => {
    render(<Logo />);
    const img = screen.getByRole("img");
    expect(img.getAttribute("src")).toBe("/images/brand/shafiq-hasan-cpa-logo-v2.png");
    expect([img.getAttribute("width"), img.getAttribute("height")]).toEqual(["189", "48"]);
    expect(Math.round((48 * 1009) / 256)).toBe(189);
    expect(img.getAttribute("sizes")).toBe("189px");
  });

  it("white variant: the white logo, lazy, linking home, with the firm name as alt text", () => {
    render(<Logo variant="white" />);
    const img = screen.getByRole("img");
    expect(img.getAttribute("alt")).toBe("Test Firm PLLC");
    expect(img.getAttribute("src")).toBe("/images/brand/shafiq-hasan-cpa-logo-white-v2.png");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(screen.getByRole("link").getAttribute("href")).toBe("/");
  });

  it("text variant renders the name as text", () => {
    render(<Logo variant="text" />);
    expect(screen.getByRole("link", { name: "Test Firm PLLC" })).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
