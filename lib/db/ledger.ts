import "server-only";
import { sql } from "./client";
import { isUuid } from "@/lib/validation/common";
import { monthRange } from "@/lib/dates";
import type { LedgerCharge, LedgerPayment } from "@/lib/ledger";

export async function chargesForLedger(leaseId: string): Promise<LedgerCharge[]> {
  return sql<LedgerCharge[]>`
    select id, type, amount_cents, due_date, period, description, voided_at, void_reason, created_at,
           source, billing_run_id
    from charges where lease_id = ${leaseId}`;
}

export async function paymentsForLedger(leaseId: string): Promise<LedgerPayment[]> {
  return sql<LedgerPayment[]>`
    select id, charge_id, amount_cents, paid_on, method, reference, note, voided_at, void_reason,
           created_at
    from payments where lease_id = ${leaseId}`;
}

export type AuditEntry = {
  row_id: string;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  changed_at: Date;
};

export async function auditForRows(ids: string[]): Promise<AuditEntry[]> {
  if (ids.length === 0) return [];
  return sql<AuditEntry[]>`
    select row_id, action, old_data, new_data, changed_at
    from audit_log where row_id in ${sql(ids)} order by id`;
}

export type PaymentFull = {
  id: string;
  lease_id: string;
  charge_id: string | null;
  amount_cents: number;
  paid_on: string;
  method: string;
  reference: string | null;
  note: string | null;
  voided_at: Date | null;
  void_reason: string | null;
  created_at: Date;
  property_name: string;
  property_address: string;
  tenant_name: string;
  tenant_email: string | null;
};

export async function getPaymentFull(id: string): Promise<PaymentFull | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<PaymentFull[]>`
    select p.id, p.lease_id, p.charge_id, p.amount_cents, p.paid_on, p.method, p.reference, p.note,
           p.voided_at, p.void_reason, p.created_at,
           pr.name as property_name,
           pr.address || ', ' || pr.city || ', ' || pr.state || ' ' || pr.zip as property_address,
           t.full_name as tenant_name, t.email as tenant_email
    from payments p
    join leases l on l.id = p.lease_id
    join properties pr on pr.id = l.property_id
    join tenants t on t.id = l.tenant_id
    where p.id = ${id}`;
  return row ?? null;
}

export type ChargeFull = {
  id: string;
  lease_id: string;
  type: string;
  amount_cents: number;
  due_date: string;
  period: string | null;
  description: string | null;
  voided_at: Date | null;
  void_reason: string | null;
  created_at: Date;
  source: string;
};

export async function getChargeFull(id: string): Promise<ChargeFull | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<ChargeFull[]>`
    select id, lease_id, type, amount_cents, due_date, period, description, voided_at, void_reason,
           created_at, source
    from charges where id = ${id}`;
  return row ?? null;
}

export async function insertPayment(d: {
  lease_id: string | null;
  charge_id: string | null;
  amount_cents: number | null;
  paid_on: string | null;
  method: string | null;
  reference: string | null;
  note: string | null;
}): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    insert into payments (lease_id, charge_id, amount_cents, paid_on, method, reference, note)
    values (${d.lease_id}, ${d.charge_id}, ${d.amount_cents}, ${d.paid_on}, ${d.method},
            ${d.reference}, ${d.note})
    returning id`;
  return row.id;
}

export async function insertCharge(d: {
  lease_id: string | null;
  type: string | null;
  amount_cents: number | null;
  due_date: string | null;
  period: string | null;
  description: string | null;
}): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    insert into charges (lease_id, type, amount_cents, due_date, period, description)
    values (${d.lease_id}, ${d.type}, ${d.amount_cents}, ${d.due_date}, ${d.period}, ${d.description})
    returning id`;
  return row.id;
}

export async function voidPayment(id: string, reason: string): Promise<boolean> {
  const rows = await sql`
    update payments set voided_at = now(), void_reason = ${reason}
    where id = ${id} and voided_at is null returning id`;
  return rows.length > 0;
}

export async function voidCharge(id: string, reason: string): Promise<boolean> {
  const rows = await sql`
    update charges set voided_at = now(), void_reason = ${reason}
    where id = ${id} and voided_at is null returning id`;
  return rows.length > 0;
}

