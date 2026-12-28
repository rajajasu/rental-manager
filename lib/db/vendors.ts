import "server-only";
import { sql } from "./client";
import { likePattern } from "./records";
import { isUuid } from "@/lib/validation/common";
import { yearRange } from "@/lib/dates";

export type Vendor = {
  id: string;
  name: string;
  trade: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  archived_at: Date | null;
};

export type VendorListRow = {
  id: string;
  name: string;
  trade: string | null;
  phone: string | null;
  archived: boolean;
  open_jobs: number;
};

export async function listVendors(f: {
  q?: string;
  trade?: string;
  archived?: boolean;
}): Promise<VendorListRow[]> {
  const pat = f.q ? likePattern(f.q) : null;
  return sql<VendorListRow[]>`
    select v.id, v.name, v.trade, v.phone, v.archived_at is not null as archived,
           (select count(*)::int from maintenance_requests m
             where m.vendor_id = v.id and m.status <> 'done') as open_jobs
    from vendors v
    where (${f.archived ?? false} or v.archived_at is null)
      ${pat ? sql`and (v.name ilike ${pat} or v.email ilike ${pat} or v.phone ilike ${pat} or v.trade ilike ${pat})` : sql``}
      ${f.trade ? sql`and v.trade = ${f.trade}` : sql``}
    order by v.archived_at is not null, v.name`;
}

export async function vendorTrades(): Promise<string[]> {
  const rows = await sql<{ trade: string }[]>`
    select distinct trade from vendors where trade is not null order by trade`;
  return rows.map((r) => r.trade);
}

export async function getVendor(id: string): Promise<Vendor | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<Vendor[]>`select * from vendors where id = ${id}`;
  return row ?? null;
}

export type VendorJob = {
  id: string;
  title: string;
  priority: string;
  status: string;
  property_name: string;
};

export async function jobsForVendor(vendorId: string): Promise<VendorJob[]> {
  return sql<VendorJob[]>`
    select m.id, m.title, m.priority, m.status, p.name as property_name
    from maintenance_requests m join properties p on p.id = m.property_id
    where m.vendor_id = ${vendorId}
    order by m.status = 'done', m.created_at desc`;
}

export type VendorExpense = {
  id: string;
  spent_on: string;
  category: string;
  amount_cents: number;
  property_name: string;
};

export async function expensesForVendor(vendorId: string, year: number): Promise<VendorExpense[]> {
  const { start, next } = yearRange(year);
  return sql<VendorExpense[]>`
    select e.id, e.spent_on, e.category, e.amount_cents, p.name as property_name
    from expenses e join properties p on p.id = e.property_id
    where e.vendor_id = ${vendorId} and e.voided_at is null
      and e.spent_on >= ${start} and e.spent_on < ${next}
    order by e.spent_on desc`;
}
