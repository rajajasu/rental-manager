// Generic row helpers. Table names come from fixed lists, never from user input.
import "server-only";
import { sql } from "./client";

export type Data = Record<string, string | number | boolean | null>;
export type Table =
  | "properties"
  | "tenants"
  | "vendors"
  | "leases"
  | "maintenance_requests"
  | "expenses";
export type ArchivableTable = "properties" | "tenants" | "vendors";
export type DeletableTable = ArchivableTable | "maintenance_requests";

export async function insertRow(table: Table, data: Data): Promise<string> {
  const [row] = await sql<{ id: string }[]>`
    insert into ${sql(table)} ${sql(data)} returning id`;
  return row.id;
}

/** Returns false if no row has that id. */
export async function updateRow(table: Table, id: string, data: Data): Promise<boolean> {
  const rows = await sql`update ${sql(table)} set ${sql(data)} where id = ${id} returning id`;
  return rows.length > 0;
}

export async function setArchived(
  table: ArchivableTable,
  id: string,
  archived: boolean,
): Promise<void> {
  await sql`update ${sql(table)}
            set archived_at = ${archived ? sql`now()` : null}
            where id = ${id}`;
}

export async function deleteRow(table: DeletableTable, id: string): Promise<void> {
  await sql`delete from ${sql(table)} where id = ${id}`;
}

/** Escapes % and _ so a search box can't act as a pattern. */
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}
