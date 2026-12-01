import { Pool } from "pg";

/**
 * Render's internal hostnames (dpg-xxx-a) talk plain TCP; the external ones
 * (*.render.com) require TLS. DATABASE_SSL=1/0 overrides the guess.
 */
function sslFor(url: string | undefined) {
  const forced = process.env.DATABASE_SSL;
  if (forced === "1") return { rejectUnauthorized: false };
  if (forced === "0") return false;
  return url && /\.render\.com/.test(url) ? { rejectUnauthorized: false } : false;
}

const globalForPg = globalThis as unknown as { vireonPool?: Pool; vireonSchema?: Promise<void> };

export const pool =
  globalForPg.vireonPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: sslFor(process.env.DATABASE_URL),
    max: 8,
  });
globalForPg.vireonPool = pool;

async function migrate() {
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
  await pool.query(`
    ALTER TABLE leads
      ADD COLUMN IF NOT EXISTS contact_captured_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS quiz_completed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS checkout_clicked_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS purchased_at TIMESTAMPTZ
  `);
  // The first /api/lead used ON CONFLICT (visitor_id) without a unique index,
  // so no row could have been written twice; the dedupe is just a guard.
  await pool.query(`
    DELETE FROM leads a USING leads b
     WHERE a.visitor_id IS NOT NULL AND a.visitor_id = b.visitor_id AND a.id < b.id
  `);
  await pool.query(`DROP INDEX IF EXISTS idx_leads_vid`);
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_leads_vid ON leads(visitor_id) WHERE visitor_id IS NOT NULL`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(LOWER(email)) WHERE email IS NOT NULL`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at DESC)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      code VARCHAR(120) PRIMARY KEY,
      status VARCHAR(30) NOT NULL,
      status_enum VARCHAR(10),
      email VARCHAR(255),
      name VARCHAR(255),
      phone VARCHAR(50),
      product_code VARCHAR(60),
      product_name VARCHAR(255),
      plan_code VARCHAR(60),
      plan_name VARCHAR(255),
      amount NUMERIC(12,2),
      payment_type VARCHAR(40),
      visitor_id VARCHAR(120),
      utm_source VARCHAR(255),
      utm_campaign VARCHAR(500),
      raw_data JSONB,
      approved_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_tx_email ON transactions(LOWER(email))`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_tx_created ON transactions(created_at DESC)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS webhook_logs (
      id SERIAL PRIMARY KEY,
      source VARCHAR(40) NOT NULL,
      body JSONB,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // One row per (email, sequence, step). The unique key makes every enqueue
  // idempotent: webhooks retry and the same visitor clicks checkout twice.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_jobs (
      id SERIAL PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      name VARCHAR(255),
      kind VARCHAR(30) NOT NULL,
      step SMALLINT NOT NULL DEFAULT 0,
      send_at TIMESTAMPTZ NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'pending',
      visitor_id VARCHAR(120),
      data JSONB,
      attempts SMALLINT NOT NULL DEFAULT 0,
      resend_id VARCHAR(80),
      error TEXT,
      sent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (email, kind, step)
    )
  `);
  await pool.query(`ALTER TABLE email_jobs ADD COLUMN IF NOT EXISTS clicked_at TIMESTAMPTZ`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS capi_log (
      event_id VARCHAR(40) NOT NULL,
      event_name VARCHAR(30) NOT NULL,
      email VARCHAR(255),
      ok BOOLEAN NOT NULL DEFAULT true,
      error TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (event_id, event_name)
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_jobs_due ON email_jobs(send_at) WHERE status = 'pending'`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_suppressions (
      email VARCHAR(255) PRIMARY KEY,
      reason VARCHAR(40),
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

/** Runs the idempotent migration once per process. */
export function ensureSchema(): Promise<void> {
  if (!globalForPg.vireonSchema) {
    globalForPg.vireonSchema = migrate().catch((e) => {
      globalForPg.vireonSchema = undefined;
      throw e;
    });
  }
  return globalForPg.vireonSchema;
}

export function clientIp(headers: Headers): string | null {
  const raw =
    headers.get("cf-connecting-ip") ||
    headers.get("true-client-ip") ||
    headers.get("x-forwarded-for")?.split(",")[0] ||
    "";
  const ip = raw.trim().slice(0, 45);
  return ip || null;
}
