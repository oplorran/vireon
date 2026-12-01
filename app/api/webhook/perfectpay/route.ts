import { NextRequest, NextResponse } from "next/server";
import { pool, ensureSchema } from "@/lib/db";
import { normalizeEmail } from "@/lib/email";
import { cancelRecovery, enqueueAccess, enqueueRecovery, processDueEmails } from "@/lib/emailJobs";
import { capiConfigured, eventId, sendPurchase, userDataFromLead, type UserData } from "@/lib/capi";

export const dynamic = "force-dynamic";

/**
 * PerfectPay sale_status_enum:
 * 1 pending · 2 approved · 3 in_process · 4 in_mediation · 5 rejected ·
 * 6 cancelled · 7 refunded · 8 authorized · 9 charged_back · 10 completed ·
 * 11 checkout_error · 12 precheckout (abandon) · 13 expired · 16 in_review
 */
const STATUS: Record<string, string> = {
  "1": "pending",
  "2": "approved",
  "3": "pending",
  "4": "pending",
  "5": "declined",
  "6": "cancelled",
  "7": "refunded",
  "8": "approved",
  "9": "chargeback",
  "10": "approved",
  "11": "declined",
  "12": "abandoned",
  "13": "expired",
  "16": "pending",
};

type Obj = Record<string, unknown>;

/** Form posts arrive flattened (`customer[email]`); rebuild the JSON shape. */
function unflatten(form: URLSearchParams): Obj {
  const out: Obj = {};
  form.forEach((value, key) => {
    const parts = key.replace(/\]/g, "").split("[");
    let cur = out;
    parts.forEach((part, i) => {
      if (i === parts.length - 1) cur[part] = value;
      else cur = (cur[part] = (cur[part] as Obj) || {}) as Obj;
    });
  });
  return out;
}

async function readBody(req: NextRequest): Promise<Obj> {
  const raw = await req.text();
  try {
    return JSON.parse(raw) as Obj;
  } catch {
    return unflatten(new URLSearchParams(raw));
  }
}

const s = (v: unknown, max = 255) => (v == null || v === "" ? null : String(v).slice(0, max));

/** Email the visitor typed in the quiz; buyers often use another one at checkout. */
async function funnelEmailFor(visitorId: string | null): Promise<string | null> {
  if (!visitorId) return null;
  const r = await pool.query(`SELECT LOWER(email) AS email FROM leads WHERE visitor_id = $1 AND email IS NOT NULL`, [visitorId]);
  return r.rows[0]?.email || null;
}

