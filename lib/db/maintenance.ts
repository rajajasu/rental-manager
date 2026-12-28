import "server-only";
import { sql } from "./client";
import { likePattern } from "./records";
import { isUuid } from "@/lib/validation/common";

export type Maintenance = {
  id: string;
  property_id: string;
  tenant_id: string | null;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  vendor_id: string | null;
  cost_cents: number | null;
  scheduled_for: string | null;
  completed_at: Date | null;
  created_at: Date;
};

export type MaintenanceDetail = Maintenance & {
  property_name: string;
  tenant_name: string | null;
  vendor_name: string | null;
};

export type MaintenanceListRow = {
  id: string;
  title: string;
  priority: string;
  status: string;
  property_name: string;
  vendor_name: string | null;
  scheduled_for: string | null;
};

const PRIORITY_ORDER = sql`case m.priority when 'emergency' then 0 when 'high' then 1 when 'medium' then 2 else 3 end`;

export async function listMaintenance(f: {
  q?: string;
  status?: string;
  propertyId?: string;
  priority?: string;
}): Promise<MaintenanceListRow[]> {
  const pat = f.q ? likePattern(f.q) : null;
  const status = f.status ?? "active";
  const propertyId = f.propertyId && isUuid(f.propertyId) ? f.propertyId : null;
  return sql<MaintenanceListRow[]>`
    select m.id, m.title, m.priority, m.status, p.name as property_name,
           v.name as vendor_name, m.scheduled_for
    from maintenance_requests m
    join properties p on p.id = m.property_id
    left join vendors v on v.id = m.vendor_id
    where true
      ${status === "active" ? sql`and m.status in ('open', 'in_progress')` : sql``}
      ${["open", "in_progress", "done"].includes(status) ? sql`and m.status = ${status}` : sql``}
      ${propertyId ? sql`and m.property_id = ${propertyId}` : sql``}
      ${f.priority ? sql`and m.priority = ${f.priority}` : sql``}
      ${pat ? sql`and (m.title ilike ${pat} or p.name ilike ${pat} or v.name ilike ${pat})` : sql``}
    order by ${PRIORITY_ORDER}, m.created_at`;
}

export async function getMaintenance(id: string): Promise<Maintenance | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<Maintenance[]>`select * from maintenance_requests where id = ${id}`;
  return row ?? null;
}

export async function getMaintenanceDetail(id: string): Promise<MaintenanceDetail | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<MaintenanceDetail[]>`
    select m.*, p.name as property_name, t.full_name as tenant_name, v.name as vendor_name
    from maintenance_requests m
    join properties p on p.id = m.property_id
    left join tenants t on t.id = m.tenant_id
    left join vendors v on v.id = m.vendor_id
    where m.id = ${id}`;
  return row ?? null;
}

type Fields = {
  property_id: string | null;
  tenant_id: string | null;
  title: string | null;
  description: string | null;
  priority: string | null;
  status: string | null;
  vendor_id: string | null;
  cost_cents: number | null;
  scheduled_for: string | null;
};

// The completed date follows the status, so "completed only when done" always holds.
export async function insertMaintenance(d: Fields): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    insert into maintenance_requests
      (property_id, tenant_id, title, description, priority, status, vendor_id, cost_cents,
       scheduled_for, completed_at)
    values (${d.property_id}, ${d.tenant_id}, ${d.title}, ${d.description}, ${d.priority},
            ${d.status}, ${d.vendor_id}, ${d.cost_cents}, ${d.scheduled_for},
            ${d.status === "done" ? sql`now()` : null})
    returning id`;
  return row.id;
}

export async function updateMaintenance(id: string, d: Fields): Promise<boolean> {
  const rows = await sql`
    update maintenance_requests set
      property_id = ${d.property_id}, tenant_id = ${d.tenant_id}, title = ${d.title},
      description = ${d.description}, priority = ${d.priority}, status = ${d.status},
      vendor_id = ${d.vendor_id}, cost_cents = ${d.cost_cents}, scheduled_for = ${d.scheduled_for},
      completed_at = case when ${d.status} = 'done' then coalesce(completed_at, now()) else null end
    where id = ${id} returning id`;
  return rows.length > 0;
}

export async function setMaintenanceStatus(
  id: string,
  status: "open" | "in_progress" | "done",
): Promise<boolean> {
  const rows = await sql`
    update maintenance_requests set status = ${status},
      completed_at = case when ${status} = 'done' then coalesce(completed_at, now()) else null end
    where id = ${id} returning id`;
  return rows.length > 0;
}
