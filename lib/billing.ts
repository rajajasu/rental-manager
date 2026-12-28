// Pure helpers for automatic billing (PHASE4_SPEC). The rules that create charges live in
// the database (run_billing); these only explain and warn about them on the screens.
import { daysBetween, formatDate, formatTime, monthRange, periodOf, todayGA } from "./dates";

export const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type BillingLease = {
  start_date: string;
  end_date: string;
  bill_from_month: string | null;
};

/** The first month rent is created automatically: "Bill automatically from", or the start month. */
export function effectiveBillFrom(l: BillingLease): string {
  return l.bill_from_month ?? monthRange(l.start_date).start;
}

/** The 'YYYY-MM' months the next run would create rent for on this lease. */
export function monthsToBill(l: BillingLease, today: string, existingRentPeriods: readonly string[]): string[] {
  const out: string[] = [];
  const last = monthRange(today).start;
  const first = [effectiveBillFrom(l), monthRange(l.start_date).start].sort().pop()!;
  for (let m = first; m <= last; m = monthRange(m).next) {
    const covered = l.start_date < monthRange(m).next && l.end_date >= m;
    if (covered && !existingRentPeriods.includes(periodOf(m))) out.push(periodOf(m));
  }
  return out;
}

/** ["2026-09","2026-10","2026-11"] -> "Sep, Oct and Nov 2026" */
export function formatMonthList(periods: readonly string[]): string {
  const years = new Set(periods.map((p) => p.slice(0, 4)));
  const label = (p: string, withYear: boolean) =>
    `${SHORT_MONTHS[Number(p.slice(5, 7)) - 1]}${withYear ? ` ${p.slice(0, 4)}` : ""}`;
  const sameYear = years.size === 1;
  const parts = periods.map((p) => label(p, !sameYear));
  const joined =
    parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return sameYear ? `${joined} ${[...years][0]}` : joined;
}

/** The warning shown before activating a lease whose billing start is in the past, or null. */
export function activationWarning(
  l: BillingLease & { auto_billing: boolean },
  today: string,
  existingRentPeriods: readonly string[],
): string | null {
  if (!l.auto_billing || effectiveBillFrom(l) >= monthRange(today).start) return null;
  const months = monthsToBill(l, today, existingRentPeriods);
  if (months.length === 0) return null;
  return (
    `Activating this lease will create rent for ${formatMonthList(months)} on the next run. ` +
    `Change 'Bill automatically from' if those months were already handled.`
  );
}

export type RunSummary = {
  status: string;
  started_at: Date;
  trigger: string;
  rent_count: number;
  late_fee_count: number;
  error: string | null;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function runCounts(r: Pick<RunSummary, "rent_count" | "late_fee_count">): string {
  return `${plural(r.rent_count, "rent charge")}, ${plural(r.late_fee_count, "late fee")}`;
}

export function runWhen(startedAt: Date, today: string): string {
  const day = todayGA(startedAt);
  const diff = daysBetween(day, today);
  const label = diff === 0 ? "today" : diff === 1 ? "yesterday" : formatDate(day);
  return `${label} ${formatTime(startedAt).toLowerCase()}`;
}

export type BillingStatus = { tone: "ok" | "warn" | "bad"; text: string };

/** The status line on the Billing screen and the dashboard. */
export function billingStatus(
  last: RunSummary | null,
  lastSuccessAt: Date | null,
  today: string,
): BillingStatus {
  const staleSince = lastSuccessAt ? todayGA(lastSuccessAt) : null;
  const stale = staleSince !== null && daysBetween(staleSince, today) > 2;
  if (!last) return { tone: "warn", text: "Billing hasn't run yet." };
  if (last.status === "failed") {
    return {
      tone: "bad",
      text: `The last billing run (${runWhen(last.started_at, today)}) failed: ${last.error ?? "unknown error"}. It will try again on the next run.`,
    };
  }
  if (!lastSuccessAt) return { tone: "warn", text: "Billing hasn't finished a run yet." };
  if (stale) return { tone: "bad", text: `Billing hasn't run since ${formatDate(staleSince)}.` };
  const how = last.trigger === "schedule" ? "" : " (Run now)";
  return {
    tone: "ok",
    text: `Last run: ${runWhen(last.started_at, today)} · ${runCounts(last)} · Success${how}`,
  };
}
