import { describe, expect, it } from "vitest";
import {
  ContentError,
  assertLaunchable,
  hasTodo,
  parseContentMode,
  prepareGlobal,
  preparePage,
  prepareSection,
  resolveMeta,
  resolveVars,
  splitTodos,
  stripTodos,
  todoTexts,
} from "@/lib/content/rules";
import { SiteSchema, type Section } from "@/lib/content/schema";
import realSiteJson from "../../../content/site.json";
import { TODO, makeCtx, makePage, makeSite } from "./fixtures";

describe("TODO markers", () => {
  it.each([
    "{{TODO: phone}}",
    "{{ TODO: phone }}",
    "{{TODO:phone}}",
    "{{  TODO  :  phone  }}",
  ])("recognises %s", (s) => {
    expect(hasTodo(s)).toBe(true);
    expect(todoTexts(s)).toEqual(["phone"]);
  });

  it("ignores text without markers and plain variables", () => {
    expect(hasTodo("Call 555-0100")).toBe(false);
    expect(hasTodo("{{business.phone}}")).toBe(false);
  });

  it("finds several markers in one string", () => {
    expect(todoTexts(`${TODO("a")} and ${TODO("b")}`)).toEqual(["a", "b"]);
  });

  it("splits text into plain and TODO parts", () => {
    expect(splitTodos(`Since ${TODO("year")}, with care`)).toEqual([
      { kind: "text", value: "Since " },
      { kind: "todo", value: "year" },
      { kind: "text", value: ", with care" },
    ]);
    expect(splitTodos("plain")).toEqual([{ kind: "text", value: "plain" }]);
  });

  it("strips markers and tidies spaces", () => {
    expect(stripTodos(`Tax help ${TODO("city")} in Texas`)).toBe("Tax help in Texas");
  });
});

describe("variables", () => {
  const site = makeSite();

  it("replaces a path with its site.json value", () => {
    expect(resolveVars("Call {{business.phone}}", site)).toBe("Call 555-0100");
    expect(resolveVars("{{ business.phone }}", site)).toBe("555-0100");
  });

  it("a value ending in a full stop before a full stop in the text gives one full stop (D1)", () => {
    const dotted = makeSite((s) => (s.business.name = "Test CPA P.L.L.C."));
    expect(resolveVars("© 2026 {{business.name}}. All rights reserved.", dotted)).toBe(
      "© 2026 Test CPA P.L.L.C. All rights reserved.",
    );
    expect(resolveVars("At {{business.name}}, we help.", dotted)).toBe("At Test CPA P.L.L.C., we help.");
    expect(resolveVars("{{business.name}}", dotted)).toBe("Test CPA P.L.L.C.");
    // Any other value keeps the text's own full stop.
    expect(resolveVars("Call {{business.phone}}.", dotted)).toBe("Call 555-0100.");
    // The real copyright line, with the real name.
    const realSite = SiteSchema.parse(realSiteJson);
    expect(resolveVars(realSite.ui.copyright, realSite)).toMatch(
      /^© \d{4} Shafiq Hasan CPA P\.L\.L\.C\. All rights reserved\.$/,
    );
  });

  it("resolves nested variables up to 5 levels", () => {
    const nested = makeSite((s) => {
      s.business.tagline = "{{business.owner_title}}";
      s.business.owner_title = "{{business.hours}}";
      s.business.hours = "{{business.city}}";
      s.business.city = "{{business.zip}}";
      s.business.zip = "75080";
    });
    // tagline → owner_title → hours → city → zip → value: 5 levels.
    expect(resolveVars("{{business.tagline}}", nested)).toBe("75080");
  });

  it("throws when variables nest deeper than 5 levels", () => {
    const loop = makeSite((s) => {
      s.business.tagline = "{{business.owner_title}}";
      s.business.owner_title = "{{business.tagline}}";
    });
    expect(() => resolveVars("{{business.tagline}}", loop)).toThrow(ContentError);
  });

  it("throws on an unknown path or a non-text value", () => {
    expect(() => resolveVars("{{business.nope}}", site)).toThrow(/Unknown variable/);
    expect(() => resolveVars("{{business.states_served}}", site)).toThrow(/not a text value/);
  });

  it("throws on a malformed marker", () => {
    expect(() => resolveVars("{{TODO phone}}", site)).toThrow(/Malformed/);
    expect(() => resolveVars("{{phone}}", site)).toThrow(/Malformed/);
  });

  it("keeps a TODO that a variable resolves to", () => {
    const s = makeSite((x) => {
      x.business.years_experience = TODO("years");
    });
    expect(todoTexts(resolveVars("{{business.years_experience}}+ years", s))).toEqual(["years"]);
  });

  it("strips TODOs from title and description in both modes", () => {
    expect(resolveMeta(`About ${TODO("x")} us`, site)).toBe("About us");
  });
});