export async function POST(req: NextRequest) {
  const body = await readBody(req);
  try {
    await ensureSchema();
    await pool.query(`INSERT INTO webhook_logs (source, body) VALUES ('perfectpay', $1)`, [JSON.stringify(body)]);
  } catch (e) {
    console.error("[pp-webhook] log", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "db unavailable" }, { status: 503 });
  }

  // A missing token can't bypass the check: every real postback carries it.
  const expected = process.env.PERFECTPAY_WEBHOOK_TOKEN;
  if (expected && body.token !== expected) {
    console.warn("[pp-webhook] rejected: bad token");
    return NextResponse.json({ error: "invalid token" }, { status: 403 });
  }

  const product = (body.product || {}) as Obj;
  const plan = (body.plan || {}) as Obj;
  const customer = (body.customer || {}) as Obj;
  const metadata = (body.metadata || {}) as Obj;

  const allowed = (process.env.VIREON_PRODUCT_CODES || "")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  if (allowed.length && !allowed.includes(String(product.code || "").toUpperCase())) {
    return NextResponse.json({ ok: true, ignored: "product" });
  }

  const code = s(body.code, 120);
  if (!code) return NextResponse.json({ error: "missing code" }, { status: 400 });

  const statusEnum = String(body.sale_status_enum ?? "0");
  let status = STATUS[statusEnum] || "unknown";
  const detail = String(body.sale_status_detail || "").toLowerCase();
  if (detail.includes("chargeback") || detail.includes("charged_back")) status = "chargeback";
  else if (detail.includes("refund")) status = "refunded";

  const buyerEmail = normalizeEmail(customer.email);
  const name = s(customer.full_name, 255);
  const phone = customer.phone_number ? `+${customer.phone_area_code || ""}${customer.phone_number}`.slice(0, 50) : null;

  // `sck` carries the funnel visitor_id; `src` may be overwritten by an affiliate code (PPA…).
  const sck = s(metadata.sck || body.sck, 120);
  const visitorId = sck && !/^PPA/i.test(sck) ? sck : null;

  try {
    await pool.query(
      `INSERT INTO transactions (code, status, status_enum, email, name, phone, product_code, product_name,
         plan_code, plan_name, amount, payment_type, visitor_id, utm_source, utm_campaign, raw_data, approved_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, CASE WHEN $2::varchar = 'approved' THEN NOW() END)
       ON CONFLICT (code) DO UPDATE SET
         status = EXCLUDED.status, status_enum = EXCLUDED.status_enum,
         email = COALESCE(EXCLUDED.email, transactions.email),
         name = COALESCE(EXCLUDED.name, transactions.name),
         visitor_id = COALESCE(transactions.visitor_id, EXCLUDED.visitor_id),
         raw_data = EXCLUDED.raw_data,
         approved_at = COALESCE(transactions.approved_at, EXCLUDED.approved_at),
         updated_at = NOW()`,
      [
        code,
        status,
        statusEnum,
        buyerEmail,
        name,
        phone,
        s(product.code, 60),
        s(product.name),
        s(plan.code, 60),
        s(plan.name),
        Number(body.sale_amount) || 0,
        s(body.payment_type_enum_key || body.payment_type_enum, 40),
        visitorId,
        s(metadata.utm_source),
        s(metadata.utm_campaign, 500),
        JSON.stringify(body),
      ],
    );

    if (status === "approved") {
      const funnelEmail = await funnelEmailFor(visitorId);
      const recipients = Array.from(new Set([buyerEmail, funnelEmail].filter(Boolean) as string[]));

      await pool.query(
        `UPDATE leads SET purchased_at = COALESCE(purchased_at, NOW()), funnel_step = 'purchased', updated_at = NOW()
          WHERE ($1::varchar IS NOT NULL AND visitor_id = $1) OR LOWER(email) = ANY($2::text[])`,
        [visitorId, recipients],
      );
      await cancelRecovery(recipients, "purchased");
      let queued = 0;
      for (const to of recipients) queued += await enqueueAccess({ email: to, name, visitorId });
      if (queued) void processDueEmails();

      // ── CAPI: Purchase (non-blocking, deduped by event_id) ──
      if (capiConfigured() && buyerEmail) {
        const leadRow = visitorId
          ? await pool.query(`SELECT fbc, fbp, ip_address, user_agent FROM leads WHERE visitor_id = $1`, [visitorId]).catch(() => ({ rows: [] }))
          : { rows: [] };
        const lr = leadRow.rows[0] || {};
        const userData: UserData = userDataFromLead({
          email: buyerEmail, name, phone, visitor_id: visitorId,
          fbc: lr.fbc, fbp: lr.fbp, ip_address: lr.ip_address || (customer.ip as string) || null,
          user_agent: lr.user_agent || (customer.user_agent as string) || null,
        }, {
          city: s(customer.city as string, 60),
          state: s(customer.state as string, 30),
          country: s(customer.country as string, 30),
        });
        const eid = eventId();
        const amount = Number(body.sale_amount) || 0;
        const productLabel = s(product.name) || "Vireon Protocol";
        void sendPurchase(userData, eid, amount, productLabel, code!);
      }
    } else if (buyerEmail && (status === "declined" || status === "abandoned")) {
      const lead = visitorId
        ? await pool.query(`SELECT name FROM leads WHERE visitor_id = $1`, [visitorId]).catch(() => ({ rows: [] }))
        : { rows: [] };
      const who = { email: buyerEmail, name: name || lead.rows[0]?.name || null, visitorId };
      await enqueueRecovery(status === "declined" ? "card_declined" : "checkout_abandon", who);
    }

    console.log(`[pp-webhook] ${code} ${status}`);
    return NextResponse.json({ ok: true, status });
  } catch (e) {
    console.error("[pp-webhook]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ status: "ok", service: "vireon-perfectpay-webhook" });
}
