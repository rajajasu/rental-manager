import { Checker, type Values } from "./common";
import { formatMonth } from "@/lib/dates";

export const CHARGE_TYPES = ["rent", "late_fee", "deposit", "other"] as const;
export type ChargeType = (typeof CHARGE_TYPES)[number];

export const CHARGE_VOID_REASONS = [
  "Charged in error",
  "Wrong amount",
  "Wrong month",
  "Waived",
  "Other",
] as const;

export function parseCharge(values: Values) {
  const c = new Checker(values);
  const type = c.choice("type", "Type", CHARGE_TYPES);
  const needsPeriod = type === "rent" || type === "late_fee";

  const periodRaw = (values.period ?? "").trim();
  let period: string | null = null;
  if (needsPeriod) {
    if (!periodRaw) c.errors.push("Month is required for rent and late fees.");
    else if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodRaw)) c.errors.push("Month must be a valid month.");
    else period = periodRaw;
  }

  let description = c.text("description", "Description", type === "other");
  if (!description && type && type !== "other") {
    description =
      type === "deposit"
        ? "Security deposit"
        : `${type === "rent" ? "Rent" : "Late fee"} – ${period ? formatMonth(period) : ""}`.trim();
  }

  const data = {
    lease_id: c.id("lease_id", "Lease", true),
    type,
    amount_cents: c.dollars("amount", "Amount", { required: true, positive: true }),
    due_date: c.date("due_date", "Due date", true),
    period,
    description,
  };
  return { errors: c.errors, data };
}
