"use server";

import { redirect } from "next/navigation";
import { formatDate, formatMonth } from "@/lib/dates";
import { friendlyDbError } from "@/lib/db/errors";
import { getLeaseDetail } from "@/lib/db/leases";
import {
  getChargeFull,
  insertCharge,
  liveChargeFor,
  liveDepositExists,
  voidCharge,
} from "@/lib/db/ledger";
import { toValues, type WarnState } from "@/lib/validation/common";
import { CHARGE_VOID_REASONS, parseCharge } from "@/lib/validation/charges";
import { buildVoidReason } from "@/lib/validation/voids";

export type VoidState = { error: string | null };

export async function saveCharge(_prev: WarnState, fd: FormData): Promise<WarnState> {
  const raw = toValues(fd);
  const confirmed = raw.confirmed === "1";
  const values = { ...raw };
  delete values.confirmed;

  const { errors, data } = parseCharge(values);
  if (errors.length) return { errors, warnings: [], values };

  const lease = await getLeaseDetail(data.lease_id as string);
  if (!lease) return { errors: ["That lease could not be found."], warnings: [], values };

  if (data.type === "late_fee" && lease.late_fee_cents == null) {
    return { errors: ["This lease has no late fee, so a late fee can't be added."], warnings: [], values };
  }
  if ((data.type === "rent" || data.type === "late_fee") && data.period) {
    if (await liveChargeFor(lease.id, data.type, data.period)) {
      const what = data.type === "rent" ? "rent" : "late fee";
      return {
        errors: [`${formatMonth(data.period)} ${what} is already charged on this lease. Void it first if it's wrong.`],
        warnings: [],
        values,
      };
    }
  }

  if (!confirmed) {
    const warnings: string[] = [];
    const due = data.due_date as string;
    if (due < lease.start_date || due > lease.end_date) {
      warnings.push(
        `The due date is outside the lease dates (${formatDate(lease.start_date)} – ${formatDate(lease.end_date)}). Continue?`,
      );
    }
    if (data.type === "deposit" && (await liveDepositExists(lease.id))) {
      warnings.push("A deposit charge already exists on this lease. Add another?");
    }
    if (warnings.length) return { errors: [], warnings, values };
  }

  try {
    await insertCharge(data);
  } catch (err) {
    return { errors: [friendlyDbError(err)], warnings: [], values };
  }
  redirect(`/leases/${lease.id}?saved=1#ledger`);
}

export async function voidChargeAction(
  id: string,
  _prev: VoidState,
  fd: FormData,
): Promise<VoidState> {
  const built = buildVoidReason(
    String(fd.get("reason") ?? ""),
    String(fd.get("details") ?? ""),
    CHARGE_VOID_REASONS,
  );
  if ("error" in built) return { error: built.error };

  const charge = await getChargeFull(id);
  if (!charge) return { error: "That charge could not be found." };
  try {
    if (!(await voidCharge(id, built.reason))) return { error: "This charge was already voided." };
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(`/leases/${charge.lease_id}?after=charge:${id}#ledger`);
}
