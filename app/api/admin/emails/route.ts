import { NextRequest, NextResponse } from "next/server";
import { pool, ensureSchema } from "@/lib/db";
import { isAdmin } from "@/lib/adminAuth";
import { emailConfigured } from "@/lib/mailer";

export const dynamic = "force-dynamic";

const TZ = "America/Sao_Paulo";
const range = (col: string) =>
  `${col} >= ($1::date)::timestamp AT TIME ZONE '${TZ}' AND ${col} < (($2::date) + 1)::timestamp AT TIME ZONE '${TZ}'`;

function defaultRange(days: number) {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: TZ }));
  const end = now.toISOString().slice(0, 10);
  now.setDate(now.getDate() - (days - 1));
  return { startDate: now.toISOString().slice(0, 10), endDate: end };
}

const n = (v: unknown) => Number(v) || 0;

/** Lead funnel, sales and the email queue (access + recovery) for a date window. */
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const def = defaultRange(Number(req.nextUrl.searchParams.get("days")) || 7);
  const startDate = (req.nextUrl.searchParams.get("startDate") || def.startDate).slice(0, 10);
  const endDate = (req.nextUrl.searchParams.get("endDate") || def.endDate).slice(0, 10);
  const p = [startDate, endDate];

  await ensureSchema();

  const funnel = await pool.query(
    `SELECT COUNT(*) FILTER (WHERE email IS NOT NULL) AS leads,
            COUNT(quiz_completed_at) AS quiz_completed,
            COUNT(checkout_clicked_at) AS checkout,
            COUNT(purchased_at) AS purchased
       FROM leads WHERE ${range("created_at")}`,
    p,
  );

  const sales = await pool.query(
    `SELECT status, COUNT(*) AS c, COALESCE(SUM(amount), 0) AS revenue
       FROM transactions WHERE ${range("created_at")} GROUP BY status`,
    p,
  );

  const queue = await pool.query(
    `SELECT kind, status, COUNT(*) AS c, COUNT(clicked_at) AS clicks
       FROM email_jobs WHERE ${range("created_at")} GROUP BY kind, status`,
    p,
  );
  const emails: Record<string, Record<string, number>> = {};
  for (const r of queue.rows) {
    const k = (emails[r.kind] ||= { pending: 0, sending: 0, sent: 0, cancelled: 0, failed: 0, clicks: 0 });
    k[r.status] = n(r.c);
    k.clicks += n(r.clicks);
  }

  // Recovered sale: approved after the buyer clicked a recovery email.
  const recovered = await pool.query(
    `SELECT j.kind, COUNT(DISTINCT t.code) AS sales, COALESCE(SUM(t.amount), 0) AS revenue
       FROM transactions t
       JOIN LATERAL (
         SELECT kind FROM email_jobs j
          WHERE j.email = LOWER(t.email) AND j.kind <> 'access' AND j.clicked_at IS NOT NULL AND j.clicked_at <= t.approved_at
          ORDER BY j.clicked_at DESC LIMIT 1
       ) j ON TRUE
      WHERE t.status = 'approved' AND ${range("t.approved_at")}
      GROUP BY j.kind`,
    p,
  );

  const errors = await pool.query(
    `SELECT kind, step, error, created_at FROM email_jobs
      WHERE status = 'failed' OR (status = 'pending' AND error IS NOT NULL)
      ORDER BY created_at DESC LIMIT 10`,
  );
  const suppressed = await pool.query(`SELECT reason, COUNT(*) AS c FROM email_suppressions GROUP BY reason`);

  const f = funnel.rows[0] || {};
  return NextResponse.json({
    period: { startDate, endDate },
    funnel: { leads: n(f.leads), quizCompleted: n(f.quiz_completed), checkout: n(f.checkout), purchased: n(f.purchased) },
    sales: Object.fromEntries(sales.rows.map((r) => [r.status, { count: n(r.c), revenue: Number(r.revenue) }])),
    emails,
    recovered: recovered.rows.map((r) => ({ kind: r.kind, sales: n(r.sales), revenue: Number(r.revenue) })),
    suppressed: Object.fromEntries(suppressed.rows.map((r) => [r.reason, n(r.c)])),
    errors: errors.rows,
    resendConfigured: emailConfigured(),
    generatedAt: new Date().toISOString(),
  });
}
