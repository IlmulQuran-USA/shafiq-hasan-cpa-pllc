/**
 * supabase-js hands the QR code over as "data:image/svg+xml;utf-8," followed by raw SVG.
 * Raw SVG in a data URL breaks at characters such as "#", so it is encoded here. Used by
 * the sign-in page's first-time set-up and the Settings set-up page.
 */
export function qrSource(qr: string) {
  const svg = qr.replace(/^data:image\/svg\+xml;utf-8,/, "");
  return svg.startsWith("<") ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : qr;
}
