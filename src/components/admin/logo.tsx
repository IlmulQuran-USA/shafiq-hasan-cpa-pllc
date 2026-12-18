import { getImageProps } from "next/image";
import { fill } from "@/lib/admin/format";
import { adminText, firmName } from "@/lib/admin/text";

/*
 * The firm's colour logo in the admin (DESIGN.md §2: the colour logo on white or
 * --bg-secondary), the header's size on every screen: 48px tall from 761px, 40px on phones.
 * The side menu, the phone top bar and the sign-in screens.
 *
 * The trimmed file (…-logo-v2.png, 1009×256), as in the header, so the logo you see is as
 * tall as its box. Through the image optimizer, but drawn as a plain <img>: next/image's
 * <Image> adds an inline style attribute, which the admin's nonce CSP (no 'unsafe-inline')
 * would block. The width and height attributes and the CSS (.adm-logo img: height and
 * aspect-ratio) reserve its box, so nothing moves when the file arrives. Eager: it is
 * always at the top of the screen.
 */
const { props } = getImageProps({
  src: "/images/brand/shafiq-hasan-cpa-logo-v2.png",
  alt: firmName,
  width: 189,
  height: 48,
  loading: "eager",
});
const image = { ...props, style: undefined };

/**
 * The logo, linking to the public home page in a new tab (the owner, 2026-12-18): staff
 * keep the admin open. A plain link, so nothing is prefetched; its name says where it goes
 * and that a new tab opens. The Dashboard is the menu's first item.
 */
export function AdminLogoLink() {
  return (
    <a
      href="/"
      target="_blank"
      rel="noopener noreferrer"
      className="adm-logo"
      aria-label={fill(adminText.header.site_home, { firm: firmName })}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- the optimizer's own props, without the inline style (above) */}
      <img {...image} alt="" />
    </a>
  );
}