describe("CONTENT_MODE", () => {
  it("defaults to preview and rejects unknown values", () => {
    expect(parseContentMode(undefined)).toBe("preview");
    expect(parseContentMode("")).toBe("preview");
    expect(parseContentMode("production")).toBe("production");
    expect(() => parseContentMode("prod")).toThrow(ContentError);
  });
});

describe("visible text and attributes", () => {
  const section: Section = {
    type: "text",
    heading: `Hello ${TODO("name")}`,
    paragraphs: ["Fine"],
    link: { label: "Reviews", href: TODO("google link") },
  };

  it("preview: text keeps the marker, a link with a TODO becomes empty", () => {
    const r = prepareSection(section, 0, "index", makeCtx("preview"));
    expect(r.visible).toBe(true);
    const s = r.section as Extract<typeof r.section, { type: "text" }>;
    expect(s.heading).toContain("{{TODO: name}}");
    expect(s.link && "href" in s.link && s.link.href).toBe("");
  });

  it("both are launch blockers", () => {
    const r = prepareSection(section, 0, "index", makeCtx("production"));
    expect(r.findings.map((f) => [f.detail, f.blocksLaunch])).toEqual([
      ["name", true],
      ["google link", true],
    ]);
  });
});

describe("hide_if_todo", () => {
  const reviews = (quote: string): Section => ({
    type: "reviews",
    heading: "What clients say",
    hide_if_todo: true,
    items: [{ quote, name: "Ann", detail: "Store" }],
  });

  it("preview: shown with the hidden-on-live note", () => {
    const r = prepareSection(reviews(TODO("review")), 0, "index", makeCtx("preview"));
    expect(r).toMatchObject({ visible: true, hiddenOnLive: true });
    expect(r.findings[0]).toMatchObject({ kind: "todo", blocksLaunch: false });
  });

  it("production: not rendered, not a failure", () => {
    const r = prepareSection(reviews(TODO("review")), 0, "index", makeCtx("production"));
    expect(r.visible).toBe(false);
    expect(r.findings.every((f) => !f.blocksLaunch)).toBe(true);
  });

  it("a TODO reached through a variable also hides the section", () => {
    const site = makeSite((s) => {
      s.links.google_profile = TODO("profile");
    });
    const section: Section = { ...(reviews("Great") as object), link: { label: "More", href: "{{links.google_profile}}" } } as Section;
    expect(prepareSection(section, 0, "index", makeCtx("production", site)).visible).toBe(false);
  });

  it("rendered normally once everything is filled", () => {
    const r = prepareSection(reviews("Great service"), 0, "index", makeCtx("production"));
    expect(r).toMatchObject({ visible: true, hiddenOnLive: false, findings: [] });
  });
});

describe("optional items", () => {
  const stats: Section = {
    type: "stats",
    items: [
      { value: "{{business.years_experience}}+", label: "Years" },
      { value: "{{business.clients_served}}+", label: "Clients", optional: true },
    ],
  };
  const site = makeSite((s) => {
    s.business.clients_served = TODO("clients");
  });

  it("preview: kept and shown in yellow", () => {
    const r = prepareSection(stats, 0, "index", makeCtx("preview", site));
    const s = r.section as Extract<typeof r.section, { type: "stats" }>;
    expect(s.items).toHaveLength(2);
    expect(s.items[1].value).toContain("{{TODO: clients}}");
  });

  it("production: dropped, not a failure", () => {
    const r = prepareSection(stats, 0, "index", makeCtx("production", site));
    const s = r.section as Extract<typeof r.section, { type: "stats" }>;
    expect(s.items.map((i) => i.label)).toEqual(["Years"]);
    expect(r.findings).toEqual([expect.objectContaining({ detail: "clients", blocksLaunch: false })]);
  });

  it("a TODO in a non-optional item still blocks", () => {
    const s2 = makeSite((s) => {
      s.business.years_experience = TODO("years");
    });
    const r = prepareSection(stats, 0, "index", makeCtx("production", s2));
    expect(r.findings).toEqual([expect.objectContaining({ detail: "years", blocksLaunch: true })]);
  });
});

