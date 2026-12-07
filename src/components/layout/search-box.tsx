"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Spinner } from "@/components/ui/spinner";
import { matchPages, type SearchEntry } from "@/lib/site/search";
import { NavLink } from "./nav-link";

export interface SearchLabels {
  label: string;
  placeholder: string;
  countOne: string;
  /** Holds `{n}` for the number of pages. */
  countOther: string;
  none: string;
  error: string;
}

type Status = "idle" | "loading" | "ready" | "error";

/**
 * Search box inside the search popover. Client component: it filters as the visitor
 * types. The index (/search-index.json, built at build time) is fetched the first
 * time the popover opens, never on page load (docs/00-PERFORMANCE.md §3).
 */
export function SearchBox({ popoverId, labels }: { popoverId: string; labels: SearchLabels }) {
  const id = useId();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<SearchEntry[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const statusRef = useRef<Status>("idle");

  useEffect(() => {
    const popover = document.getElementById(popoverId);
    if (!popover) return;

    async function load() {
      if (statusRef.current === "loading" || statusRef.current === "ready") return;
      statusRef.current = "loading";
      setStatus("loading");
      try {
        const res = await fetch("/search-index.json");
        if (!res.ok) throw new Error(String(res.status));
        setIndex((await res.json()) as SearchEntry[]);
        statusRef.current = "ready";
        setStatus("ready");
      } catch {
        statusRef.current = "error";
        setStatus("error");
      }
    }

    function onToggle(event: Event) {
      if ((event as ToggleEvent).newState !== "open") return;
      input.current?.focus();
      void load();
    }
    popover.addEventListener("toggle", onToggle);
    return () => popover.removeEventListener("toggle", onToggle);
  }, [popoverId]);

  const results = status === "ready" ? matchPages(query, index) : [];
  const hasQuery = query.trim().length > 0;

  let message = "";
  if (status === "error") message = labels.error;
  else if (status === "ready" && hasQuery)
    message =
      results.length === 0
        ? labels.none
        : results.length === 1
          ? labels.countOne
          : labels.countOther.replace("{n}", String(results.length));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const first = results[0];
    if (!first) return;
    document.getElementById(popoverId)?.hidePopover();
    router.push(first.href);
  }

  return (
    <div className="min-w-0 flex-1">
      <form role="search" onSubmit={onSubmit}>
        <label htmlFor={`${id}-q`} className="sr-only">
          {labels.label}
        </label>
        <div className="search-field">
          <Search aria-hidden="true" className="search-field-icon" />
          <input
            ref={input}
            id={`${id}-q`}
            type="search"
            name="q"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Chromium's search field would only clear its text on the first Escape;
              // close the panel at once, the same in every browser.
              if (e.key === "Escape") {
                e.preventDefault();
                document.getElementById(popoverId)?.hidePopover();
              }
            }}
            placeholder={labels.placeholder}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            aria-describedby={`${id}-status`}
            aria-busy={status === "loading" || undefined}
            className="field-control"
          />
          {status === "loading" && <Spinner className="search-field-spinner" />}
        </div>
      </form>
      <p id={`${id}-status`} aria-live="polite" className={message ? "search-status" : "sr-only"}>
        {message}
      </p>
      {results.length > 0 && (
        <ul className="search-results">
          {results.map((r) => (
            <li key={r.href}>
              <NavLink href={r.href} className="search-result">
                <span className="search-result-title">{r.title}</span>
                <span className="search-result-text">{r.description}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
