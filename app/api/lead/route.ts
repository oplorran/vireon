import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

let tableReady = false;
async function ensureTable() {
  if (tableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS leads (
      id SERIAL PRIMARY KEY,
      visitor_id VARCHAR(120),
      email VARCHAR(255),
      name VARCHAR(255),
      phone VARCHAR(50),
      age_band VARCHAR(20),
      weight VARCHAR(20),
      quiz_answers JSONB,
      utm_source VARCHAR(255),
      utm_medium VARCHAR(255),
      utm_campaign VARCHAR(500),
      utm_content VARCHAR(500),
      utm_term VARCHAR(255),
      fbclid VARCHAR(400),
      fbc VARCHAR(400),
      fbp VARCHAR(255),
      src VARCHAR(255),
      ref VARCHAR(255),
      ip_address VARCHAR(45),
      user_agent TEXT,
      funnel_step VARCHAR(30) DEFAULT 'lead_capture',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(LOWER(email)) WHERE email IS NOT NULL`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_leads_vid ON leads(visitor_id) WHERE visitor_id IS NOT NULL`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at DESC)`);
  tableReady = true;
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const body = await req.json();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ua = req.headers.get("user-agent") || "";

    const {
      visitor_id, email, name, phone, age_band, weight,
      quiz_answers, utm_source, utm_medium, utm_campaign,
      utm_content, utm_term, fbclid, fbc, fbp, src, ref,
      funnel_step,
    } = body;

    if (!email && !visitor_id) {
      return NextResponse.json({ error: "email or visitor_id required" }, { status: 400 });
    }

    // Upsert by visitor_id (update if exists, insert if not)
    const result = await pool.query(`
      INSERT INTO leads (visitor_id, email, name, phone, age_band, weight, quiz_answers,
        utm_source, utm_medium, utm_campaign, utm_content, utm_term,
        fbclid, fbc, fbp, src, ref, ip_address, user_agent, funnel_step)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
      ON CONFLICT (visitor_id) WHERE visitor_id IS NOT NULL
      DO UPDATE SET
        email = COALESCE(EXCLUDED.email, leads.email),
        name = COALESCE(EXCLUDED.name, leads.name),
        phone = COALESCE(EXCLUDED.phone, leads.phone),
        age_band = COALESCE(EXCLUDED.age_band, leads.age_band),
        weight = COALESCE(EXCLUDED.weight, leads.weight),
        quiz_answers = COALESCE(EXCLUDED.quiz_answers, leads.quiz_answers),
        funnel_step = COALESCE(EXCLUDED.funnel_step, leads.funnel_step),
        updated_at = NOW()
      RETURNING id
    `, [
      visitor_id || null, email || null, name || null, phone || null,
      age_band || null, weight || null, quiz_answers ? JSON.stringify(quiz_answers) : null,
      utm_source || null, utm_medium || null, utm_campaign || null,
      utm_content || null, utm_term || null, fbclid || null, fbc || null,
      fbp || null, src || null, ref || null, ip, ua,
      funnel_step || 'lead_capture',
    ]);

    return NextResponse.json({ success: true, id: result.rows[0]?.id });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[lead]", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ status: "ok", service: "vireon-lead-api" });
}
