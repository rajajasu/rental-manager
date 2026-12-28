// Builds a lease ledger (SPEC Phase 3 §4). Pure functions, so they are easy to test.
// Balance = live charges − live payments, the same rule as the lease_balances view.
import { formatMonth, todayGA } from "./dates";

export type LedgerCharge = {
  id: string;
  type: string;
  amount_cents: number;
  due_date: string;
  period: string | null;
  description: string | null;
  voided_at: Date | null;
  void_reason: string | null;
  created_at: Date;
  /** 'auto' for charges created by billing; older callers may omit it. */
  source?: string;
  billing_run_id?: string | null;
};

export type LedgerPayment = {
  id: string;
  charge_id: string | null;
  amount_cents: number;
  paid_on: string;
  method: string;
  reference: string | null;
  note: string | null;
  voided_at: Date | null;
  void_reason: string | null;
  created_at: Date;
};

export type ChargeStatus =
  | { label: "Paid"; leftCents: 0 }
  | { label: "Part paid"; leftCents: number }
  | { label: "Unpaid"; leftCents: number }
  | { label: "Upcoming"; leftCents: number };

export type LedgerRow = {
  kind: "charge" | "payment";
  id: string;
  date: string;
  description: string;
  chargeCents: number | null;
  paymentCents: number | null;
  /** Running balance after this row. Null for voided rows. */
  balanceCents: number | null;
  voided: boolean;
  voidedOn: string | null;
  voidReason: string | null;
  status: ChargeStatus | null;
  /** The billing run that created this charge, for charges made automatically. */
  autoRunId: string | null;
};

export type Ledger = {
  rows: LedgerRow[];
  chargedCents: number;
  paidCents: number;
  balanceCents: number;
};

export const CHARGE_TYPE_LABELS: Record<string, string> = {
  rent: "Rent",
  late_fee: "Late fee",
  deposit: "Security deposit",
  other: "Other",
};

export const METHOD_LABELS: Record<string, string> = {
  check: "Check",
  cash: "Cash",
  bank_transfer: "Bank transfer",
  other: "Other",
};

export function chargeDescription(
  c: Pick<LedgerCharge, "type" | "period" | "description"> & { source?: string },
): string {
  // Automatic charges keep their own wording, e.g. "(prorated 6/31 days)".
  if (c.source === "auto" && c.description) return c.description;
  if ((c.type === "rent" || c.type === "late_fee") && c.period) {
    return `${CHARGE_TYPE_LABELS[c.type]} – ${formatMonth(c.period)}`;
  }
  if (c.type === "deposit") return c.description || "Security deposit";
  return c.description || "Charge";
}

export function paymentDescription(p: Pick<LedgerPayment, "method" | "reference">): string {
  const method = METHOD_LABELS[p.method] ?? p.method;
  return p.reference ? `Payment – ${method} (${p.reference})` : `Payment – ${method}`;
}

const ms = (d: Date) => d.getTime();

export function buildLedger(
  charges: LedgerCharge[],
  payments: LedgerPayment[],
  today: string,
): Ledger {
  const liveCharges = charges.filter((c) => !c.voided_at);
  const livePayments = payments.filter((p) => !p.voided_at);
  const chargedCents = liveCharges.reduce((t, c) => t + c.amount_cents, 0);
  const paidCents = livePayments.reduce((t, p) => t + p.amount_cents, 0);

  // Payments are applied to the oldest live charges first (display only).
  const status = new Map<string, ChargeStatus>();
  let remaining = paidCents;
  const byAge = [...liveCharges].sort(
    (a, b) => a.due_date.localeCompare(b.due_date) || ms(a.created_at) - ms(b.created_at) || a.id.localeCompare(b.id),
  );
  for (const c of byAge) {
    const applied = Math.min(c.amount_cents, Math.max(remaining, 0));
    remaining -= applied;
    const left = c.amount_cents - applied;
    if (left === 0) status.set(c.id, { label: "Paid", leftCents: 0 });
    else if (c.due_date > today) status.set(c.id, { label: "Upcoming", leftCents: left });
    else if (applied > 0) status.set(c.id, { label: "Part paid", leftCents: left });
    else status.set(c.id, { label: "Unpaid", leftCents: left });
  }

  type Entry = { kind: "charge" | "payment"; date: string; created: number; id: string; c?: LedgerCharge; p?: LedgerPayment };
  const entries: Entry[] = [
    ...charges.map((c): Entry => ({ kind: "charge", date: c.due_date, created: ms(c.created_at), id: c.id, c })),
    ...payments.map((p): Entry => ({ kind: "payment", date: p.paid_on, created: ms(p.created_at), id: p.id, p })),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.kind === b.kind ? 0 : a.kind === "charge" ? -1 : 1) ||
      a.created - b.created ||
      a.id.localeCompare(b.id),
  );

  let balance = 0;
  const rows: LedgerRow[] = entries.map((e) => {
    const src = (e.c ?? e.p)!;
    const voided = src.voided_at != null;
    const amount = src.amount_cents;
    if (!voided) balance += e.kind === "charge" ? amount : -amount;
    return {
      kind: e.kind,
      id: e.id,
      date: e.date,
      description: e.c ? chargeDescription(e.c) : paymentDescription(e.p!),
      chargeCents: e.kind === "charge" ? amount : null,
      paymentCents: e.kind === "payment" ? amount : null,
      balanceCents: voided ? null : balance,
      voided,
      voidedOn: src.voided_at ? todayGA(src.voided_at) : null,
      voidReason: src.void_reason,
      status: e.kind === "charge" && !voided ? (status.get(e.id) ?? null) : null,
      autoRunId: e.c?.source === "auto" ? (e.c.billing_run_id ?? null) : null,
    };
  });

  return { rows, chargedCents, paidCents, balanceCents: chargedCents - paidCents };
}

/** Oldest live charge that still has money owing, for the "Who owes" list. */
export function oldestUnpaid(
  charges: LedgerCharge[],
  payments: LedgerPayment[],
  today: string,
): { date: string; id: string } | null {
  const ledger = buildLedger(charges, payments, today);
  const open = ledger.rows
    .filter((r) => r.kind === "charge" && r.status && r.status.label !== "Paid")
    .sort((a, b) => a.date.localeCompare(b.date));
  return open[0] ? { date: open[0].date, id: open[0].id } : null;
}
