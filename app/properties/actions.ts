"use server";

import { archiveRecord, deleteRecord, persist, type DeleteState } from "@/lib/actions/helpers";
import { parseProperty } from "@/lib/validation/properties";
import { toValues, type FormState } from "@/lib/validation/common";

export async function saveProperty(
  id: string | null,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const values = toValues(fd);
  const { errors, data } = parseProperty(values);
  if (errors.length) return { errors, values };
  return persist({ table: "properties", id, data, values, base: "/properties" });
}

export async function archiveProperty(id: string, archived: boolean): Promise<void> {
  await archiveRecord("properties", "/properties", id, archived);
}

export async function deleteProperty(id: string): Promise<DeleteState> {
  return deleteRecord("properties", "/properties", id);
}
