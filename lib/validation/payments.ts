import { Checker, type Values } from "./common";

export const METHODS = ["check", "cash", "bank_transfer", "other"] as const;
export type Method = (typeof METHODS)[number];

export const PAYMENT_VOID_REASONS = [
  "Bounced / returned check",
  "Entered twice",
  "Wrong amount",
  "Wrong lease",
  "Wrong date",
  "Other",
] as const;

export function parsePayment(values: Values, today: string) {
  const c = new Checker(values);
  const method = c.choice("method", "Method", METHODS);
  const paidOn = c.date("paid_on", "Date paid", true);
  if (paidOn && paidOn > today) c.errors.push("Date paid can't be in the future.");
  const reference = c.text("reference", "Reference");
  if ((method === "check" || method === "bank_transfer") && !reference) {
    c.errors.push("Reference is required for checks and bank transfers (the check number or confirmation).");
  }
  const data = {
    lease_id: c.id("lease_id", "Lease", true),
    amount_cents: c.dollars("amount", "Amount", { required: true, positive: true }),
    paid_on: paidOn,
    method,
    reference,
    charge_id: c.id("charge_id", "For charge"),
    note: c.text("note", "Note"),
  };
  return { errors: c.errors, data };
}
