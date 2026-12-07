import { X } from "lucide-react";
import type { GlobalContent } from "@/lib/content";
import { SearchBox } from "./search-box";

/**
 * The search panel: a native popover that drops in at the top of the window, over
 * the header, with the page dimmed behind it. No anchor positioning, so it opens in
 * the same place in every browser. SearchBox loads the index the first time it opens.
 */
export function SearchDialog({ site }: { site: GlobalContent }) {
  const ui = site.ui;
  return (
    <div id="site-search" popover="auto" aria-label={ui.search_label} className="search-sheet motion-sheet">
      <div className="container-site py-4">
        <div className="flex items-start gap-2">
          <SearchBox
            popoverId="site-search"
            labels={{
              label: ui.search_label,
              placeholder: ui.search_placeholder,
              countOne: ui.search_count_one,
              countOther: ui.search_count_other,
              none: ui.search_none,
              error: ui.search_error,
            }}
          />
          <button
            type="button"
            popoverTarget="site-search"
            popoverTargetAction="hide"
            aria-label={ui.search_close}
            className="icon-button mt-0.5"
          >
            <X aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
