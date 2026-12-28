"use server";

import { redirect } from "next/navigation";
import type { DeleteState } from "@/lib/actions/helpers";
import { deleteRecord } from "@/lib/actions/helpers";
import { friendlyDbError } from "@/lib/db/errors";
import {
  getMaintenance,
  insertMaintenance,
  setMaintenanceStatus,
  updateMaintenance,
} from "@/lib/db/maintenance";
import { parseMaintenance } from "@/lib/validation/maintenance";
import { toValues, type FormState } from "@/lib/validation/common";

export async function saveMaintenance(
  id: string | null,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const values = toValues(fd);
  const { errors, data } = parseMaintenance(values);
  if (errors.length) return { errors, values };

  let savedId: string;
  try {
    if (id) {
      if (!(await updateMaintenance(id, data))) {
        return { errors: ["That record could not be found."], values };
      }
      savedId = id;
    } else {
      savedId = await insertMaintenance(data);
    }
  } catch (err) {
    return { errors: [friendlyDbError(err)], values };
  }
  redirect(`/maintenance/${savedId}?saved=1`);
}

async function changeStatus(
  id: string,
  status: "open" | "in_progress" | "done",
): Promise<DeleteState> {
  let askExpense = false;
  try {
    if (!(await setMaintenanceStatus(id, status))) return { error: "That request could not be found." };
    if (status === "done") {
      const m = await getMaintenance(id);
      askExpense = (m?.cost_cents ?? 0) > 0;
    }
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(`/maintenance/${id}?saved=1${askExpense ? "&prompt=expense" : ""}`);
}

export async function startRequest(id: string): Promise<DeleteState> {
  return changeStatus(id, "in_progress");
}

export async function markDone(id: string): Promise<DeleteState> {
  return changeStatus(id, "done");
}

export async function reopenRequest(id: string): Promise<DeleteState> {
  return changeStatus(id, "open");
}

export async function deleteMaintenance(id: string): Promise<DeleteState> {
  return deleteRecord("maintenance_requests", "/maintenance", id);
}
