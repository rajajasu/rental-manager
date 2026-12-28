import "server-only";
import { sql } from "./client";
import { likePattern } from "./records";
import { isUuid } from "@/lib/validation/common";
import { yearRange } from "@/lib/dates";

export type Expense = {
  id: string;
  property_id: string;
  spent_on: string;
  category: string;
  amount_cents: number;
  vendor_id: string | null;
  note: string | null;
  receipt_file: string | null;
  voided_at: Date | null;
  void_reason: string | null;
};

export type ExpenseDetail = Expense & { property_name: string; vendor_name: string | null };

export type ExpenseListRow = {
  id: string;
  spent_on: string;
  property_name: string;
  category: string;
  vendor_name: string | null;
  amount_cents: number;
  note: string | null;
  voided: boolean;
};

export async function listExpenses(f: {
  q?: string;
  year?: number | null;
  propertyId?: string;
  category?: string;
  showVoided?: boolean;
}): Promise<{ rows: ExpenseListRow[]; total_cents: number }> {
  const pat = f.q ? likePattern(f.q) : null;
  const range = f.year ? yearRange(f.year) : null;
  const propertyId = f.propertyId && isUuid(f.propertyId) ? f.propertyId : null;
  const rows = await sql<ExpenseListRow[]>`
    select e.id, e.spent_on, p.name as property_name, e.category, v.name as vendor_name,
           e.amount_cents, e.note, e.voided_at is not null as voided
    from expenses e
    join properties p on p.id = e.property_id
    left join vendors v on v.id = e.vendor_id
    where (${f.showVoided ?? false} or e.voided_at is null)
      ${range ? sql`and e.spent_on >= ${range.start} and e.spent_on < ${range.next}` : sql``}
      ${propertyId ? sql`and e.property_id = ${propertyId}` : sql``}
      ${f.category ? sql`and e.category = ${f.category}` : sql``}
      ${pat ? sql`and (e.note ilike ${pat} or p.name ilike ${pat} or v.name ilike ${pat})` : sql``}
    order by e.spent_on desc, e.created_at desc`;
  // Voided expenses are shown greyed out but never counted.
  const total_cents = rows.filter((r) => !r.voided).reduce((t, r) => t + r.amount_cents, 0);
  return { rows, total_cents };
}

export async function expenseYears(): Promise<number[]> {
  const rows = await sql<{ y: number }[]>`
    select distinct extract(year from spent_on)::int as y from expenses order by y desc`;
  return rows.map((r) => r.y);
}

export async function getExpense(id: string): Promise<Expense | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<Expense[]>`select * from expenses where id = ${id}`;
  return row ?? null;
}

export async function getExpenseDetail(id: string): Promise<ExpenseDetail | null> {
  if (!isUuid(id)) return null;
  const [row] = await sql<ExpenseDetail[]>`
    select e.*, p.name as property_name, v.name as vendor_name
    from expenses e
    join properties p on p.id = e.property_id
    left join vendors v on v.id = e.vendor_id
    where e.id = ${id}`;
  return row ?? null;
}

export async function voidExpense(id: string, reason: string): Promise<boolean> {
  const rows = await sql`
    update expenses set voided_at = now(), void_reason = ${reason}
    where id = ${id} and voided_at is null returning id`;
  return rows.length > 0;
}

export async function setReceipt(id: string, path: string): Promise<void> {
  await sql`update expenses set receipt_file = ${path} where id = ${id}`;
}
