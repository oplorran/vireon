import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminAuth";
import { processDueEmails } from "@/lib/emailJobs";

export const dynamic = "force-dynamic";

/** Manual kick of the email queue (the in-process worker already runs every minute). */
export async function POST(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await processDueEmails(100));
}
