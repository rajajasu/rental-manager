import "server-only";
import { sql } from "./client";

export type Doc = { id: string; type: string; file_path: string; file_name: string };

export async function insertDocument(d: {
  lease_id?: string;
  maintenance_request_id?: string;
  type: "lease" | "photo";
  file_path: string;
  file_name: string;
}): Promise<void> {
  await sql`
    insert into documents (lease_id, maintenance_request_id, type, file_path, file_name)
    values (${d.lease_id ?? null}, ${d.maintenance_request_id ?? null}, ${d.type},
            ${d.file_path}, ${d.file_name})`;
}

export async function documentsForLease(leaseId: string): Promise<Doc[]> {
  return sql<Doc[]>`
    select id, type, file_path, file_name from documents
    where lease_id = ${leaseId} order by created_at desc`;
}

export async function documentsForMaintenance(id: string): Promise<Doc[]> {
  return sql<Doc[]>`
    select id, type, file_path, file_name from documents
    where maintenance_request_id = ${id} order by created_at desc`;
}
