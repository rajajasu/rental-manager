"use server";

import { redirect } from "next/navigation";
import { addDays, formatDate, todayGA } from "@/lib/dates";
import { createLateFeeReviews } from "@/lib/db/billing";
import { friendlyDbError } from "@/lib/db/errors";
import { getLeaseDetail } from "@/lib/db/leases";
import { findDuplicatePayment, getPaymentFull, insertPayment, voidPayment } from "@/lib/db/ledger";
import { formatCents } from "@/lib/money";
import { toValues, type WarnState } from "@/lib/validation/common";
import { PAYMENT_VOID_REASONS, parsePayment } from "@/lib/validation/payments";
import { buildVoidReason } from "@/lib/validation/voids";

export type VoidState = { error: string | null };

export async function savePayment(_prev: WarnState, fd: FormData): Promise<WarnState> {
  const raw = toValues(fd);
  const confirmed = raw.confirmed === "1";
  const values = { ...raw };
  delete values.confirmed;

  const { errors, data } = parsePayment(values, todayGA());
  if (errors.length) return { errors, warnings: [], values };

  const lease = await getLeaseDetail(data.lease_id as string);
  if (!lease) return { errors: ["That lease could not be found."], warnings: [], values };

  if (!confirmed) {
    const warnings: string[] = [];
    const dup = await findDuplicatePayment(lease.id, data.amount_cents as number, data.paid_on as string, data.reference);
    if (dup) {
      warnings.push(
        `This looks like a payment already recorded on ${formatDate(dup.paid_on)} for ${formatCents(dup.amount_cents)}. Record anyway?`,
      );
    }
    if ((data.amount_cents as number) > lease.balance_cents) {
      warnings.push(
        `This leaves a credit of ${formatCents((data.amount_cents as number) - lease.balance_cents)}. Continue?`,
      );
    }
    const paidOn = data.paid_on as string;
    if (paidOn < addDays(lease.start_date, -30) || paidOn > addDays(lease.end_date, 90)) {
      warnings.push(
        `The date paid is far outside the lease dates (${formatDate(lease.start_date)} – ${formatDate(lease.end_date)}). Continue?`,
      );
    }
    if (warnings.length) return { errors: [], warnings, values };
  }

  let id: string;
  try {
    id = await insertPayment(data);
  } catch (err) {
    return { errors: [friendlyDbError(err)], warnings: [], values };
  }
  try {
    await createLateFeeReviews(id);
  } catch {
    // The payment is saved; a missing review prompt must not undo or hide that.
  }
  redirect(`/leases/${lease.id}?paid=${id}#ledger`);
}

export async function voidPaymentAction(
  id: string,
  _prev: VoidState,
  fd: FormData,
): Promise<VoidState> {
  const built = buildVoidReason(
    String(fd.get("reason") ?? ""),
    String(fd.get("details") ?? ""),
    PAYMENT_VOID_REASONS,
  );
  if ("error" in built) return { error: built.error };

  const payment = await getPaymentFull(id);
  if (!payment) return { error: "That payment could not be found." };
  try {
    if (!(await voidPayment(id, built.reason))) return { error: "This payment was already voided." };
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(`/leases/${payment.lease_id}?after=payment:${id}#ledger`);
}
