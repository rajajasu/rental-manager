// Shared server-action logic. The per-table "use server" files call these.
import "server-only";
import { redirect } from "next/navigation";
import { friendlyDbError } from "@/lib/db/errors";
import {
  deleteRow,
  insertRow,
  setArchived,
  updateRow,
  type ArchivableTable,
  type Data,
  type DeletableTable,
  type Table,
} from "@/lib/db/records";
import type { FormState, Values } from "@/lib/validation/common";

export type DeleteState = { error: string | null };

/** Saves a record. On a problem returns the message(s) and the typed values; on success redirects. */
export async function persist(opts: {
  table: Table;
  id: string | null;
  data: Data;
  values: Values;
  base: string;
}): Promise<FormState> {
  const { table, id, data, values, base } = opts;
  let savedId: string;
  try {
    if (id) {
      if (!(await updateRow(table, id, data))) {
        return { errors: ["That record could not be found."], values };
      }
      savedId = id;
    } else {
      savedId = await insertRow(table, data);
    }
  } catch (err) {
    return { errors: [friendlyDbError(err)], values };
  }
  redirect(`${base}/${savedId}?saved=1`);
}

export async function archiveRecord(
  table: ArchivableTable,
  base: string,
  id: string,
  archived: boolean,
): Promise<void> {
  await setArchived(table, id, archived);
  redirect(`${base}/${id}?saved=${archived ? "archived" : "unarchived"}`);
}

export async function deleteRecord(
  table: DeletableTable,
  base: string,
  id: string,
): Promise<DeleteState> {
  try {
    await deleteRow(table, id);
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(base);
}
