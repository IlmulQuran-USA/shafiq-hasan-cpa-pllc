"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { isEntry, sourceOf } from "@/lib/visits/source";

/**
 * The visit counter's beacon (docs/admin-v2-plan.md G2). Rendered by <SiteChrome /> only
 * when the firm's setting is "on" (content/site.json analytics.visit_counter); "off"
 * renders nothing, so a page sends nothing.
 *
 * One GET to /v per page view, same origin, no cookie (`credentials: "omit"`), nothing
 * stored in the browser. It waits until the page has loaded, is visible and not being
 * prerendered, and then until the browser is idle (at most 3 seconds), so it never
 * delays the page or an interaction. A visitor who leaves before that is still counted
 * (pagehide). Automated browsers (navigator.webdriver) send nothing. Renders nothing.
 */
export function VisitBeacon() {
  const path = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (navigator.webdriver) return;
    const { referrer } = document;
    const origin = location.origin;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const entry = first.current && isEntry(nav?.type, referrer, origin);
    first.current = false;
    const url = `/v?p=${encodeURIComponent(path)}&r=${sourceOf(referrer, origin)}&e=${entry ? 1 : 0}`;

    let armed = false;
    let done = false;
    let idle = 0;
    const ric = "requestIdleCallback" in window;
    const doc = document as Document & { prerendering?: boolean };
    const send = () => {
      if (done) return;
      done = true;
      stop();
      fetch(url, { keepalive: true, credentials: "omit", headers: { "X-Visit": "1" }, priority: "low" }).catch(
        () => {},
      );
    };
    const arm = () => {
      if (armed || doc.prerendering || doc.visibilityState !== "visible" || doc.readyState !== "complete") return;
      armed = true;
      addEventListener("pagehide", send);
      idle = ric ? requestIdleCallback(send, { timeout: 3000 }) : window.setTimeout(send, 3000);
    };
    const stop = () => {
      removeEventListener("load", arm);
      removeEventListener("pagehide", send);
      doc.removeEventListener("visibilitychange", arm);
      doc.removeEventListener("prerenderingchange", arm);
      if (ric) cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
    addEventListener("load", arm);
    doc.addEventListener("visibilitychange", arm);
    doc.addEventListener("prerenderingchange", arm);
    arm();
    // A new page before the idle moment: this view is sent now; one never armed is dropped.
    return () => (armed ? send() : stop());
  }, [path]);

  return null;
}
