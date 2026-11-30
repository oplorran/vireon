import { NextRequest, NextResponse } from "next/server";
import { pool, ensureSchema } from "@/lib/db";
import { sign } from "@/lib/emailJobs";
import { normalizeEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

async function suppress(req: NextRequest): Promise<boolean> {
  const email = normalizeEmail(req.nextUrl.searchParams.get("e"));
  const token = req.nextUrl.searchParams.get("t") || "";
  if (!email || token !== sign(`u:${email}`)) return false;
  await ensureSchema();
  await pool.query(
    `INSERT INTO email_suppressions (email, reason) VALUES ($1, 'unsubscribe') ON CONFLICT (email) DO NOTHING`,
    [email],
  );
  await pool.query(
    `UPDATE email_jobs SET status = 'cancelled', error = 'suppressed' WHERE email = $1 AND status = 'pending' AND kind <> 'access'`,
    [email],
  );
  return true;
}

const page = (msg: string) =>
  new NextResponse(
    `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;display:grid;place-items:center;min-height:90vh;color:#1a1a1a"><p style="font-size:17px">${msg}</p></body>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } },
  );

export async function GET(req: NextRequest) {
  const ok = await suppress(req).catch(() => false);
  return page(ok ? "You've been unsubscribed. You won't receive these reminders again." : "This link is invalid or expired.");
}

/** RFC 8058 one-click unsubscribe (Gmail / Yahoo "Unsubscribe" button). */
export async function POST(req: NextRequest) {
  const ok = await suppress(req).catch(() => false);
  return NextResponse.json({ ok }, { status: ok ? 200 : 400 });
}
