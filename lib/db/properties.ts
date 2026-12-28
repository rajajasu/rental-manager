import "server-only";
import { sql } from "./client";
import { likePattern } from "./records";
import { isUuid } from "@/lib/validation/common";
import { yearRange } from "@/lib/dates";

export type Property = {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  purchase_date: string | null;
  purchase_price_cents: number | null;
  market_rent_cents: number | null;
  tax_due_date: string | null;
  insurance_due_date: string | null;
  insurance_policy_no: string | null;
  notes: string | null;
  archived_at: Date | null;
};

export type PropertyListRow = {
  id: string;
  name: string;
  address: string;
  city: string;
  archived: boolean;
  tenant_name: string | null;
  co_tenant_count: number;
  occupied: boolean;
  rent_cents: number | null;
};

export async function listProperties(f: {
  q?: string;
  city?: string;
  occupancy?: string;
  archived?: boolean;
}): Promise<PropertyListRow[]> {
  const pat = f.q ? likePattern(f.q) : null;
  return sql<PropertyListRow[]>`
    select p.id, p.name, p.address, p.city, p.archived_at is not null as archived,
           t.full_name as tenant_name, l.id is not null as occupied,
           (select count(*) from lease_tenants lt where lt.lease_id = l.id)::int as co_tenant_count,
           coalesce(l.monthly_rent_cents, p.market_rent_cents) as rent_cents
    from properties p
    left join leases l on l.property_id = p.id and l.status = 'active'
    left join tenants t on t.id = l.tenant_id
    where (${f.archived ?? false} or p.archived_at is null)
      ${pat ? sql`and (p.name ilike ${pat} or p.address ilike ${pat} or p.city ilike ${pat})` : sql``}
      ${f.city ? sql`and p.city = ${f.city}` : sql``}
      ${f.occupancy === "occupied" ? sql`and l.id is not null` : sql``}
      ${f.occupancy === "vacant" ? sql`and l.id is null` : sql``}
    order by p.archived_at is not null, p.name`;
}

export async function propertyCities(): Promise<string[]> {
  const rows = await sql<{ city: string }[]>`select distinct city from properties order by city`;
  return rows.map((r) => r.city);
}

export async function getProperty(id: string): Promise<Property | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<Property[]>`select * from properties where id = ${id}`;
  return row ?? null;
}

export type PropertyLease = {
  id: string;
  tenant_id: string;
  tenant_name: string;
  status: string;
  start_date: string;
  end_date: string;
  monthly_rent_cents: number;
};

/** Every lease on the property except cancelled ones, newest first. */
export async function leasesForProperty(propertyId: string): Promise<PropertyLease[]> {
  return sql<PropertyLease[]>`
    select l.id, l.tenant_id, t.full_name as tenant_name, l.status, l.start_date, l.end_date,
           l.monthly_rent_cents
    from leases l join tenants t on t.id = l.tenant_id
    where l.property_id = ${propertyId} and l.status <> 'cancelled'
    order by l.start_date desc`;
}

export type PropertyRepair = { id: string; title: string; priority: string; status: string };

export async function openRepairsForProperty(propertyId: string): Promise<PropertyRepair[]> {
  return sql<PropertyRepair[]>`
    select id, title, priority, status from maintenance_requests
    where property_id = ${propertyId} and status <> 'done'
    order by case priority when 'emergency' then 0 when 'high' then 1 when 'medium' then 2 else 3 end,
             created_at`;
}

export type PropertyExpense = {
  id: string;
  spent_on: string;
  category: string;
  amount_cents: number;
  note: string | null;
};

export async function expensesForProperty(propertyId: string, year: number) {
  const { start, next } = yearRange(year);
  return sql<PropertyExpense[]>`
    select id, spent_on, category, amount_cents, note from expenses
    where property_id = ${propertyId} and voided_at is null
      and spent_on >= ${start} and spent_on < ${next}
    order by spent_on desc`;
}
