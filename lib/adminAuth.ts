import { timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";

/** Server-side admin check: `Authorization: Bearer <ADMIN_TOKEN>`. */
export function isAdmin(req: NextRequest): boolean {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected) return false;
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
