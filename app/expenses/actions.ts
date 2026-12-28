"use server";

import { redirect } from "next/navigation";
import { persist, type DeleteState } from "@/lib/actions/helpers";
import { friendlyDbError } from "@/lib/db/errors";
import { voidExpense } from "@/lib/db/expenses";
import { parseExpense } from "@/lib/validation/expenses";
import { toValues, type FormState } from "@/lib/validation/common";

export async function saveExpense(
  id: string | null,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const values = toValues(fd);
  const { errors, data } = parseExpense(values);
  if (errors.length) return { errors, values };
  return persist({ table: "expenses", id, data, values, base: "/expenses" });
}

export async function voidExpenseAction(
  id: string,
  _prev: DeleteState,
  fd: FormData,
): Promise<DeleteState> {
  const reason = String(fd.get("reason") ?? "").trim();
  if (!reason) return { error: "Please give a reason for voiding this expense." };
  try {
    if (!(await voidExpense(id, reason))) {
      return { error: "This expense was already voided or could not be found." };
    }
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(`/expenses/${id}?saved=voided`);
}