describe("review", () => {
  const faq = (extra: Partial<Section> = {}): Section =>
    ({ type: "faq", heading: "FAQ", items: [{ q: "Q", a: "A" }], review: "Tax answers", ...extra }) as Section;

  it("preview: shown with the needs-review note", () => {
    const r = prepareSection(faq(), 0, "index", makeCtx("preview"));
    expect(r.needsReview).toBe("Tax answers");
    expect(r.findings).toEqual([expect.objectContaining({ kind: "review", blocksLaunch: true })]);
  });

  it("reviewed: true clears it", () => {
    const r = prepareSection(faq({ reviewed: true }), 0, "index", makeCtx("production"));
    expect(r.needsReview).toBeNull();
    expect(r.findings).toEqual([]);
  });

  it("a review on a hidden section does not block launch", () => {
    const hidden = faq({ hide_if_todo: true, heading: TODO("heading") } as Partial<Section>);
    const r = prepareSection(hidden, 0, "index", makeCtx("production"));
    expect(r.visible).toBe(false);
    expect(r.findings.every((f) => !f.blocksLaunch)).toBe(true);
  });
});

describe("images", () => {
  const banner = (required?: boolean): Section => ({
    type: "banner",
    heading: "Hi",
    image: { file: "photos/a.jpg", alt: "A", ref: "AI-1", ...(required ? { required } : {}) },
  });

  it("marks whether the file exists", () => {
    const r = prepareSection(banner(), 0, "index", makeCtx("preview", makeSite(), ["photos/a.jpg"]));
    const s = r.section as Extract<typeof r.section, { type: "banner" }>;
    expect(s.image?.exists).toBe(true);
    expect(r.findings).toEqual([]);
  });

  it("a missing optional image is listed but never blocks", () => {
    const r = prepareSection(banner(), 0, "index", makeCtx("production"));
    expect(r.findings).toEqual([
      expect.objectContaining({ kind: "image", detail: "photos/a.jpg", blocksLaunch: false }),
    ]);
  });

  it("a missing required image blocks launch", () => {
    const r = prepareSection(banner(true), 0, "index", makeCtx("preview"));
    expect(r.findings).toEqual([expect.objectContaining({ kind: "image", blocksLaunch: true })]);
  });

  it("a missing required image inside a hidden section does not block", () => {
    const team: Section = {
      type: "team",
      heading: "Team",
      hide_if_todo: true,
      items: [{ name: TODO("name"), role: "CPA", text: "Hi", image: { file: "photos/t.jpg", alt: "T", ref: "R", required: true } }],
    };
    const r = prepareSection(team, 0, "about", makeCtx("production"));
    expect(r.findings.find((f) => f.kind === "image")?.blocksLaunch).toBe(false);
  });
});

describe("site-derived section fields", () => {
  it("booking gets the booking URL as a link (TODO → empty, blocking)", () => {
    const site = makeSite((s) => {
      s.links.booking_url = TODO("booking link");
    });
    const r = prepareSection({ type: "booking", heading: "Pick a time" }, 0, "free-consultation", makeCtx("preview", site));
    const s = r.section as Extract<typeof r.section, { type: "booking" }>;
    expect(s.url).toBe("");
    expect(r.findings).toEqual([expect.objectContaining({ detail: "booking link", blocksLaunch: true })]);
  });

  it("states lists business.states_served", () => {
    const r = prepareSection({ type: "states", heading: "Areas" }, 0, "contact", makeCtx("preview"));
    const s = r.section as Extract<typeof r.section, { type: "states" }>;
    expect(s.states).toEqual(["Texas", "Florida"]);
  });

  it("icon_grid with `only` keeps only those industries", () => {
    const r = prepareSection({ type: "icon_grid", heading: "Who we help", only: ["Pharmacy"] }, 0, "index", makeCtx("preview"));
    const s = r.section as Extract<typeof r.section, { type: "icon_grid" }>;
    expect(s.industries).toEqual([{ group: "Retail", icon: "store", items: ["Pharmacy"] }]);
  });

  it("icon_grid: an item with its own icon keeps it, `only` matches it by name, and a plain name stays a name", () => {
    const ctx = makeCtx("preview", makeSite((s) => {
      s.industries = [{ group: "Property", icon: "truck", items: [{ name: "Rentals", icon: "building" }, "Trucking"] }];
    }));
    const all = prepareSection({ type: "icon_grid", heading: "Who we help" }, 0, "index", ctx);
    const a = all.section as Extract<typeof all.section, { type: "icon_grid" }>;
    expect(a.industries).toEqual([
      { group: "Property", icon: "truck", items: [{ name: "Rentals", icon: "building" }, "Trucking"] },
    ]);
    const only = prepareSection({ type: "icon_grid", heading: "Who we help", only: ["Rentals"] }, 0, "index", ctx);
    const o = only.section as Extract<typeof only.section, { type: "icon_grid" }>;
    expect(o.industries).toEqual([{ group: "Property", icon: "truck", items: [{ name: "Rentals", icon: "building" }] }]);
  });

  it("icon_grid `only` with a name not in site.json fails in both modes", () => {
    for (const mode of ["preview", "production"] as const) {
      expect(() =>
        prepareSection(
          { type: "icon_grid", heading: "Who we help", only: ["Pharmacy", "Bakery"] },
          0,
          "index",
          makeCtx(mode),
        ),
      ).toThrow(/not in site\.json.*"Bakery"/);
    }
  });
});

