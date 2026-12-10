import { adminText } from "@/lib/admin/text";

/**
 * While an admin page loads: the shape of a page (heading, intro, a panel of rows) in
 * the same boxes, so nothing moves when the page arrives. The menu stays usable.
 */
export default function AdminLoading() {
  return (
    <div className="adm-skeleton" role="status" aria-label={adminText.loading.label}>
      <span className="adm-skeleton-title" />
      <span className="adm-skeleton-line" />
      <div className="adm-panel adm-skeleton-panel">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="adm-skeleton-row" />
        ))}
      </div>
    </div>
  );
}
