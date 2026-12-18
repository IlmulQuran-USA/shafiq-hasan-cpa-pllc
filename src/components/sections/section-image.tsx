import Image from "next/image";
import { UserRound } from "lucide-react";
import type { ContentMode } from "@/lib/content";
import { Todo } from "@/components/preview/todo";
import { cn } from "@/lib/utils";
import type { SectionImageData } from "./types";

/** Shape of a photo slot. Each one is a CSS class, so the box is sized before the photo loads. */
export type ImageRatio = "4/3" | "3/2" | "4/5" | "1/1";
export const RATIO: Record<ImageRatio, { className: string; width: number; height: number }> = {
  "4/3": { className: "ratio-4-3", width: 1200, height: 900 },
  "3/2": { className: "ratio-3-2", width: 1200, height: 800 },
  /** Portrait headshot (REAL-01 is 1200×1500). */
  "4/5": { className: "ratio-4-5", width: 1200, height: 1500 },
  /** Team headshot (REAL-04 is 800×800). */
  "1/1": { className: "ratio-1-1", width: 800, height: 800 },
};

/**
 * Where each photo keeps its subject when its box is cut narrower than the file. From
 * 1081px a picture beside text is as tall as the text (globals.css, DESIGN.md §7), so the
 * 4:3 files lose some of their width; the horizontal focus keeps the faces and the work
 * in the frame (checked at 1081, the narrowest cut). A file not listed is centred.
 */
const FOCUS: Record<string, string> = {
  "photos/hero-cpa-client-meeting-dallas.webp": "80% 50%",
  "photos/client-meeting-financial-plan.webp": "35% 50%",
  "photos/accounting-bookkeeping-services.webp": "60% 50%",
  "photos/business-formation-llc.webp": "60% 50%",
  "photos/irs-representation-help.webp": "70% 50%",
  "photos/payroll-services-small-business.webp": "70% 50%",
  "photos/tax-preparation-services.webp": "60% 50%",
};

/** The photo's focus point as an inline style (the public CSP allows style attributes). */
export function focusStyle(file: string): { objectPosition: string } | undefined {
  const at = FOCUS[file];
  return at ? { objectPosition: at } : undefined;
}

/** What stands in for a photo that is not required and not there yet. */
export type ImagePlaceholder = "illustration" | "person";

/**
 * A slot for a real photo of a person: Shafiq Hasan (REAL-01) or a team member
 * (REAL-04), per docs/handoff/05-Images-and-Licensing.md. Until it arrives it shows a
 * plain person outline, never the bar-chart illustration, and it is portrait.
 */
export function isPersonPhoto(image: SectionImageData): boolean {
  return /^REAL-0[14](?!\d)/.test(image.ref ?? "");
}

/**
 * Whether a photo slot takes space on the page (docs/03-CONTENT.md "Image file
 * missing"). In production a missing photo that is not required is left out, and the
 * section drops its image column (owner decision F1, 2026-12-08). Preview keeps the
 * placeholder so the gap stays visible. A missing required photo never reaches
 * production: the build refuses it.
 */
export function imageShown(image: SectionImageData | undefined, mode: ContentMode): image is SectionImageData {
  return !!image && (image.exists || mode === "preview");
}

/**
 * A photo slot (docs/03-CONTENT.md "Image file missing"):
 * - the file exists: next/image with fixed dimensions and `sizes`; `preload` only for
 *   the one image at the top of a page, all others lazy-load;
 * - missing and `required`: yellow placeholder naming the file (preview only; the
 *   production build refuses it);
 * - missing and not required: in preview, a neutral illustration, decorative, no
 *   request; for a person (`placeholder="person"`) a plain outline icon, never a stock
 *   or AI face (CLAUDE.md §4). In production, nothing: callers check `imageShown`
 *   first and lay the section out without the image column.
 * The box has the same shape in every case it is drawn, so nothing shifts.
 */
export function SectionImage({
  image,
  ratio,
  sizes,
  preload = false,
  mode,
  placeholder = "illustration",
  className,
}: {
  image: SectionImageData;
  ratio: ImageRatio;
  sizes: string;
  preload?: boolean;
  mode: ContentMode;
  placeholder?: ImagePlaceholder;
  className?: string;
}) {
  if (!imageShown(image, mode)) return null;
  const r = RATIO[ratio];
  const box = cn("section-media", r.className, className);

  if (image.exists) {
    return (
      <div className={box}>
        <Image
          src={`/images/${image.file}`}
          alt={image.alt}
          width={r.width}
          height={r.height}
          sizes={sizes}
          preload={preload}
          style={focusStyle(image.file)}
          className="section-media-img"
        />
      </div>
    );
  }

  if (image.required && mode === "preview") {
    return (
      <div className={cn(box, "image-missing")}>
        <Todo>{`Photo missing: public/images/${image.file}`}</Todo>
      </div>
    );
  }

  return (
    <div aria-hidden="true" className={cn(box, "image-placeholder")}>
      {placeholder === "person" ? (
        <UserRound focusable="false" className="image-placeholder-person" />
      ) : (
        <PlaceholderIllustration />
      )}
    </div>
  );
}

/** Calm, brand-colored drawing (DESIGN.md §3: tertiary blue for illustration): a few
 *  bars and a rising line. Inline SVG, about half a kilobyte, no network request. */
function PlaceholderIllustration() {
  return (
    <svg viewBox="0 0 240 160" className="image-placeholder-art" focusable="false">
      <rect x="40" y="96" width="24" height="40" rx="4" className="art-tertiary" />
      <rect x="80" y="76" width="24" height="60" rx="4" className="art-secondary" />
      <rect x="120" y="86" width="24" height="50" rx="4" className="art-tertiary" />
      <rect x="160" y="56" width="24" height="80" rx="4" className="art-primary" />
      <path d="M40 80 L92 58 L132 66 L188 32" className="art-line" />
      <line x1="28" y1="136" x2="212" y2="136" className="art-base" />
    </svg>
  );
}
