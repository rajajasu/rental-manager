import { getBillingHoursSinceSuccess } from "@/lib/db/billing";
import { sql } from "@/lib/db/client";

export const dynamic = "force-dynamic";

// Public, for the uptime monitor (PHASE5_SPEC §8). Returns no records: only ok, and how long ago
// billing last succeeded. "Stale" means a successful run is more than 36 hours old.
export async function GET() {
  try {
    await sql`select 1`;
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
  try {
    const hours = await getBillingHoursSinceSuccess();
    return Response.json({ ok: true, billingHoursSinceSuccess: hours, billingStale: hours !== null && hours > 36 });
  } catch {
    return Response.json({ ok: true, billingHoursSinceSuccess: null, billingStale: false });
  }
}
