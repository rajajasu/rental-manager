import "server-only";
import { sql } from "./client";
import { likePattern } from "./records";
import { isUuid } from "@/lib/validation/common";

export type Lease = {
  id: string;
  property_id: string;
  tenant_id: string;
  start_date: string;
  end_date: string;
  monthly_rent_cents: number;
  rent_due_day: number;
  grace_days: number;
  late_fee_cents: number | null;
  security_deposit_cents: number;
  status: string;
  auto_billing: boolean;
  bill_from_month: string | null;
};

export type LeaseDetail = Lease & {
  property_name: string;
  tenant_name: string;
  charged_cents: number;
  paid_cents: number;
  balance_cents: number;
};

export type LeaseListRow = {
  id: string;
  property_id: string;
  property_name: string;
  tenant_name: string;
  monthly_rent_cents: number;
  start_date: string;
  end_date: string;
  status: string;
  balance_cents: number;
  property_archived: boolean;
};

export async function listLeases(f: {
  q?: string;
  status?: string;
  propertyId?: string;
  sort?: string;
  archived?: boolean;
}): Promise<LeaseListRow[]> {
  const pat = f.q ? likePattern(f.q) : null;
  const status = f.status && f.status !== "all" ? f.status : null;
  const propertyId = f.propertyId && isUuid(f.propertyId) ? f.propertyId : null;
  return sql<LeaseListRow[]>`
    select l.id, l.property_id, p.name as property_name, t.full_name as tenant_name,
           l.monthly_rent_cents, l.start_date, l.end_date, l.status, b.balance_cents,
           p.archived_at is not null as property_archived
    from leases l
    join properties p on p.id = l.property_id
    join tenants t on t.id = l.tenant_id
    join lease_balances b on b.lease_id = l.id
    where (${f.archived ?? false} or p.archived_at is null)
      ${status ? sql`and l.status = ${status}` : sql``}
      ${propertyId ? sql`and l.property_id = ${propertyId}` : sql``}
      ${pat ? sql`and (p.name ilike ${pat} or t.full_name ilike ${pat})` : sql``}
    order by ${f.sort === "balance" ? sql`b.balance_cents desc,` : sql``} p.name, l.start_date desc`;
}

export async function getLease(id: string): Promise<Lease | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<Lease[]>`select * from leases where id = ${id}`;
  return row ?? null;
}

export async function getLeaseDetail(id: string): Promise<LeaseDetail | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<LeaseDetail[]>`
    select l.*, p.name as property_name, t.full_name as tenant_name,
           b.charged_cents, b.paid_cents, b.balance_cents
    from leases l
    join properties p on p.id = l.property_id
    join tenants t on t.id = l.tenant_id
    join lease_balances b on b.lease_id = l.id
    where l.id = ${id}`;
  return row ?? null;
}

export type LeaseRepair = { id: string; title: string; priority: string; status: string };

export async function repairsDuringLease(l: {
  property_id: string;
  start_date: string;
  end_date: string;
}): Promise<LeaseRepair[]> {
  return sql<LeaseRepair[]>`
    select id, title, priority, status from maintenance_requests
    where property_id = ${l.property_id}
      and created_at >= ${l.start_date}::date
      and created_at < (${l.end_date}::date + 1)
    order by created_at desc`;
}

export type LeaseConflict = { tenant_name: string; property_name: string; role: "primary tenant" | "co-tenant" };

/**
 * A tenant (the given primary, plus the co-tenants already on `leaseId`) who is on another active
 * lease at a property in use. A pending lease may sit beside a lease at the same property (a renewal);
 * an active one may not.
 */
export async function findTenantConflict(
  leaseId: string | null,
  tenantId: string,
  propertyId: string,
  status: "pending" | "active",
): Promise<LeaseConflict | null> {
  const [row] = await sql<LeaseConflict[]>`
    with people as (
      select ${tenantId}::uuid as tenant_id
      union
      select tenant_id from lease_tenants where lease_id = ${leaseId}
    )
    select t.full_name as tenant_name, p.name as property_name,
           case when l.tenant_id = t.id then 'primary tenant' else 'co-tenant' end as role
    from people
    join tenants t on t.id = people.tenant_id
    join leases l on l.status = 'active' and l.id is distinct from ${leaseId}
         and (l.tenant_id = t.id
              or exists (select 1 from lease_tenants lt where lt.lease_id = l.id and lt.tenant_id = t.id))
    join properties p on p.id = l.property_id and p.archived_at is null
    where (${status === "active"} or l.property_id <> ${propertyId})
    order by (t.id <> ${tenantId}), p.name
    limit 1`;
  return row ?? null;
}

/** Moves a lease between statuses only from the expected current status. */
export async function transitionLease(
  id: string,
  from: "pending" | "active",
  to: "active" | "ended",
): Promise<boolean> {
  const rows = await sql`
    update leases set status = ${to} where id = ${id} and status = ${from} returning id`;
  return rows.length > 0;
}

export type CoTenant = { id: string; tenant_id: string; full_name: string };

/** The additional tenants on a lease (the primary tenant is leases.tenant_id). */
export async function coTenantsForLease(leaseId: string): Promise<CoTenant[]> {
  return sql<CoTenant[]>`
    select lt.id, lt.tenant_id, t.full_name
    from lease_tenants lt join tenants t on t.id = lt.tenant_id
    where lt.lease_id = ${leaseId}
    order by lt.created_at, t.full_name`;
}

/**
 * Tenants who can still be added: not archived, not the primary, not already a co-tenant, and (for an
 * active lease) not already on another active lease.
 */
export async function tenantsToAdd(leaseId: string): Promise<{ value: string; label: string }[]> {
  return sql<{ value: string; label: string }[]>`
    select t.id as value, t.full_name as label from tenants t
    where t.archived_at is null
      and t.id <> (select tenant_id from leases where id = ${leaseId})
      and not exists (select 1 from lease_tenants lt where lt.lease_id = ${leaseId} and lt.tenant_id = t.id)
      and ((select status from leases where id = ${leaseId}) <> 'active'
           or tenant_other_active_property(t.id, ${leaseId}) is null)
    order by t.full_name`;
}

export async function addCoTenant(leaseId: string, tenantId: string): Promise<void> {
  await sql`insert into lease_tenants (lease_id, tenant_id) values (${leaseId}, ${tenantId})`;
}

export async function removeCoTenant(id: string): Promise<string | null> {
  const [row] = await sql<{ lease_id: string }[]>`
    delete from lease_tenants where id = ${id} returning lease_id`;
  return row?.lease_id ?? null;
}
