import { createHmac } from "crypto";
import { pool, ensureSchema } from "@/lib/db";
import { CHECKOUT } from "@/lib/config";
import { SITE_URL, accessEmail, emailConfigured, recoveryEmail, sendEmail, RECOVERY_STEPS } from "@/lib/mailer";

export type RecoveryKind = "quiz_abandon" | "checkout_abandon" | "card_declined";

/** Delay of each step, in minutes from the trigger. Length must match the copy. */
const SCHEDULE: Record<RecoveryKind, number[]> = {
  quiz_abandon: [30, 12 * 60, 36 * 60],
  checkout_abandon: [30, 6 * 60, 24 * 60],
  card_declined: [10, 3 * 60, 24 * 60],
};

/** A recovery step that couldn't go out within this window is dropped, not sent late. */
const RECOVERY_MAX_LATE_MS = 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 3;

type Job = {
  id: number;
  email: string;
  name: string | null;
  kind: string;
  step: number;
  send_at: Date;
  visitor_id: string | null;
  data: { plan?: string } | null;
  attempts: number;
};

function secret(): string {
  return process.env.EMAIL_LINK_SECRET || process.env.DATABASE_URL || "vireon";
}

export function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url").slice(0, 22);
}

export function unsubscribeUrl(email: string): string {
  return `${SITE_URL}/api/unsubscribe?e=${encodeURIComponent(email)}&t=${sign(`u:${email}`)}`;
}

function clickUrl(jobId: number): string {
  return `${SITE_URL}/api/r/${jobId}?t=${sign(`r:${jobId}`)}`;
}

type EnqueueArgs = { email: string; name?: string | null; visitorId?: string | null; data?: Record<string, unknown> };

export async function enqueueRecovery(kind: RecoveryKind, args: EnqueueArgs, from: Date = new Date()) {
  const email = args.email.toLowerCase();
  const steps = SCHEDULE[kind].slice(0, RECOVERY_STEPS[kind]);
  for (let step = 0; step < steps.length; step++) {
    const sendAt = new Date(from.getTime() + steps[step] * 60_000);
    await pool.query(
      `INSERT INTO email_jobs (email, name, kind, step, send_at, visitor_id, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (email, kind, step) DO UPDATE
         SET name = COALESCE(email_jobs.name, EXCLUDED.name),
             visitor_id = COALESCE(email_jobs.visitor_id, EXCLUDED.visitor_id),
             data = COALESCE(EXCLUDED.data, email_jobs.data)`,
      [email, args.name || null, kind, step, sendAt, args.visitorId || null, args.data ? JSON.stringify(args.data) : null],
    );
  }
}

/** Access email goes out right away; the unique key means once per buyer. */
export async function enqueueAccess(args: EnqueueArgs) {
  const r = await pool.query(
    `INSERT INTO email_jobs (email, name, kind, step, send_at, visitor_id)
     VALUES ($1, $2, 'access', 0, NOW(), $3)
     ON CONFLICT (email, kind, step) DO NOTHING
     RETURNING id`,
    [args.email.toLowerCase(), args.name || null, args.visitorId || null],
  );
  return r.rowCount ?? 0;
}

/** Stops every pending recovery for a buyer (called on approved sale). */
export async function cancelRecovery(emails: string[], reason: string) {
  const list = emails.filter(Boolean).map((e) => e.toLowerCase());
  if (!list.length) return;
  await pool.query(
    `UPDATE email_jobs SET status = 'cancelled', error = $2
      WHERE status = 'pending' AND kind <> 'access' AND email = ANY($1::text[])`,
    [list, reason],
  );
}

/** Decides at send time, so state that changed after enqueue is respected. */
async function verdict(job: Job): Promise<string | null> {
  const sup = await pool.query(`SELECT 1 FROM email_suppressions WHERE email = $1`, [job.email]);
  if (sup.rowCount) return "suppressed";
  if (job.kind === "access") return null;

  if (Date.now() - new Date(job.send_at).getTime() > RECOVERY_MAX_LATE_MS) return "expired";

  const bought = await pool.query(
    `SELECT 1 FROM transactions WHERE LOWER(email) = $1 AND status = 'approved'
     UNION ALL
     SELECT 1 FROM leads WHERE purchased_at IS NOT NULL AND (LOWER(email) = $1 OR ($2::varchar IS NOT NULL AND visitor_id = $2))
     LIMIT 1`,
    [job.email, job.visitor_id],
  );
  if (bought.rowCount) return "purchased";

  // A later, more specific sequence takes over the earlier one.
  const takeover: Record<string, string[]> = {
    quiz_abandon: ["checkout_abandon", "card_declined"],
    checkout_abandon: ["card_declined"],
  };
  const newer = takeover[job.kind];
  if (newer) {
    const r = await pool.query(
      `SELECT 1 FROM email_jobs WHERE email = $1 AND kind = ANY($2::text[]) LIMIT 1`,
      [job.email, newer],
    );
    if (r.rowCount) return "superseded";
  }
  return null;
}

function trackingParams(kind: string, step: number): Record<string, string> {
  return { utm_source: "email", utm_medium: "recovery", utm_campaign: kind, utm_content: `step${step + 1}` };
}

