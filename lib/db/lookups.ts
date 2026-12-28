// Drop-down lists: active records only, A–Z. An archived record that the form
// already points at is still included so its name stays visible.
import "server-only";
import { sql } from "./client";

export type Option = { value: string; label: string };

export async function propertyOptions(includeId?: string | null): Promise<Option[]> {
  return sql<Option[]>`
    select id as value, name as label from properties
    where archived_at is null or id = ${includeId ?? null}
    order by name`;
}

export async function tenantOptions(includeId?: string | null): Promise<Option[]> {
  return sql<Option[]>`
    select id as value, full_name as label from tenants
    where archived_at is null or id = ${includeId ?? null}
    order by full_name`;
}

export async function vendorOptions(includeId?: string | null): Promise<Option[]> {
  return sql<Option[]>`
    select id as value, name as label from vendors
    where archived_at is null or id = ${includeId ?? null}
    order by name`;
}

/** Tenants on the property's active lease first, then everyone else. */
export async function tenantOptionsForProperty(
  propertyId: string | null,
  includeId?: string | null,
): Promise<Option[]> {
  return sql<Option[]>`
    select distinct on (t.id) t.id as value,
           t.full_name || case when l.id is not null then ' (current tenant)' else '' end as label
    from tenants t
    left join leases l on l.tenant_id = t.id and l.status = 'active' and l.property_id = ${propertyId}
    where t.archived_at is null or t.id = ${includeId ?? null}
    order by t.id, (l.id is null)`.then((rows) =>
    [...rows].sort((a, b) => Number(!a.label.endsWith("(current tenant)")) - Number(!b.label.endsWith("(current tenant)")) || a.label.localeCompare(b.label)),
  );
}
