// Dates are plain "YYYY-MM-DD" strings. "Today" is always today in Georgia.
const TZ = "America/New_York";

export function todayGA(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function toUtc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return fromUtc(toUtc(s)) === s;
}

export function addDays(iso: string, days: number): string {
  return fromUtc(toUtc(iso) + days * 86_400_000);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

/** "2026-11-22" -> "Nov 22, 2026" */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(toUtc(iso)));
}

/** "Nov 22, 2026, 3:04 PM" in Georgia time. */
export function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

/** "6:00 AM" in Georgia time. */
export function formatTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(d);
}

/** First day of the month containing `iso`, and first day of the next month. */
export function monthRange(iso: string): { start: string; next: string } {
  const [y, m] = iso.split("-").map(Number);
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  return {
    start: `${y}-${String(m).padStart(2, "0")}-01`,
    next: `${nextY}-${String(nextM).padStart(2, "0")}-01`,
  };
}

export function yearRange(year: number): { start: string; next: string } {
  return { start: `${year}-01-01`, next: `${year + 1}-01-01` };
}

export function periodOf(iso: string): string {
  return iso.slice(0, 7);
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-11" -> "November 2026" */
export function formatMonth(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** Due date for a rent month: the due day (1–28) of that month. "2026-12", 5 -> "2026-12-05" */
export function dueDateIn(period: string, day: number): string {
  return `${period}-${String(day).padStart(2, "0")}`;
}

export function yearOf(iso: string): number {
  return Number(iso.slice(0, 4));
}

/** "in 45 days", "today", "tomorrow", "3 days ago" */
export function relativeDays(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}
