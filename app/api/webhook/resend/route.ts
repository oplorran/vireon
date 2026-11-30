import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { pool, ensureSchema } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Svix signature used by Resend webhooks: base64(HMAC-SHA256(secret, `${id}.${ts}.${body}`)). */
function verify(req: NextRequest, raw: string): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return false;
  const id = req.headers.get("svix-id");
  const ts = req.headers.get("svix-timestamp");
  const sigs = req.headers.get("svix-signature");
  if (!id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${raw}`).digest();
  return sigs.split(" ").some((part) => {
    const sig = Buffer.from(part.split(",")[1] || "", "base64");
    return sig.length === expected.length && timingSafeEqual(sig, expected);
  });
}

/** Hard bounces and spam complaints stop every future email to that address. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verify(req, raw)) return NextResponse.json({ error: "invalid signature" }, { status: 401 });

  const event = JSON.parse(raw) as { type?: string; data?: { to?: string[]; bounce?: { type?: string } } };
  const reason =
    event.type === "email.complained"
      ? "complaint"
      : event.type === "email.bounced" && event.data?.bounce?.type !== "Transient"
        ? "bounce"
        : null;
  if (!reason) return NextResponse.json({ ok: true });

  await ensureSchema();
  for (const to of event.data?.to || []) {
    const email = String(to).toLowerCase();
    await pool.query(
      `INSERT INTO email_suppressions (email, reason) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING`,
      [email, reason],
    );
    await pool.query(
      `UPDATE email_jobs SET status = 'cancelled', error = 'suppressed' WHERE email = $1 AND status = 'pending'`,
      [email],
    );
  }
  return NextResponse.json({ ok: true });
}
