// Automatic billing: settings, runs, previews and late-fee reviews (PHASE4_SPEC).
// The rules themselves are in the database functions preview_billing() and run_billing().
import "server-only";
import { sql } from "./client";
import { billingStatus, type BillingStatus, type RunSummary } from "@/lib/billing";
import { isUuid } from "@/lib/validation/common";

export type BillingSettings = {
  auto_rent_enabled: boolean;
  auto_late_fees_enabled: boolean;
  prorate_partial_months: boolean;
  late_fee_min_unpaid_cents: number;
};

export async function getBillingSettings(): Promise<BillingSettings> {
  const [row] = await sql<BillingSettings[]>`
    select auto_rent_enabled, auto_late_fees_enabled, prorate_partial_months, late_fee_min_unpaid_cents
    from settings`;
  return (
    row ?? {
      auto_rent_enabled: true,
      auto_late_fees_enabled: false,
      prorate_partial_months: true,
      late_fee_min_unpaid_cents: 0,
    }
  );
}

export async function saveBillingSettings(s: BillingSettings): Promise<void> {
  await sql`
    insert into settings (id, auto_rent_enabled, auto_late_fees_enabled, prorate_partial_months,
                          late_fee_min_unpaid_cents)
    values (true, ${s.auto_rent_enabled}, ${s.auto_late_fees_enabled}, ${s.prorate_partial_months},
            ${s.late_fee_min_unpaid_cents})
    on conflict (id) do update
      set auto_rent_enabled = excluded.auto_rent_enabled,
          auto_late_fees_enabled = excluded.auto_late_fees_enabled,
          prorate_partial_months = excluded.prorate_partial_months,
          late_fee_min_unpaid_cents = excluded.late_fee_min_unpaid_cents`;
}

export type BillingRun = RunSummary & {
  id: string;
  run_date: string;
  finished_at: Date | null;
  total_cents: number;
};

export type PreviewRow = {
  lease_id: string;
  type: string;
  period: string;
  due_date: string;
  amount_cents: number;
  description: string;
  reason: string;
  property_name: string;
  tenant_name: string;
};

/** What a run for `date` (default: today) would create. Creates nothing. */
export async function previewBilling(date: string | null): Promise<PreviewRow[]> {
  return sql<PreviewRow[]>`
    select b.lease_id, b.type, b.period, b.due_date, b.amount_cents, b.description, b.reason,
           p.name as property_name, t.full_name as tenant_name
    from preview_billing(${date}::date) b
    join leases l on l.id = b.lease_id
    join properties p on p.id = l.property_id
    join tenants t on t.id = l.tenant_id
    order by p.name, b.period, b.type`;
}

/** Runs billing for today (never a future date). Returns the logged run, even if it failed. */
export async function runBilling(trigger: "schedule" | "manual"): Promise<BillingRun> {
  const [run] = await sql<BillingRun[]>`select * from run_billing(null::date, ${trigger})`;
  return run;
}

export async function listRuns(limit = 30): Promise<BillingRun[]> {
  return sql<BillingRun[]>`
    select id, run_date, trigger, status, started_at, finished_at, rent_count, late_fee_count,
           total_cents, error
    from billing_runs order by started_at desc limit ${limit}`;
}

export async function getRun(id: string): Promise<BillingRun | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<BillingRun[]>`
    select id, run_date, trigger, status, started_at, finished_at, rent_count, late_fee_count,
           total_cents, error
    from billing_runs where id = ${id}`;
  return row ?? null;
}

export type RunCharge = {
  id: string;
  lease_id: string;
  type: string;
  period: string | null;
  due_date: string;
  amount_cents: number;
  description: string | null;
  voided_at: Date | null;
  property_name: string;
  tenant_name: string;
};

export async function chargesForRun(runId: string): Promise<RunCharge[]> {
  return sql<RunCharge[]>`
    select c.id, c.lease_id, c.type, c.period, c.due_date, c.amount_cents, c.description,
           c.voided_at, p.name as property_name, t.full_name as tenant_name
    from charges c
    join leases l on l.id = c.lease_id
    join properties p on p.id = l.property_id
    join tenants t on t.id = l.tenant_id
    where c.billing_run_id = ${runId}
    order by p.name, c.period, c.type`;
}

export type LateFeeReview = {
  id: string;
  charge_id: string;
  lease_id: string;
  period: string;
  amount_cents: number;
  paid_on: string;
  payment_cents: number;
  property_name: string;
  tenant_name: string;
};

/** Auto late fees waiting for a decision: voided or dismissed reviews drop off the list. */
export async function openLateFeeReviews(leaseId?: string, paymentId?: string): Promise<LateFeeReview[]> {
  return sql<LateFeeReview[]>`
    select r.id, r.charge_id, c.lease_id, c.period, c.amount_cents,
           pay.paid_on, pay.amount_cents as payment_cents,
           p.name as property_name, t.full_name as tenant_name
    from late_fee_reviews r
    join charges c on c.id = r.charge_id
    join payments pay on pay.id = r.payment_id
    join leases l on l.id = c.lease_id
    join properties p on p.id = l.property_id
    join tenants t on t.id = l.tenant_id
    where r.resolved_at is null and c.voided_at is null
      ${leaseId ? sql`and c.lease_id = ${leaseId}` : sql``}
      ${paymentId ? sql`and r.payment_id = ${paymentId}` : sql``}
    order by c.period, p.name`;
}

/**
 * After a payment is saved: any auto late fee for a month whose grace period the payment is dated
 * inside (from the 1st of the month to the last grace day) goes on the review list.
 */
export async function createLateFeeReviews(paymentId: string): Promise<number> {
  const rows = await sql`
    insert into late_fee_reviews (charge_id, payment_id)
    select f.id, pay.id
    from payments pay
    join leases l on l.id = pay.lease_id
    join charges r on r.lease_id = pay.lease_id and r.type = 'rent' and r.voided_at is null
    join charges f on f.lease_id = pay.lease_id and f.type = 'late_fee' and f.period = r.period
                  and f.source = 'auto' and f.voided_at is null
    where pay.id = ${paymentId} and pay.voided_at is null
      and pay.paid_on >= to_date(r.period || '-01', 'YYYY-MM-DD')
      and pay.paid_on <= r.due_date + l.grace_days
    on conflict (charge_id) do nothing
    returning id`;
  return rows.length;
}

export async function dismissLateFeeReview(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await sql`
    update late_fee_reviews set resolved_at = now(), resolution = 'dismissed'
    where id = ${id} and resolved_at is null returning id`;
  return rows.length > 0;
}

export async function getBillingHoursSinceSuccess(): Promise<number | null> {
  const [row] = await sql<{ hours: number | null }[]>`
    select round(extract(epoch from (now() - max(started_at))) / 3600)::int as hours
    from billing_runs where status = 'success'`;
  return row?.hours ?? null;
}

export async function getBillingStatus(today: string): Promise<{ status: BillingStatus; reviewCount: number }> {
  const [[last], [success], [reviews]] = await Promise.all([
    sql<BillingRun[]>`
      select status, started_at, trigger, rent_count, late_fee_count, error
      from billing_runs where status <> 'running' order by started_at desc limit 1`,
    sql<{ started_at: Date }[]>`
      select started_at from billing_runs where status = 'success' order by started_at desc limit 1`,
    sql<{ n: number }[]>`
      select count(*)::int as n from late_fee_reviews r join charges c on c.id = r.charge_id
      where r.resolved_at is null and c.voided_at is null`,
  ]);
  return {
    status: billingStatus(last ?? null, success?.started_at ?? null, today),
    reviewCount: reviews.n,
  };
}
