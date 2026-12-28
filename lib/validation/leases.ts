import { Checker, type Values } from "./common";

export const LEASE_STATUSES = ["pending", "active", "ended", "cancelled"] as const;
export type LeaseStatus = (typeof LEASE_STATUSES)[number];

export const LEASE_STATUS_LABELS: Record<LeaseStatus, string> = {
  pending: "Pending",
  active: "Active",
  ended: "Ended",
  cancelled: "Cancelled",
};

export function parseLease(values: Values) {
  const c = new Checker(values);
  const start = c.date("start_date", "Start date", true);
  const end = c.date("end_date", "End date", true);
  if (start && end && end <= start) c.errors.push("End date must be after the start date.");

  // "Bill automatically from" is a month; blank means the lease's start month.
  const fromRaw = (values.bill_from_month ?? "").trim();
  let billFrom: string | null = start ? `${start.slice(0, 7)}-01` : null;
  if (fromRaw) {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(fromRaw)) billFrom = `${fromRaw}-01`;
    else c.errors.push("Bill automatically from must be a valid month.");
  }

  const data = {
    property_id: c.id("property_id", "Property", true),
    tenant_id: c.id("tenant_id", "Tenant", true),
    start_date: start,
    end_date: end,
    monthly_rent_cents: c.dollars("monthly_rent", "Monthly rent", { required: true, positive: true }),
    rent_due_day: c.int("rent_due_day", "Rent due day", 1, 28),
    grace_days: c.int("grace_days", "Grace days", 0, 31),
    late_fee_cents: c.dollars("late_fee", "Late fee", { positive: true }),
    security_deposit_cents: c.dollars("security_deposit", "Security deposit", { required: true }),
    status: c.choice("status", "Status", LEASE_STATUSES),
    auto_billing: c.choice("auto_billing", "Automatic billing", ["on", "off"] as const, false) !== "off",
    bill_from_month: billFrom,
  };
  return { errors: c.errors, data };
}
