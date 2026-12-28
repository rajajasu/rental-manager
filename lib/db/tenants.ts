import "server-only";
import { sql } from "./client";
import { likePattern } from "./records";
import { isUuid } from "@/lib/validation/common";

export type Tenant = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  emergency_contact: string | null;
  archived_at: Date | null;
};

export type TenantListRow = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  archived: boolean;
  /** One entry per active lease the tenant is on, by property name. */
  properties: { name: string; role: "Primary" | "Co-tenant" }[];
};

export async function listTenants(f: { q?: string; archived?: boolean }): Promise<TenantListRow[]> {
  const pat = f.q ? likePattern(f.q) : null;
  return sql<TenantListRow[]>`
    select t.id, t.full_name, t.phone, t.email, t.archived_at is not null as archived,
           coalesce(a.properties, '[]'::json) as properties
    from tenants t
    left join lateral (
      select json_agg(json_build_object('name', m.property_name, 'role', m.role)
                      order by m.property_name, m.role) as properties
      from (
        select p.name as property_name, 'Primary' as role
          from leases l join properties p on p.id = l.property_id
          where l.tenant_id = t.id and l.status = 'active' and p.archived_at is null
        union all
        select p.name, 'Co-tenant'
          from lease_tenants lt
          join leases l on l.id = lt.lease_id and l.status = 'active'
          join properties p on p.id = l.property_id and p.archived_at is null
          where lt.tenant_id = t.id
      ) m
    ) a on true
    where (${f.archived ?? false} or t.archived_at is null)
      ${pat ? sql`and (t.full_name ilike ${pat} or t.email ilike ${pat} or t.phone ilike ${pat})` : sql``}
    order by t.archived_at is not null, t.full_name`;
}

export async function getTenant(id: string): Promise<Tenant | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<Tenant[]>`select * from tenants where id = ${id}`;
  return row ?? null;
}

/** "Maple Ridge House (Primary)" for each active lease the tenant is on, or null. */
export async function currentPropertiesLabel(tenantId: string): Promise<string | null> {
  const rows = await sql<{ label: string }[]>`
    select p.name || case when l.tenant_id = ${tenantId} then ' (Primary)' else ' (Co-tenant)' end as label
    from leases l join properties p on p.id = l.property_id
    where l.status = 'active' and p.archived_at is null
      and (l.tenant_id = ${tenantId}
           or exists (select 1 from lease_tenants lt where lt.lease_id = l.id and lt.tenant_id = ${tenantId}))
    order by p.name`;
  return rows.length ? rows.map((r) => r.label).join(", ") : null;
}

export type TenantLease = {
  id: string;
  property_id: string;
  property_name: string;
  status: string;
  start_date: string;
  end_date: string;
  monthly_rent_cents: number;
  charged_cents: number;
  paid_cents: number;
  balance_cents: number;
  role: "Primary" | "Co-tenant";
  property_archived: boolean;
};

/** All leases the tenant is on, as primary or co-tenant (except cancelled), newest first. */
export async function leasesForTenant(tenantId: string): Promise<TenantLease[]> {
  return sql<TenantLease[]>`
    select l.id, l.property_id, p.name as property_name, l.status, l.start_date, l.end_date,
           l.monthly_rent_cents, b.charged_cents, b.paid_cents, b.balance_cents,
           case when l.tenant_id = ${tenantId} then 'Primary' else 'Co-tenant' end as role,
           p.archived_at is not null as property_archived
    from leases l
    join properties p on p.id = l.property_id
    join lease_balances b on b.lease_id = l.id
    where (l.tenant_id = ${tenantId}
           or exists (select 1 from lease_tenants lt where lt.lease_id = l.id and lt.tenant_id = ${tenantId}))
      and l.status <> 'cancelled'
    order by l.start_date desc`;
}

export type TenantRepair = {
  id: string;
  title: string;
  priority: string;
  status: string;
  property_name: string;
};

export async function repairsForTenant(tenantId: string): Promise<TenantRepair[]> {
  return sql<TenantRepair[]>`
    select m.id, m.title, m.priority, m.status, p.name as property_name
    from maintenance_requests m join properties p on p.id = m.property_id
    where m.tenant_id = ${tenantId}
    order by m.created_at desc`;
}
