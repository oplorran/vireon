import { normalizeEmail } from "@/lib/email";

/**
 * Browser-side identity of the funnel visitor.
 *
 * `visitor_id` is created on the first visit and travels to the checkout in
 * `sck`, which the processor echoes back in the webhook metadata — that's how
 * a sale is tied to its lead. Recovery links carry `vid`/`email`/`name` so a
 * visitor coming back on another device keeps the same identity.
 */
const VID_KEY = "vireon_vid";
const EMAIL_KEY = "vireon_lead_email";
const NAME_KEY = "vireon_lead_name";
const UTM_KEY = "app_utms";

function store(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function newId(): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : Math.random().toString(36).slice(2, 18);
  return `v_${Date.now().toString(36)}_${rand}`;
}

/** Picks up identity sent in a recovery link before anything reads it. */
export function adoptFromUrl() {
  const ls = store();
  if (!ls) return;
  const q = new URLSearchParams(window.location.search);
  const vid = q.get("vid");
  if (vid && /^[\w.-]{6,120}$/.test(vid)) ls.setItem(VID_KEY, vid);
  const email = normalizeEmail(q.get("email"));
  if (email && window.location.pathname !== "/start") ls.setItem(EMAIL_KEY, email);
  const name = q.get("name");
  if (name && email) ls.setItem(NAME_KEY, name.slice(0, 120));
}

export function visitorId(): string {
  const ls = store();
  let id = ls?.getItem(VID_KEY) || null;
  if (!id) {
    id = newId();
    ls?.setItem(VID_KEY, id);
  }
  return id;
}

export function getLead(): { email: string | null; name: string | null } {
  const ls = store();
  return { email: ls?.getItem(EMAIL_KEY) || null, name: ls?.getItem(NAME_KEY) || null };
}

export function saveLead(email: string, name: string) {
  const ls = store();
  ls?.setItem(EMAIL_KEY, email);
  ls?.setItem(NAME_KEY, name);
}

/** Checkout URL with the buyer pre-filled (name, email) and the visitor id in `sck`. */
export function withLead(url: string): string {
  if (typeof window === "undefined") return url;
  try {
    const target = new URL(url);
    const { email, name } = getLead();
    if (email) target.searchParams.set("email", email);
    if (name && !target.searchParams.has("name")) target.searchParams.set("name", name);
    target.searchParams.set("sck", visitorId());
    return target.toString();
  } catch {
    return url;
  }
}

function cookie(name: string): string | null {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

type LeadStep = "lead" | "quiz_completed" | "checkout";

/** Fire-and-forget: the funnel must never wait on (or break because of) the API. */
export function sendLead(step: LeadStep, extra: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  try {
    const { email, name } = getLead();
    let utms: Record<string, string> = {};
    try {
      utms = JSON.parse(store()?.getItem(UTM_KEY) || "{}");
    } catch {
      /* corrupted */
    }
    const body = JSON.stringify({
      visitor_id: visitorId(),
      email,
      name,
      step,
      utms,
      fbc: cookie("_fbc"),
      fbp: cookie("_fbp"),
      ...extra,
    });
    const base = typeof window !== "undefined" && !["vireonmax.com", "www.vireonmax.com", "localhost"].includes(window.location.hostname) ? "https://vireonmax.com" : "";
    void fetch(`${base}/api/lead`, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(
      () => {},
    );
  } catch {
    /* never break the funnel */
  }
}
