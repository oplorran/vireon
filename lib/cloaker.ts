"use client";

/**
 * Cloaker compatibility layer.
 *
 * TWR Mirror (and similar reverse-proxy cloakers) serve the site from a
 * different domain. Next.js client-side navigation changes `location.pathname`
 * to `/quiz`, `/offer`, etc., but those paths don't exist on the proxy domain
 * — the page goes blank.
 *
 * Fix: when running behind a mirror, we freeze the visible URL to whatever
 * the visitor originally landed on. The Next.js router still works internally
 * (components mount and unmount), but `history.pushState` / `replaceState`
 * are intercepted so the address bar never shows a path the proxy can't serve.
 *
 * Detection: the proxy adds `twrclid` to the query, or the hostname doesn't
 * match the canonical site.
 */

const CANONICAL_HOSTS = ["vireonmax.com", "www.vireonmax.com", "localhost"];

let frozen: string | null = null;

/** Call once from the root layout or a top-level effect. */
export function initCloakerCompat() {
  if (typeof window === "undefined") return;

  const host = window.location.hostname;
  const params = new URLSearchParams(window.location.search);
  const isMirrored = params.has("twrclid") || !CANONICAL_HOSTS.includes(host);

  if (!isMirrored) return;

  // Save the landing URL — this is what stays in the address bar.
  frozen = window.location.href;

  // Intercept pushState/replaceState so Next.js can't change the URL.
  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);

  history.pushState = function (state: unknown, title: string, url?: string | URL | null) {
    // Let the state change happen (React needs it) but keep the visible URL.
    origReplace(state, title, frozen);
  };

  history.replaceState = function (state: unknown, title: string, url?: string | URL | null) {
    origReplace(state, title, frozen);
  };

  // Prevent popstate from breaking things.
  window.addEventListener("popstate", (e) => {
    e.stopImmediatePropagation();
    origReplace(history.state, "", frozen);
  }, true);

  // Intercept link clicks that would do a full navigation to a relative path.
  document.addEventListener("click", (e) => {
    const anchor = (e.target as Element)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute("href") || "";
    // Only intercept internal navigation — external links (checkout etc.) pass through.
    if (href.startsWith("/") && !href.startsWith("//")) {
      // Let Next.js handle it via the router (which will trigger pushState, which we intercept).
      return;
    }
  }, true);

  console.log("[cloaker] Mirror mode active — URL frozen to landing page");
}

/** True when the page is served through a cloaker mirror. */
export function isMirrored(): boolean {
  return frozen !== null;
}

const REAL_ORIGIN = "https://vireonmax.com";

/** Returns the base URL for API calls — the real server when mirrored, relative otherwise. */
export function apiBase(): string {
  return frozen ? REAL_ORIGIN : "";
}

/**
 * Rewrites internal hrefs to the real domain when behind a mirror.
 * Funnel links like `/quiz` become `https://vireonmax.com/quiz?utm_source=...`
 * so the browser does a full navigation to the real site (leaving the proxy).
 * This is the only reliable way — the mirror can't serve Next.js subroutes.
 */
export function realHref(internalPath: string): string {
  if (!frozen || typeof window === "undefined") return internalPath;
  // Preserve the original query params (UTMs, fbclid, etc.)
  const params = new URLSearchParams(window.location.search);
  params.delete("twr_test");
  params.delete("twrclid");
  const qs = params.toString();
  return `${REAL_ORIGIN}${internalPath}${qs ? "?" + qs : ""}`;
}
