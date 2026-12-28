"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { allow, clientKey } from "@/lib/rate-limit";
import { friendlyDbError } from "@/lib/db/errors";
import { dismissLateFeeReview, runBilling, saveBillingSettings } from "@/lib/db/billing";
import { getChargeFull, voidCharge } from "@/lib/db/ledger";
import { Checker, toValues, type FormState } from "@/lib/validation/common";

type ActionState = { error: string | null };

// Only same-site paths are allowed as a place to return to.
const safeBack = (back: string) => (/^\/(?!\/)/.test(back) ? back : "/billing");

/** Run now: the same database function the daily schedule uses, always for today. */
export async function runBillingNow(): Promise<ActionState> {
  if (!allow(`run-billing:${clientKey(await headers())}`, 10, 3_600_000)) {
    return { error: "Run now was pressed too many times. Please wait a little and try again." };
  }
  let runId: string;
  try {
    runId = (await runBilling("manual")).id;
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(`/billing?ran=${runId}`);
}

const onOff = ["on", "off"] as const;

export async function saveBillingSettingsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = toValues(fd);
  const c = new Checker(values);
  const settings = {
    auto_rent_enabled: c.choice("auto_rent_enabled", "Automatic rent charges", onOff) === "on",
    auto_late_fees_enabled: c.choice("auto_late_fees_enabled", "Automatic late fees", onOff) === "on",
    prorate_partial_months: c.choice("prorate_partial_months", "Prorate partial months", onOff) === "on",
    late_fee_min_unpaid_cents:
      c.dollars("late_fee_min_unpaid", "Minimum unpaid amount for a late fee", { required: true }) ?? 0,
  };
  if (!c.ok) return { errors: c.errors, values };
  try {
    await saveBillingSettings(settings);
  } catch (err) {
    return { errors: [friendlyDbError(err)], values };
  }
  redirect("/billing?saved=1#settings");
}

/** Voids an automatic late fee from the review prompt ("Charged in error"), then returns to `back`. */
export async function voidLateFee(chargeId: string, back: string): Promise<ActionState> {
  const charge = await getChargeFull(chargeId);
  if (!charge || charge.type !== "late_fee") return { error: "That late fee could not be found." };
  try {
    if (!charge.voided_at && !(await voidCharge(chargeId, "Charged in error"))) {
      return { error: "This late fee was already voided." };
    }
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  const to = safeBack(back);
  redirect(`${to}${to.includes("?") ? "&" : "?"}saved=latefee`);
}

export async function dismissReview(reviewId: string, back: string): Promise<ActionState> {
  try {
    if (!(await dismissLateFeeReview(reviewId))) return { error: "That review was already closed." };
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(safeBack(back));
}
