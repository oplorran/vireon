import { createHash, randomUUID } from "crypto";
import { pool, ensureSchema } from "@/lib/db";

/**
 * Facebook Conversions API (CAPI) — server-side event tracking.
 *
 * Every event sent here is deduped with the browser pixel via `event_id`:
 * the front generates a UUID, fires `fbq('track', event, params, {eventID})`
 * and passes the same ID to the server. Meta keeps whichever arrives first.
 *
 * User data is hashed with SHA-256 before sending (Meta requirement).
 * The access token and pixel ID come from env vars so they never touch git.
 */

const FB_API = "https://graph.facebook.com/v21.0";
const PIXEL_ID = process.env.FB_PIXEL_ID || process.env.NEXT_PUBLIC_FB_PIXEL_ID || "";
const ACCESS_TOKEN = process.env.FB_ACCESS_TOKEN || "";
const TEST_CODE = process.env.FB_TEST_EVENT_CODE || "";
const SITE = process.env.SITE_URL || "https://vireonmax.com";

export function capiConfigured(): boolean {
  return !!(PIXEL_ID && ACCESS_TOKEN);
}

// ═══════════════════════════════════════════════════════════════════
// Hashing helpers (Meta requires lowercase + trim + SHA-256)
// ═══════════════════════════════════════════════════════════════════

function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function hash(value: string | null | undefined): string | null {
  if (!value) return null;
  const clean = stripDiacritics(String(value)).toLowerCase().trim();
  if (!clean) return null;
  return createHash("sha256").update(clean).digest("hex");
}

function hashPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, "");
  if (digits.length < 7) return null;
  const withPlus = digits.startsWith("0") ? digits.slice(1) : digits;
  return hash(withPlus);
}

function hashEmail(email: string | null | undefined): string | null {
  return hash(email?.toLowerCase().trim());
}

function countryIso2(country: string | null | undefined): string | null {
  if (!country) return null;
  const c = stripDiacritics(String(country)).toLowerCase().trim();
  if (/^[a-z]{2}$/.test(c)) return c;
  const MAP: Record<string, string> = {
    "united states": "us", usa: "us", brasil: "br", brazil: "br",
    canada: "ca", "united kingdom": "gb", germany: "de", france: "fr",
    italy: "it", spain: "es", portugal: "pt", mexico: "mx", argentina: "ar",
    colombia: "co", chile: "cl", peru: "pe", australia: "au",
  };
  return MAP[c] || null;
}

// ═══════════════════════════════════════════════════════════════════
// Event ID generation (shared between browser pixel and server)
// ═══════════════════════════════════════════════════════════════════

/** Generates a unique event ID. The same ID must be used in both fbq() and CAPI. */
export function eventId(): string {
  return randomUUID().replace(/-/g, "").slice(0, 24);
}

// ═══════════════════════════════════════════════════════════════════
// User data builder
// ═══════════════════════════════════════════════════════════════════

export type UserData = {
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  country?: string | null;
  externalId?: string | null;
  fbc?: string | null;
  fbp?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
};

function buildUserData(u: UserData) {
  const data: Record<string, unknown> = {};
  if (u.email) data.em = [hashEmail(u.email)];
  if (u.phone) data.ph = [hashPhone(u.phone)];
  if (u.firstName) data.fn = [hash(u.firstName.split(/\s+/)[0])];
  if (u.lastName) data.ln = [hash(u.lastName.split(/\s+/).pop())];
  if (u.city) data.ct = [hash(u.city)];
  if (u.state) data.st = [hash(u.state)];
  if (u.zip) data.zp = [hash(u.zip)];
  const co = countryIso2(u.country);
  if (co) data.country = [hash(co)];
  if (u.externalId) data.external_id = [hash(u.externalId)];
  if (u.fbc) data.fbc = u.fbc;
  if (u.fbp) data.fbp = u.fbp;
  if (u.clientIp) data.client_ip_address = u.clientIp;
  if (u.userAgent) data.client_user_agent = u.userAgent;
  return data;
}

// ═══════════════════════════════════════════════════════════════════
// Core send function
// ═══════════════════════════════════════════════════════════════════

type EventPayload = {
  eventName: string;
  eventId: string;
  eventTime?: number;
  sourceUrl?: string;
  userData: UserData;
  customData?: Record<string, unknown>;
};

type SendResult = { ok: boolean; eventsReceived?: number; error?: string };

