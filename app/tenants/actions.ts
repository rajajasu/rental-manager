"use server";

import { archiveRecord, deleteRecord, persist, type DeleteState } from "@/lib/actions/helpers";
import { parseTenant } from "@/lib/validation/tenants";
import { toValues, type FormState } from "@/lib/validation/common";

export async function saveTenant(
  id: string | null,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const values = toValues(fd);
  const { errors, data } = parseTenant(values);
  if (errors.length) return { errors, values };
  return persist({ table: "tenants", id, data, values, base: "/tenants" });
}

export async function archiveTenant(id: string, archived: boolean): Promise<void> {
  await archiveRecord("tenants", "/tenants", id, archived);
}

export async function deleteTenant(id: string): Promise<DeleteState> {
  return deleteRecord("tenants", "/tenants", id);
}
