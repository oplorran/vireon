import { NextRequest, NextResponse } from "next/server";
import { pool, ensureSchema, clientIp } from "@/lib/db";
import { normalizeEmail } from "@/lib/email";
import { enqueueRecovery } from "@/lib/emailJobs";
import { capiConfigured, sendLead as capiLead, sendInitiateCheckout, userDataFromLead } from "@/lib/capi";

export const dynamic = "force-dynamic";

/** CORS for mirror/cloaker domains. */
function corsResponse(body: unknown, status = 200, req?: NextRequest) {
  const origin = req?.headers.get("origin") || "*";
  return NextResponse.json(body, {
    status,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      Vary: "Origin",
    },
  });
}

export async function OPTIONS(req: NextRequest) {
  return corsResponse(null, 204, req);
}

/** Funnel milestones, in order. A lead never moves backwards. */
const STEPS = ["lead_capture", "lead", "quiz_completed", "checkout", "purchased"] as const;
type Step = (typeof STEPS)[number];

const PLANS = ["complete", "essential", "discount"];

const str = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const visitorId = str(body.visitor_id, 120);
  if (!visitorId || !/^[\w.-]+$/.test(visitorId)) {
    return NextResponse.json({ error: "visitor_id required" }, { status: 400 });
  }
  const email = normalizeEmail(body.email);
  if (body.email && !email) return NextResponse.json({ error: "invalid email" }, { status: 400 });

  const step: Step = STEPS.includes(body.step as Step) ? (body.step as Step) : "lead_capture";
  const utms = (body.utms && typeof body.utms === "object" ? body.utms : body) as Record<string, unknown>;
  const answers = body.quiz_answers && typeof body.quiz_answers === "object" ? JSON.stringify(body.quiz_answers) : null;
  const name = str(body.name, 120);
  const plan = PLANS.includes(String(body.plan)) ? String(body.plan) : null;

  try {
    await ensureSchema();
    const result = await pool.query(
      `INSERT INTO leads (visitor_id, email, name, phone, age_band, weight, quiz_answers,
         utm_source, utm_medium, utm_campaign, utm_content, utm_term,
         fbclid, fbc, fbp, src, ref, ip_address, user_agent, funnel_step,
         contact_captured_at, quiz_completed_at, checkout_clicked_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
         CASE WHEN $2::varchar IS NOT NULL THEN NOW() END,
         CASE WHEN $20::varchar = 'quiz_completed' THEN NOW() END,
         CASE WHEN $20::varchar = 'checkout' THEN NOW() END)
       ON CONFLICT (visitor_id) WHERE visitor_id IS NOT NULL
       DO UPDATE SET
         email = COALESCE(EXCLUDED.email, leads.email),
         name = COALESCE(EXCLUDED.name, leads.name),
         phone = COALESCE(EXCLUDED.phone, leads.phone),
         age_band = COALESCE(EXCLUDED.age_band, leads.age_band),
         weight = COALESCE(EXCLUDED.weight, leads.weight),
         quiz_answers = COALESCE(EXCLUDED.quiz_answers, leads.quiz_answers),
         utm_source = COALESCE(leads.utm_source, EXCLUDED.utm_source),
         utm_medium = COALESCE(leads.utm_medium, EXCLUDED.utm_medium),
         utm_campaign = COALESCE(leads.utm_campaign, EXCLUDED.utm_campaign),
         utm_content = COALESCE(leads.utm_content, EXCLUDED.utm_content),
         utm_term = COALESCE(leads.utm_term, EXCLUDED.utm_term),
         fbclid = COALESCE(leads.fbclid, EXCLUDED.fbclid),
         fbc = COALESCE(EXCLUDED.fbc, leads.fbc),
         fbp = COALESCE(EXCLUDED.fbp, leads.fbp),
         src = COALESCE(leads.src, EXCLUDED.src),
         ref = COALESCE(leads.ref, EXCLUDED.ref),
         funnel_step = CASE
           WHEN array_position($21::text[], EXCLUDED.funnel_step) > COALESCE(array_position($21::text[], leads.funnel_step), 0)
           THEN EXCLUDED.funnel_step ELSE leads.funnel_step END,
         contact_captured_at = COALESCE(leads.contact_captured_at, EXCLUDED.contact_captured_at),
         quiz_completed_at = COALESCE(leads.quiz_completed_at, EXCLUDED.quiz_completed_at),
         checkout_clicked_at = COALESCE(EXCLUDED.checkout_clicked_at, leads.checkout_clicked_at),
         updated_at = NOW()
       RETURNING id, email, name`,
      [
        visitorId,
        email,
        name,
        str(body.phone, 50),
        str(body.age_band, 20),
        str(body.weight, 20),
        answers,
        str(utms.utm_source, 255),
        str(utms.utm_medium, 255),
        str(utms.utm_campaign, 500),
        str(utms.utm_content, 500),
        str(utms.utm_term, 255),
        str(utms.fbclid, 400),
        str(body.fbc, 400),
        str(body.fbp, 255),
        str(utms.src, 255),
        str(utms.ref, 255),
        clientIp(req.headers),
        str(req.headers.get("user-agent"), 500),
        step,
        STEPS,
      ],
    );

    const lead = result.rows[0] as { id: number; email: string | null; name: string | null };
    if (lead.email) {
      const who = { email: lead.email, name: lead.name, visitorId };
      if (step === "lead") await enqueueRecovery("quiz_abandon", who);
      if (step === "checkout") await enqueueRecovery("checkout_abandon", { ...who, data: plan ? { plan } : undefined });
    }

    // ── CAPI: Lead + InitiateCheckout (non-blocking) ──
    const capiEventId = str(body.capi_event_id, 40);
    if (capiConfigured() && capiEventId && lead.email) {
      const ip = clientIp(req.headers);
      const ua = str(req.headers.get("user-agent"), 500);
      const userData = userDataFromLead({
        email: lead.email, name: lead.name, visitor_id: visitorId,
        fbc: str(body.fbc, 400), fbp: str(body.fbp, 255),
        ip_address: ip, user_agent: ua,
      });
      const capiEvent = str(body.capi_event, 30);
      if (capiEvent === "InitiateCheckout") {
        const val = Number(body.capi_value) || 0;
        const content = str(body.capi_content, 100) || "Vireon Protocol";
        void sendInitiateCheckout(userData, capiEventId, val, content);
      } else {
        void capiLead(userData, capiEventId);
      }
    }

    return corsResponse({ success: true, id: lead.id }, 200, req);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[lead]", msg);
    return corsResponse({ error: "internal" }, 500, req);
  }
}

export async function GET() {
  return NextResponse.json({ status: "ok", service: "vireon-lead-api" });
}