async function sendEvent(payload: EventPayload): Promise<SendResult> {
  if (!capiConfigured()) return { ok: false, error: "CAPI not configured" };

  const event: Record<string, unknown> = {
    event_name: payload.eventName,
    event_time: payload.eventTime || Math.floor(Date.now() / 1000),
    event_id: payload.eventId,
    action_source: "website",
    event_source_url: payload.sourceUrl || SITE,
    user_data: buildUserData(payload.userData),
  };
  if (payload.customData && Object.keys(payload.customData).length) {
    event.custom_data = payload.customData;
  }

  const body: Record<string, unknown> = {
    data: [event],
    access_token: ACCESS_TOKEN,
  };
  if (TEST_CODE) body.test_event_code = TEST_CODE;

  try {
    const res = await fetch(`${FB_API}/${PIXEL_ID}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const err = (json.error as Record<string, unknown>)?.message || `HTTP ${res.status}`;
      console.error(`[capi] ${payload.eventName} FAILED:`, err);
      return { ok: false, error: String(err) };
    }
    console.log(`[capi] ${payload.eventName} sent (event_id=${payload.eventId}, received=${json.events_received})`);
    return { ok: true, eventsReceived: Number(json.events_received) || 0 };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[capi] ${payload.eventName} error:`, msg);
    return { ok: false, error: msg };
  }
}

// ═══════════════════════════════════════════════════════════════════
// Deduplication log (prevents double Purchase on webhook retry)
// ═══════════════════════════════════════════════════════════════════

async function alreadySent(eid: string, eventName: string): Promise<boolean> {
  try {
    await ensureSchema();
    const r = await pool.query(
      `SELECT 1 FROM capi_log WHERE event_id = $1 AND event_name = $2`,
      [eid, eventName],
    );
    return (r.rowCount ?? 0) > 0;
  } catch {
    return false;
  }
}

async function logSent(eid: string, eventName: string, email: string | null, result: SendResult) {
  try {
    await pool.query(
      `INSERT INTO capi_log (event_id, event_name, email, ok, error)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (event_id, event_name) DO NOTHING`,
      [eid, eventName, email, result.ok, result.error || null],
    );
  } catch {
    /* non-blocking */
  }
}

// ═══════════════════════════════════════════════════════════════════
// High-level event senders
// ═══════════════════════════════════════════════════════════════════

/** Lead event — fired when the user gives their email in the quiz. */
export async function sendLead(user: UserData, eid: string, sourceUrl?: string): Promise<SendResult> {
  if (await alreadySent(eid, "Lead")) return { ok: true, eventsReceived: 0 };
  const result = await sendEvent({
    eventName: "Lead",
    eventId: eid,
    sourceUrl: sourceUrl || `${SITE}/quiz`,
    userData: user,
  });
  await logSent(eid, "Lead", user.email || null, result);
  return result;
}

/** InitiateCheckout — fired when the user clicks a buy button. */
export async function sendInitiateCheckout(
  user: UserData,
  eid: string,
  value: number,
  contentName: string,
  sourceUrl?: string,
): Promise<SendResult> {
  if (await alreadySent(eid, "InitiateCheckout")) return { ok: true, eventsReceived: 0 };
  const result = await sendEvent({
    eventName: "InitiateCheckout",
    eventId: eid,
    sourceUrl: sourceUrl || `${SITE}/offer`,
    userData: user,
    customData: { currency: "USD", value, content_name: contentName },
  });
  await logSent(eid, "InitiateCheckout", user.email || null, result);
  return result;
}

/** Purchase — fired from the PerfectPay webhook when a sale is approved. */
export async function sendPurchase(
  user: UserData,
  eid: string,
  value: number,
  contentName: string,
  transactionCode: string,
  sourceUrl?: string,
): Promise<SendResult> {
  if (await alreadySent(eid, "Purchase")) {
    console.log(`[capi] Purchase already sent for ${transactionCode} — skipping`);
    return { ok: true, eventsReceived: 0 };
  }
  const result = await sendEvent({
    eventName: "Purchase",
    eventId: eid,
    sourceUrl: sourceUrl || `${SITE}/thanks`,
    userData: user,
    customData: {
      currency: "USD",
      value,
      content_name: contentName,
      order_id: transactionCode,
    },
  });
  await logSent(eid, "Purchase", user.email || null, result);
  return result;
}

/** ViewContent — optional, can be used for key pages. */
export async function sendViewContent(
  user: UserData,
  eid: string,
  contentName: string,
  sourceUrl?: string,
): Promise<SendResult> {
  return sendEvent({
    eventName: "ViewContent",
    eventId: eid,
    sourceUrl,
    userData: user,
    customData: { content_name: contentName },
  });
}

// ═══════════════════════════════════════════════════════════════════
// User data from a lead row (reusable in lead API + webhook)
// ═══════════════════════════════════════════════════════════════════

type LeadRow = {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  visitor_id?: string | null;
  fbc?: string | null;
  fbp?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
};

export function userDataFromLead(lead: LeadRow, overrides?: Partial<UserData>): UserData {
  const names = (lead.name || "").trim().split(/\s+/);
  return {
    email: lead.email,
    phone: lead.phone,
    firstName: names[0] || null,
    lastName: names.length > 1 ? names[names.length - 1] : null,
    externalId: lead.visitor_id,
    fbc: lead.fbc,
    fbp: lead.fbp,
    clientIp: lead.ip_address,
    userAgent: lead.user_agent,
    ...overrides,
  };
}
