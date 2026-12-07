import type { Metadata } from "next";
import { Eyebrow } from "@/components/ui/eyebrow";
import { TextLink } from "@/components/ui/text-link";
import { devOnly } from "../../dev-only";

/* Second developer page, to show the page cross-fade (DESIGN.md §9). */
export const metadata: Metadata = { title: "Page transition (dev)" };

export default function TransitionDemoPage() {
  devOnly();
  return (
    <main className="bg-surface section-y min-h-dvh">
      <div className="container-site">
        <Eyebrow>Developer page</Eyebrow>
        <h1>Page transition</h1>
        <p className="mt-4 max-w-(--narrow)">
          This page faded in. Follow the link back to fade out again; the browser back button switches
          instantly.
        </p>
        <div className="mt-6">
          <TextLink href="/dev/components#motion">Back to the components</TextLink>
        </div>
      </div>
    </main>
  );
}
