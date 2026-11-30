import { NextRequest, NextResponse } from "next/server";
import { pool, ensureSchema } from "@/lib/db";
import { recoveryTarget, sign } from "@/lib/emailJobs";
import { SITE_URL } from "@/lib/mailer";

export const dynamic = "force-dynamic";

/** Recovery email click: records it and builds the landing URL server-side. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = req.nextUrl.searchParams.get("t") || "";
  const jobId = Number.parseInt(id, 10);
  if (!jobId || token !== sign(`r:${jobId}`)) return NextResponse.redirect(`${SITE_URL}/`, 302);

  try {
    await ensureSchema();
    const r = await pool.query(
      `UPDATE email_jobs SET clicked_at = COALESCE(clicked_at, NOW()) WHERE id = $1
       RETURNING email, name, kind, step, visitor_id, data`,
      [jobId],
    );
    if (!r.rows[0]) return NextResponse.redirect(`${SITE_URL}/`, 302);
    return NextResponse.redirect(recoveryTarget(r.rows[0]), 302);
  } catch (e) {
    console.error("[r]", e instanceof Error ? e.message : e);
    return NextResponse.redirect(`${SITE_URL}/offer?open=1`, 302);
  }
}
