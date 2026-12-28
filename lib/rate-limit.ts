// Small in-memory limiter for one person's use: it only has to stop a script flooding the app.
// State lives in this server process, so on serverless hosting each instance counts separately.
// The passcode lockout is different: it is stored in the database (lib/db/auth.ts).
const hits = new Map<string, number[]>();

/** True if this call is allowed; false once `max` calls happened within `windowMs`. */
export function allow(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  return true;
}

/** The caller's address as the host reports it (first X-Forwarded-For entry), or "local". */
export function clientKey(headers: { get(name: string): string | null }): string {
  return (headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
}
