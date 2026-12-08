/**
 * Preview mode only (docs/03-CONTENT.md "Two modes"). Tooling text, like the review
 * note: it never appears on the live site, so it is not part of content/.
 */
export function PreviewBar() {
  return (
    <p role="note" className="preview-bar">
      Preview — not the live site. Yellow marks missing information; blue boxes await the firm&rsquo;s
      review.
    </p>
  );
}
