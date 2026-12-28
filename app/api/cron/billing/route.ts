import { timingSafeEqual } from "node:crypto";
import { runBilling } from "@/lib/db/billing";

export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

// Called once a day by Vercel Cron (or any scheduler) with "Authorization: Bearer <CRON_SECRET>".
// Runs the same database function as the Run now button.
export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ ok: false }, { status: 401 });
  try {
    const run = await runBilling("schedule");
    return Response.json({
      ok: run.status === "success",
      status: run.status,
      rentCount: run.rent_count,
      lateFeeCount: run.late_fee_count,
      error: run.error,
    }, { status: run.status === "success" ? 200 : 500 });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