/**
 * Where a recovery click lands. Quiz leads go back to the offer with the
 * pitch already open; checkout/declined leads go straight to the checkout
 * pre-filled, exactly as the on-site buttons do.
 */
export function recoveryTarget(job: Pick<Job, "email" | "name" | "kind" | "step" | "visitor_id" | "data">): string {
  const utm = trackingParams(job.kind, job.step);
  if (job.kind === "quiz_abandon") {
    const url = new URL(`${SITE_URL}/offer`);
    url.searchParams.set("open", "1");
    url.searchParams.set("email", job.email);
    if (job.name) url.searchParams.set("name", job.name);
    if (job.visitor_id) url.searchParams.set("vid", job.visitor_id);
    for (const [k, v] of Object.entries(utm)) url.searchParams.set(k, v);
    return url.toString();
  }
  const wanted = job.data?.plan;
  const plan = wanted === "essential" || wanted === "discount" ? wanted : "complete";
  const url = new URL(CHECKOUT[plan]);
  url.searchParams.set("email", job.email);
  if (job.name) url.searchParams.set("name", job.name);
  if (job.visitor_id) url.searchParams.set("sck", job.visitor_id);
  for (const [k, v] of Object.entries(utm)) url.searchParams.set(k, v);
  return url.toString();
}

async function deliver(job: Job): Promise<{ id: string | null; error?: string }> {
  if (job.kind === "access") {
    const mail = accessEmail(job.email, job.name);
    return sendEmail({ to: job.email, ...mail });
  }
  const unsub = unsubscribeUrl(job.email);
  const mail = recoveryEmail(job.kind, job.step, clickUrl(job.id), job.name, unsub);
  if (!mail) return { id: null, error: `no copy for ${job.kind}#${job.step}` };
  return sendEmail({ to: job.email, ...mail, recovery: true, unsubscribeUrl: unsub });
}

let running = false;

/** Claims due jobs (SKIP LOCKED, safe with more than one instance) and sends them. */
export async function processDueEmails(limit = 30): Promise<{ sent: number; cancelled: number; failed: number }> {
  const out = { sent: 0, cancelled: 0, failed: 0 };
  if (!emailConfigured() || running) return out;
  running = true;
  try {
    await ensureSchema();
    const { rows } = await pool.query<Job>(
      `UPDATE email_jobs SET status = 'sending', attempts = attempts + 1
        WHERE id IN (
          SELECT id FROM email_jobs
           WHERE status = 'pending' AND send_at <= NOW()
           ORDER BY (kind = 'access') DESC, send_at
           LIMIT $1 FOR UPDATE SKIP LOCKED)
        RETURNING *`,
      [limit],
    );
    for (const job of rows) {
      try {
        const reason = await verdict(job);
        if (reason) {
          await pool.query(`UPDATE email_jobs SET status = 'cancelled', error = $2 WHERE id = $1`, [job.id, reason]);
          out.cancelled++;
          continue;
        }
        const res = await deliver(job);
        if (res.id) {
          await pool.query(
            `UPDATE email_jobs SET status = 'sent', sent_at = NOW(), resend_id = $2, error = NULL WHERE id = $1`,
            [job.id, res.id],
          );
          out.sent++;
        } else {
          const retry = job.attempts < MAX_ATTEMPTS;
          await pool.query(
            `UPDATE email_jobs
                SET status = $2, error = $3, send_at = CASE WHEN $2::varchar = 'pending' THEN NOW() + INTERVAL '10 minutes' ELSE send_at END
              WHERE id = $1`,
            [job.id, retry ? "pending" : "failed", res.error || "unknown"],
          );
          out.failed++;
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await pool.query(`UPDATE email_jobs SET status = 'pending', error = $2, send_at = NOW() + INTERVAL '10 minutes' WHERE id = $1`, [job.id, msg]).catch(() => {});
        out.failed++;
      }
    }
  } catch (e) {
    console.error("[email-worker]", e instanceof Error ? e.message : e);
  } finally {
    running = false;
  }
  if (out.sent || out.cancelled || out.failed) console.log("[email-worker]", JSON.stringify(out));
  return out;
}

const globalForWorker = globalThis as unknown as { vireonEmailWorker?: NodeJS.Timeout };

/** Started once per server process from instrumentation.ts. */
export function startEmailWorker() {
  if (globalForWorker.vireonEmailWorker || !process.env.DATABASE_URL) return;
  // Rows left in 'sending' by a crash mid-batch go back to the queue.
  ensureSchema()
    .then(() =>
      pool.query(
        `UPDATE email_jobs SET status = 'pending' WHERE status = 'sending' AND send_at < NOW() - INTERVAL '10 minutes' AND attempts < $1`,
        [MAX_ATTEMPTS],
      ),
    )
    .catch((e) => console.error("[email-worker] boot", e instanceof Error ? e.message : e));
  globalForWorker.vireonEmailWorker = setInterval(() => void processDueEmails(), 60_000);
  console.log(`[email-worker] started (${emailConfigured() ? "Resend configured" : "idle: RESEND_API_KEY missing"})`);
}
