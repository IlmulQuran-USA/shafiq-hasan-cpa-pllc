import Link from "next/link";
import { fill } from "@/lib/admin/format";
import { adminText } from "@/lib/admin/text";

const t = adminText.leads;

/** Previous / "Page 2 of 5" / Next, for the admin's paged lists. Nothing when there is one page. */
export function Pager({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={t.pagination} className="adm-pager">
      {page > 1 ? (
        <Link href={href(Math.min(page, pages) - 1)} prefetch={false} className="btn btn-outline" rel="prev">
          {t.previous}
        </Link>
      ) : (
        <span />
      )}
      <span className="adm-pager-at">{fill(t.page_of, { page: Math.min(page, pages), pages })}</span>
      {page < pages ? (
        <Link href={href(page + 1)} prefetch={false} className="btn btn-outline" rel="next">
          {t.next}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