/** Live payments on the lease with the same amount and date, or the same reference. */
export async function findDuplicatePayment(
  leaseId: string,
  amountCents: number,
  paidOn: string,
  reference: string | null,
): Promise<{ paid_on: string; amount_cents: number } | null> {
  const [row] = await sql<{ paid_on: string; amount_cents: number }[]>`
    select paid_on, amount_cents from payments
    where lease_id = ${leaseId} and voided_at is null
      and ((amount_cents = ${amountCents} and paid_on = ${paidOn})
           ${reference ? sql`or lower(reference) = lower(${reference})` : sql``})
    order by paid_on desc limit 1`;
  return row ?? null;
}

export async function liveChargeFor(
  leaseId: string,
  type: string,
  period: string,
): Promise<boolean> {
  const rows = await sql`
    select 1 from charges
    where lease_id = ${leaseId} and type = ${type} and period = ${period} and voided_at is null`;
  return rows.length > 0;
}

export async function liveDepositExists(leaseId: string): Promise<boolean> {
  const rows = await sql`
    select 1 from charges where lease_id = ${leaseId} and type = 'deposit' and voided_at is null`;
  return rows.length > 0;
}

export async function linkedPaymentCount(chargeId: string): Promise<number> {
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from payments where charge_id = ${chargeId} and voided_at is null`;
  return row.n;
}

export type LeaseOption = { value: string; label: string };

/** "Property – Tenant", active leases first, then pending, then ended. */
export async function leasePickerOptions(): Promise<LeaseOption[]> {
  return sql<LeaseOption[]>`
    select l.id as value,
           p.name || ' – ' || t.full_name ||
             case l.status when 'active' then '' else ' (' || l.status || ')' end as label
    from leases l
    join properties p on p.id = l.property_id
    join tenants t on t.id = l.tenant_id
    where l.status in ('active', 'pending', 'ended') and p.archived_at is null
    order by case l.status when 'active' then 0 when 'pending' then 1 else 2 end, p.name, t.full_name`;
}

export type RentPaymentRow = {
  id: string;
  paid_on: string;
  property_name: string;
  tenant_name: string;
  method: string;
  reference: string | null;
  amount_cents: number;
  voided: boolean;
};

export async function listPayments(f: {
  month?: string | null;
  propertyId?: string;
  method?: string;
  showVoided?: boolean;
}): Promise<{ rows: RentPaymentRow[]; byMethod: { method: string; total: number }[]; total: number }> {
  const range = f.month ? monthRange(`${f.month}-01`) : null;
  const propertyId = f.propertyId && isUuid(f.propertyId) ? f.propertyId : null;
  const rows = await sql<RentPaymentRow[]>`
    select p.id, p.paid_on, pr.name as property_name, t.full_name as tenant_name, p.method,
           p.reference, p.amount_cents, p.voided_at is not null as voided
    from payments p
    join leases l on l.id = p.lease_id
    join properties pr on pr.id = l.property_id
    join tenants t on t.id = l.tenant_id
    where (${f.showVoided ?? false} or p.voided_at is null)
      ${range ? sql`and p.paid_on >= ${range.start} and p.paid_on < ${range.next}` : sql``}
      ${propertyId ? sql`and l.property_id = ${propertyId}` : sql``}
      ${f.method ? sql`and p.method = ${f.method}` : sql``}
    order by p.paid_on desc, p.created_at desc`;
  const totals = new Map<string, number>();
  for (const r of rows) {
    if (!r.voided) totals.set(r.method, (totals.get(r.method) ?? 0) + r.amount_cents);
  }
  const byMethod = [...totals].map(([method, total]) => ({ method, total }));
  return { rows, byMethod, total: byMethod.reduce((t, m) => t + m.total, 0) };
}

export type OwingLease = {
  lease_id: string;
  property_name: string;
  tenant_name: string;
  balance_cents: number;
};

/** Leases with a balance above $0, largest first. */
export async function owingLeases(): Promise<OwingLease[]> {
  return sql<OwingLease[]>`
    select l.id as lease_id, p.name as property_name, t.full_name as tenant_name, b.balance_cents
    from leases l
    join properties p on p.id = l.property_id
    join tenants t on t.id = l.tenant_id
    join lease_balances b on b.lease_id = l.id
    where b.balance_cents > 0 and p.archived_at is null
    order by b.balance_cents desc, p.name`;
}
