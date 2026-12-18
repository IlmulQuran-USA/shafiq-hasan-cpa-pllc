import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Calculator, ChevronDown, FileText, Menu, Scale, X } from "lucide-react";
import { Button, ButtonLink, type ButtonVariant } from "@/components/ui/button";
import { Card, CardBody, CardIcon, CardMedia, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/ui/logo";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { TextLink } from "@/components/ui/text-link";
import { Textarea } from "@/components/ui/textarea";
import { ContentText } from "@/components/preview/content-text";
import { HiddenOnLiveNote } from "@/components/preview/hidden-on-live-note";
import { ReviewNote } from "@/components/preview/review-note";
import { CtaBand } from "@/components/layout/cta-band";
import { MapDisclosure } from "@/components/sections/contact-details";
import { getSite } from "@/lib/content";
import { cn } from "@/lib/utils";
import { devOnly } from "../dev-only";

/*
 * Every component and motion of DESIGN.md in every state. Developer page: noindex,
 * and 404 in production (../layout.tsx). Its demo text is for developers only and is
 * never shown on the live site. Forced states use the dev-only `data-demo-state`.
 */

export const metadata: Metadata = { title: "Components (dev)" };

const SECTIONS = [
  ["logo", "Logo"],
  ["colors", "Colors"],
  ["type", "Typography"],
  ["buttons", "Buttons"],
  ["links", "Links"],
  ["cards", "Cards"],
  ["eyebrow", "Eyebrow"],
  ["fields", "Form fields"],
  ["preview", "Preview markers"],
  ["motion", "Motion"],
  ["map", "Map"],
  ["cta-band", "CTA band"],
] as const;

export default function ComponentsPage() {
  devOnly();
  const site = getSite();
  return (
    <div>
      <header className="bg-surface section-y">
        <div className="container-site">
          <Eyebrow>Developer page</Eyebrow>
          <h1>Design system</h1>
          <p className="mt-4 max-w-(--narrow)">
            Every component of DESIGN.md in every state, and every motion of DESIGN.md §9 next to its
            reduced-motion version. Not indexed; not available on the live site.
          </p>
          <nav aria-label="Sections" className="mt-6">
            <ul className="flex flex-wrap gap-x-5">
              {SECTIONS.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`} className="menu-line inline-flex min-h-11 items-center font-semibold">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>

      <Section id="logo" title="Logo" note="DESIGN.md §2: 48px tall, 40px on phones. The colour logo only on white or --bg-secondary; on --bg-dark the white logo (40px, 32px on phones); on --color-primary the name as white text.">
        <div className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-4">
          <Swatch label="On white (--bg-primary)" className="bg-background">
            <Logo />
          </Swatch>
          <Swatch label="On --bg-secondary" className="bg-surface">
            <Logo />
          </Swatch>
          <Swatch label="On --bg-dark: white logo" className="on-dark bg-dark" dark>
            <Logo variant="white" />
          </Swatch>
          <Swatch label="On --color-primary: text version" className="on-dark bg-primary" dark>
            <Logo variant="text" />
          </Swatch>
        </div>
      </Section>

      <Section id="colors" title="Colors" note="DESIGN.md §3. Contrast ratios are against the background named.">
        <ul className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-4">
          {COLORS.map(([token, note]) => (
            <li key={token} className="card">
              <span aria-hidden="true" className="block h-16 border-b" style={{ background: `var(${token})` }} />
              <span className="block p-4">
                <code className="block font-semibold text-heading">{token}</code>
                <span className="text-small text-muted-foreground">{note}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="type" title="Typography" note="DESIGN.md §4: Plus Jakarta Sans, 700 headings, body text (17px, 16px on phones, line height 1.65).">
        <div className="flex flex-col gap-5">
          <Specimen label="H1 · clamp(30px, 4.2vw, 48px)">
            <p className="font-heading text-h1 font-bold text-heading">{site.business.name}</p>
          </Specimen>
          <Specimen label="H2 · clamp(25px, 3vw, 34px)">
            <p className="font-heading text-h2 font-bold text-heading">Accounting and tax services</p>
          </Specimen>
          <Specimen label="H3 · 19px">
            <p className="font-heading text-h3 font-bold text-heading">Card and section title</p>
          </Specimen>
          <Specimen label="Body · 17px / 1.65, --text-body">
            <p className="max-w-(--narrow)">
              Body text sits in Plus Jakarta Sans at 17px with a line height of 1.65. A link in running text is{" "}
              <a href="#type">blue and underlined</a>, never colour alone.
            </p>
          </Specimen>
          <Specimen label="Small · 14px, --text-muted">
            <p className="text-small text-muted-foreground">Small print and helper text.</p>
          </Specimen>
          <Specimen label="Menu · Plus Jakarta Sans 15px uppercase">
            <p className="font-heading text-menu font-bold text-heading uppercase">Services</p>
          </Specimen>
        </div>
      </Section>

      <Section id="buttons" title="Buttons" note="DESIGN.md §7. Hover, focus and active are forced here; hover the default ones to see the motion.">
        <div className="flex flex-col gap-6">
          {(["primary", "outline"] as const).map((v) => (
            <ButtonRow key={v} variant={v} />
          ))}
          <div className="on-dark rounded-card bg-dark p-6">
            <ButtonRow variant="outline-light" dark />
          </div>
          <div className="on-dark rounded-card bg-primary p-6">
            <ButtonRow variant="outline-light" dark label="Outline-light on --color-primary" />
          </div>
        </div>
      </Section>

      <Section id="links" title="Links" note="ButtonLink picks next/link for site paths and <a> for phone, email and outside links. TextLink is the “Learn more →” link.">
        <div className="flex flex-wrap items-center gap-4">
          <ButtonLink href="/dev/components/transition">Internal (next/link)</ButtonLink>
          <ButtonLink href={`tel:${site.business.phone}`} variant="outline">
            Call {site.business.phone}
          </ButtonLink>
          <TextLink href="/dev/components/transition">See the page transition</TextLink>
          <TextLink href="#links" data-demo-state="hover">
            Learn more (hover)
          </TextLink>
        </div>
      </Section>

      <Section id="cards" title="Cards" note="DESIGN.md §7: white, 12px corners, 1px border, shadow. Interactive cards lift 4px on hover and keyboard focus.">
        <div className="grid gap-6 tablet:grid-cols-2 desktop:grid-cols-4">
          <Card>
            <CardBody>
              <CardTitle>Static card</CardTitle>
              <p>No hover motion. For content that is not a link.</p>
            </CardBody>
          </Card>
          <DemoCard title="Interactive card" icon={<Calculator />} />
          <DemoCard title="Hover (forced)" icon={<FileText />} demo />
          <Card interactive>
            <CardMedia>
              <Image
                src="/images/brand/shafiq-hasan-cpa-mark.png"
                alt=""
                width={264}
                height={264}
                sizes="(min-width: 1081px) 280px, (min-width: 761px) 50vw, 100vw"
                className="h-40 w-full bg-surface object-contain p-6"
              />
            </CardMedia>
            <CardBody>
              <CardTitle>
                <Link href="#cards" className="card-link">
                  Card with photo
                </Link>
              </CardTitle>
              <p>The photo zooms 1.03 inside its frame.</p>
            </CardBody>
          </Card>
        </div>
      </Section>

      <Section id="eyebrow" title="Eyebrow" note="DESIGN.md §4: orange dash 32×4px, 2px corners; uppercase blue label, letter spacing 1.5px.">
        <Eyebrow>Our services</Eyebrow>
        <h2 className="text-h2">Heading under an eyebrow</h2>
      </Section>

      <Section id="fields" title="Form fields" note="DESIGN.md §7: 48px, 17px text, 8px corners, 1px --field-border. Errors show an icon and text in --error.">
        <div className="grid gap-x-8 gap-y-6 tablet:grid-cols-2">
          <Field id="f-empty" label="Empty">
            {(p) => <Input {...p} />}
          </Field>
          <Field id="f-filled" label="Filled">
            {(p) => <Input defaultValue="Jane Doe" {...p} />}
          </Field>
          <Field id="f-placeholder" label="With placeholder and hint" hint="We reply within one business day.">
            {(p) => <Input type="email" placeholder="you@example.com" {...p} />}
          </Field>
          <Field id="f-focus" label="Focus (forced)">
            {(p) => <Input data-demo-state="focus" {...p} />}
          </Field>
          <Field id="f-hover" label="Hover (forced)">
            {(p) => <Input data-demo-state="hover" {...p} />}
          </Field>
          <Field id="f-disabled" label="Disabled">
            {(p) => <Input disabled defaultValue="Not editable" {...p} />}
          </Field>
          <Field id="f-required" label="Required" required>
            {(p) => <Input {...p} />}
          </Field>
          <Field id="f-error" label="Error" required error="Please enter your email address.">
            {(p) => <Input type="email" defaultValue="jane@" {...p} />}
          </Field>
          <Field id="f-select" label="Select">
            {(p) => (
              <NativeSelect defaultValue="" {...p}>
                <option value="" disabled>
                  Choose a service
                </option>
                <option>Tax</option>
                <option>Accounting</option>
              </NativeSelect>
            )}
          </Field>
          <Field id="f-select-error" label="Select with error" required error="Please choose a service.">
            {(p) => (
              <NativeSelect defaultValue="" {...p}>
                <option value="" disabled>
                  Choose a service
                </option>
                <option>Tax</option>
              </NativeSelect>
            )}
          </Field>
          <Field id="f-textarea" label="Textarea" className="tablet:col-span-2">
            {(p) => <Textarea rows={4} {...p} />}
          </Field>
          <Field id="f-textarea-error" label="Textarea with error" error="Please keep it under 2,000 characters." className="tablet:col-span-2">
            {(p) => <Textarea rows={3} defaultValue="Too long…" {...p} />}
          </Field>
          <fieldset className="flex flex-col tablet:col-span-2">
            <legend className="field-label">Checkboxes</legend>
            <Checkbox label="Unchecked" />
            <Checkbox label="Checked" defaultChecked />
            <Checkbox label="Focus (forced)" data-demo-state="focus" />
            <Checkbox label="Disabled" disabled />
            <Checkbox label="Disabled and checked" disabled defaultChecked />
            <Checkbox label="Error" aria-invalid />
          </fieldset>
        </div>
      </Section>

      <Section id="preview" title="Preview markers" note="DESIGN.md §7, docs/03-CONTENT.md. Preview mode only; never on the live site.">
        <div className="flex flex-col gap-4">
          <p>
            <ContentText text="Founded in {{TODO: year the firm was founded}}, the firm serves Richardson and the Dallas area." />
          </p>
          <ReviewNote reason="tax claim, needs the firm's approval" />
          <HiddenOnLiveNote />
        </div>
      </Section>

      <Section id="motion" title="Motion" note="DESIGN.md §9. Left: normal. Right: the same parts under reduced motion (nothing moves; only fades remain). Your system setting applies to both columns.">
        <div className="grid gap-8 desktop:grid-cols-2">
          <MotionColumn title="Normal" suffix="n" />
          <MotionColumn title="Reduced motion" suffix="r" reduced />
        </div>
        <div className="mt-10 flex flex-col gap-4">
          <h3>Page cross-fade</h3>
          <p>Follow the link: the page content fades over 250ms. Browser back is instant.</p>
          <div>
            <TextLink href="/dev/components/transition">Go to the transition page</TextLink>
          </div>
        </div>
      </Section>

      <Section id="map" title="Map" note="The Contact page map: closed until opened, nothing loads from the map host before that (tests/e2e/contact.spec.ts). On /contact it appears only once links.map_embed_url is a real address; this demo uses a sample address.">
        <div className="max-w-md">
          <MapDisclosure url={DEMO_MAP_URL} summary={site.ui.map_show} frameTitle={site.ui.map_frame_title} />
        </div>
      </Section>

      <Section id="cta-band" title="CTA band" note="Rendered by each page at the end of its content unless the page's JSON says no_cta. Shown here below, above the footer.">
        <p>The band follows this section.</p>
      </Section>
      <CtaBand site={site} />
    </div>
  );
}

/** Demo only (preview builds): a Google Maps embed address for the map section above. */
const DEMO_MAP_URL = "https://www.google.com/maps?q=100+North+Central+Expressway,+Richardson,+TX+75080&output=embed";

// ── Pieces of this page ─────────────────────────────────────────────────────

function Section({ id, title, note, children }: { id: string; title: string; note: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="section-y scroll-mt-4 border-b">
      <div className="container-site">
        <h2 id={`${id}-title`}>{title}</h2>
        <p className="mt-2 mb-8 max-w-(--narrow) text-muted-foreground">{note}</p>
        {children}
      </div>
    </section>
  );
}

function Swatch({ label, className, dark = false, children }: { label: string; className?: string; dark?: boolean; children: ReactNode }) {
  return (
    <figure className={cn("flex min-h-36 flex-col justify-between gap-4 rounded-card border p-6", className)}>
      {children}
      <figcaption className={cn("text-small", dark ? "text-inverse-muted" : "text-body")}>
        {label}
      </figcaption>
    </figure>
  );
}

function Specimen({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-b pb-5">
      <p className="mb-1 text-small text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

const STATES = [
  ["Default", {}],
  ["Hover", { "data-demo-state": "hover" }],
  ["Focus", { "data-demo-state": "focus" }],
  ["Active", { "data-demo-state": "active" }],
  ["Disabled", { disabled: true }],
  ["Loading", { loading: true }],
] as const;

function ButtonRow({ variant, dark = false, label }: { variant: ButtonVariant; dark?: boolean; label?: string }) {
  return (
    <div>
      <h3 className={cn("mb-3", dark && "text-inverse")}>{label ?? variantName(variant)}</h3>
      <ul className="flex flex-wrap gap-4">
        {STATES.map(([state, props]) => (
          <li key={state}>
            <Button variant={variant} {...props}>
              {state === "Loading" ? "Sending…" : state}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const variantName = (v: ButtonVariant) =>
  ({ primary: "Primary (call to action)", outline: "Outline", "outline-light": "Outline-light on --bg-dark" })[v];

function DemoCard({ title, icon, demo = false }: { title: string; icon: ReactNode; demo?: boolean }) {
  return (
    <Card interactive data-demo-state={demo ? "hover" : undefined}>
      <CardBody>
        <CardIcon>{icon}</CardIcon>
        <CardTitle>
          <Link href="#cards" className="card-link">
            {title}
          </Link>
        </CardTitle>
        <p>Lifts 4px; deeper shadow; blue border; icon tile grows 1.05.</p>
      </CardBody>
    </Card>
  );
}

function MotionColumn({ title, suffix, reduced = false }: { title: string; suffix: string; reduced?: boolean }) {
  const sheetId = `demo-sheet-${suffix}`;
  return (
    <div className={cn("flex flex-col gap-8 rounded-card border p-6", reduced && "reduced-motion border-dashed")}>
      <h3 className="text-h2">{title}</h3>

      <Demo label="Buttons: rise 1px on hover, press to 0.98">
        <div className="flex flex-wrap gap-4">
          <Button>Hover me</Button>
          <Button variant="outline">Press me</Button>
          <Button loading>Sending…</Button>
        </div>
      </Demo>

      <Demo label="Text link: underline grows, arrow slides 4px">
        <TextLink href="#motion">Learn more</TextLink>
      </Demo>

      <Demo label="Menu line under the hovered and the current item">
        <ul className="flex gap-6 font-heading text-menu font-bold uppercase">
          <li>
            <a href="#motion" aria-current="page" className="menu-line inline-flex min-h-11 items-center">
              Home
            </a>
          </li>
          <li>
            <a href="#motion" className="menu-line inline-flex min-h-11 items-center">
              Services
            </a>
          </li>
          <li>
            <a href="#motion" className="menu-line inline-flex min-h-11 items-center">
              Contact
            </a>
          </li>
        </ul>
      </Demo>

      <Demo label="Card lift">
        <DemoCard title="Hover this card" icon={<Scale />} />
      </Demo>

      <Demo label="FAQ: answer fades in and drops 4px; chevron turns">
        <details className="details-motion rounded-card border bg-background">
          <summary className="flex min-h-12 items-center justify-between gap-4 px-5 py-3 font-semibold text-heading">
            Do you work with small businesses?
            <ChevronDown aria-hidden="true" className="details-chevron size-5 shrink-0 text-primary" />
          </summary>
          <p className="px-5 pb-5">Demo answer text for the open state of the question.</p>
        </details>
      </Demo>

      <Demo label="Dropdown: fades in and drops 4px">
        <details className="relative">
          <summary className="btn btn-outline list-none [&::-webkit-details-marker]:hidden">
            Services <ChevronDown aria-hidden="true" />
          </summary>
          <ul className="motion-dropdown absolute top-full left-0 z-10 mt-2 w-64 rounded-card border bg-background p-2 shadow-lift">
            {["Tax", "Accounting", "Payroll"].map((s) => (
              <li key={s}>
                <a href="#motion" className="flex min-h-11 items-center rounded-field px-3 text-heading hover:bg-surface hover:text-primary">
                  {s}
                </a>
              </li>
            ))}
          </ul>
        </details>
      </Demo>

      <Demo label="Mobile menu: slides in from the right; the page dims">
        <button type="button" popoverTarget={sheetId} className="btn btn-outline">
          <Menu aria-hidden="true" /> Open menu
        </button>
        <div
          id={sheetId}
          popover="auto"
          aria-label={`Demo menu (${title})`}
          className={cn(
            "motion-sheet fixed inset-y-0 right-0 left-auto m-0 h-full max-h-none w-[min(360px,85vw)] border-l bg-background p-6 shadow-lift",
            reduced && "reduced-motion",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="font-heading text-h3 font-bold text-heading">Menu</p>
            <button
              type="button"
              popoverTarget={sheetId}
              popoverTargetAction="hide"
              className="inline-flex size-11 items-center justify-center rounded-button text-heading transition-colors hover:bg-surface"
            >
              <X aria-hidden="true" />
              <span className="sr-only">Close menu</span>
            </button>
          </div>
          <ul className="mt-6 flex flex-col">
            {["Home", "Services", "About", "Contact"].map((s) => (
              <li key={s}>
                <a href="#motion" className="flex min-h-12 items-center border-b font-heading text-menu font-bold text-heading uppercase">
                  {s}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </Demo>

      <Demo label="Field error: fades in and slides 4px">
        <Field id={`motion-error-${suffix}`} label="Email" error="Please enter your email address.">
          {(p) => <Input type="email" {...p} />}
        </Field>
      </Demo>

      <Demo label="Spinner (the only loop)">
        <span className="text-primary">
          <Spinner className="size-6" />
        </span>
      </Demo>

      <Demo label="Scroll reveal with stagger; eyebrow dash grows">
        <Eyebrow reveal>Revealed section</Eyebrow>
        <ul className="reveal-group grid gap-4">
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="card p-5">
              <p className="font-heading font-bold text-primary">Item {i + 1}</p>
              <p className="text-small text-muted-foreground">Fades in and rises 16px as it enters the screen.</p>
            </li>
          ))}
        </ul>
      </Demo>
    </div>
  );
}

function Demo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small font-semibold text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

const COLORS: [string, string][] = [
  ["--color-primary", "Brand blue. 6.9:1 on white; white text on it 6.9:1."],
  ["--color-secondary", "Hover blue. 4.8:1 on white."],
  ["--color-tertiary", "Accent lines and icons only: 3.1:1 on white."],
  ["--color-accent", "CTA orange. Never as text on light; never white text on it (2.5:1)."],
  ["--cta-background", "Primary button. Navy text on it 5.8:1."],
  ["--cta-hover", "Primary button hover. Navy text on it 4.9:1."],
  ["--cta-text", "Text on orange."],
  ["--bg-primary", "Page background."],
  ["--bg-secondary", "Hero and banner background."],
  ["--bg-dark", "CTA band and footer. White text 14.6:1."],
  ["--text-heading", "Headings. 14.6:1 on white."],
  ["--text-body", "Body text. 10.4:1 on white, 9.7:1 on --bg-secondary."],
  ["--text-muted", "Helper text. 4.8:1 on white; 4.45:1 on --bg-secondary, so large text only there."],
  ["--text-inverse-muted", "Text on --bg-dark. 9.9:1."],
  ["--border-color", "Card and section lines (decorative)."],
  ["--field-border", "Field borders. 4.8:1 on white."],
  ["--error", "Errors and the required *. 6.6:1 on white."],
  ["--inverse-hover", "Hover on dark bands."],
  ["--link-color", "Links. 6.9:1 on white."],
  ["--hover-color", "Link hover. 4.8:1 on white."],
];