describe("preparePage", () => {
  const page = makePage(
    [
      { type: "banner", heading: "Hi" },
      { type: "reviews", heading: "Reviews", hide_if_todo: true, items: [{ quote: TODO("q"), name: "A", detail: "B" }] },
    ],
    { title: `Title ${TODO("t")}`, no_cta: true },
  );

  it("drops hidden sections in production and keeps them in preview", () => {
    expect(preparePage("index", page, makeCtx("production")).sections).toHaveLength(1);
    expect(preparePage("index", page, makeCtx("preview")).sections).toHaveLength(2);
  });

  it("strips TODOs from the title without blocking", () => {
    const p = preparePage("index", page, makeCtx("production"));
    expect(p.title).toBe("Title");
    expect(p.noCta).toBe(true);
    expect(p.findings.filter((f) => f.blocksLaunch)).toEqual([]);
  });

  it("findings are the same in both modes", () => {
    const strip = (m: "preview" | "production") => preparePage("index", page, makeCtx(m)).findings;
    expect(strip("production")).toEqual(strip("preview"));
  });
});

describe("prepareGlobal", () => {
  it("leaves out NONE and TODO social links without blocking", () => {
    const site = makeSite((s) => {
      s.links.instagram = TODO("instagram");
      s.links.google_profile = "NONE";
    });
    const g = prepareGlobal(site, makeCtx("production", site));
    expect(g.value.social).toEqual([{ name: "facebook", url: "https://facebook.com/example" }]);
    expect(g.value.sameAs).toEqual(["https://facebook.com/example"]);
    expect(g.findings).toEqual([expect.objectContaining({ detail: "instagram", blocksLaunch: false })]);
  });

  it("the Google profile is a social link right after Facebook, and every sameAs URL is a social link (D30)", () => {
    const site = makeSite((s) => (s.links.instagram = "NONE"));
    const g = prepareGlobal(site, makeCtx("production", site)).value;
    expect(g.social).toEqual([
      { name: "facebook", url: "https://facebook.com/example" },
      { name: "google", url: "https://g.example.com" },
    ]);
    expect(g.sameAs).toEqual(g.social.map((s) => s.url));
    expect(g.ui.social.google).toBe("Google reviews");
    // A TODO profile is neither shown nor in sameAs, and blocks nothing.
    const todo = makeSite((s) => (s.links.google_profile = TODO("profile")));
    const t = prepareGlobal(todo, makeCtx("production", todo));
    expect(t.value.sameAs).not.toContain("https://g.example.com");
    expect(t.findings).toEqual([expect.objectContaining({ detail: "profile", blocksLaunch: false })]);
  });

  it('a license line of "NONE" is empty (nothing renders) and blocks nothing', () => {
    const site = makeSite((s) => (s.business.license_line = "NONE"));
    for (const mode of ["preview", "production"] as const) {
      const g = prepareGlobal(site, makeCtx(mode, site));
      expect(g.value.business.license_line).toBe("");
      expect(g.findings).toEqual([]);
    }
  });

  it("does not expose WhatsApp", () => {
    const g = prepareGlobal(makeSite(), makeCtx("preview"));
    expect(JSON.stringify(g.value)).not.toMatch(/whatsapp/i);
  });

  it.each([
    ["license_line", (s: ReturnType<typeof makeSite>) => (s.business.license_line = TODO("license"))],
    ["site.domain", (s: ReturnType<typeof makeSite>) => (s.site.domain = TODO("domain"))],
    ["forms.notify_email", (s: ReturnType<typeof makeSite>) => (s.forms.notify_email = TODO("email"))],
  ])("a TODO in %s blocks launch", (_, patch) => {
    const site = makeSite((s) => {
      patch(s);
    });
    const g = prepareGlobal(site, makeCtx("preview", site));
    expect(g.findings).toEqual([expect.objectContaining({ blocksLaunch: true })]);
  });
});

describe("assertLaunchable", () => {
  const blocking = [{ kind: "todo" as const, page: "index" as const, where: "hero", path: "x", detail: "d", blocksLaunch: true }];

  it("throws only in production with blocking findings", () => {
    expect(() => assertLaunchable("preview", blocking, "index")).not.toThrow();
    expect(() => assertLaunchable("production", [], "index")).not.toThrow();
    expect(() => assertLaunchable("production", blocking, "index")).toThrow(ContentError);
  });
});
