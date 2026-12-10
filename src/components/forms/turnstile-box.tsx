"use client";

import { useEffect, useRef } from "react";

/** Cloudflare's explicit-render script (developers.cloudflare.com/turnstile, client-side rendering). */
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string | undefined;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

/** Adds the script once per page; a failed load can be tried again. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("turnstile"));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * The Turnstile widget in its reserved box (65px tall, docs/00-PERFORMANCE.md §3), so
 * nothing shifts when it appears. Nothing loads until `active` turns true: the form
 * sets it when a visitor focuses or touches it, or scrolls it into view. Never on page
 * load. A new `resetKey` renders a fresh widget: a new token (tokens are single-use),
 * and a new try at loading the script if it failed.
 */
export function TurnstileBox({
  siteKey,
  action,
  active,
  resetKey,
  onToken,
  onLost,
}: {
  siteKey: string;
  /**
   * Sent with the token; the lead forms' server accepts the token only for this form
   * (turnstileAction). The admin's widget has none: Supabase checks its token.
   */
  action?: string;
  active: boolean;
  resetKey: number;
  onToken: (token: string) => void;
  /** The token expired, the widget failed, or the script did not load. */
  onLost: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  const callbacks = useRef({ onToken, onLost });
  useEffect(() => {
    callbacks.current = { onToken, onLost };
  });

  useEffect(() => {
    if (!active || !siteKey || !box.current) return;
    let cancelled = false;
    loadTurnstile().then(
      (api) => {
        if (cancelled || !box.current || widget.current) return;
        widget.current = api.render(box.current, {
          sitekey: siteKey,
          ...(action ? { action } : {}),
          theme: "light",
          size: "flexible",
          callback: (token: string) => callbacks.current.onToken(token),
          "expired-callback": () => callbacks.current.onLost(),
          "error-callback": () => callbacks.current.onLost(),
        });
      },
      () => {
        if (!cancelled) callbacks.current.onLost();
      },
    );
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = undefined;
    };
    // A new resetKey removes the widget and renders a fresh one: a new token, and a
    // new try at loading the script if it failed before (no page reload needed).
  }, [active, siteKey, action, resetKey]);

  return <div ref={box} className="turnstile-box" />;
}
