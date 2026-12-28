"use server";

import { archiveRecord, deleteRecord, persist, type DeleteState } from "@/lib/actions/helpers";
import { parseVendor } from "@/lib/validation/vendors";
import { toValues, type FormState } from "@/lib/validation/common";

export async function saveVendor(
  id: string | null,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const values = toValues(fd);
  const { errors, data } = parseVendor(values);
  if (errors.length) return { errors, values };
  return persist({ table: "vendors", id, data, values, base: "/vendors" });
}

export async function archiveVendor(id: string, archived: boolean): Promise<void> {
  await archiveRecord("vendors", "/vendors", id, archived);
}

export async function deleteVendor(id: string): Promise<DeleteState> {
  return deleteRecord("vendors", "/vendors", id);
}
