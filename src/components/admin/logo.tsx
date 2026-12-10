import { getImageProps } from "next/image";
import Link from "next/link";
import { fill } from "@/lib/admin/format";
import { adminText, firmName } from "@/lib/admin/text";

/*
 * The firm's colour logo in the admin (DESIGN.md §2: the colour logo on white or
 * --bg-secondary), 40px tall: the side menu, the phone top bar and the sign-in card.
 *
 * Through the image optimizer, but drawn as a plain <img>: next/image's <Image> adds an
 * inline style attribute, which the admin's nonce CSP (no 'unsafe-inline') would block.
 * The width and height attributes and the CSS (.adm-logo img: height and aspect-ratio)
 * reserve its box, so nothing moves when the file arrives. Eager: it is always at the
 * top of the screen.
 */
const { props } = getImageProps({
  src: "/images/brand/shafiq-hasan-cpa-logo.png",
  alt: firmName,
  width: 152,
  height: 40,
  loading: "eager",
});
const image = { ...props, style: undefined };

/** The logo linking to the admin home (side menu, top bar); its name is the link's. */
export function AdminLogoLink() {
  return (
    <Link
      href="/admin"
      prefetch={false}
      className="adm-logo"
      aria-label={fill(adminText.header.home, { firm: firmName })}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- the optimizer's own props, without the inline style (above) */}
      <img {...image} alt="" />
    </Link>
  );
}

/** The logo alone (the sign-in card): the firm's name is its alt text. */
export function AdminLogo() {
  return (
    <span className="adm-logo">
      {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
      <img {...image} alt={firmName} />
    </span>
  );
}
