/** Preview mode only: a section that needs the firm's written approval (docs/03-CONTENT.md). */
export function ReviewNote({ reason }: { reason: string }) {
  return (
    <p role="note" className="review-note">
      Needs review before publishing: {reason}
    </p>
  );
}
