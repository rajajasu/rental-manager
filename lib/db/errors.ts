// Turns database errors into plain-English messages for the screens (SPEC §5).
type PgError = { code?: string; constraint_name?: string; message?: string };

export const HISTORY_MESSAGE =
  "This record has history, so it can't be deleted. Archive it instead.";

export function friendlyDbError(err: unknown): string {
  const e = err as PgError;
  const c = e?.constraint_name ?? "";
  switch (e?.code) {
    case "23001": // restrict_violation (ON DELETE RESTRICT)
    case "23503": // foreign_key_violation
      if (c.includes("charge_id")) return "That charge isn't on this lease.";
      return HISTORY_MESSAGE;
    case "23505": // unique_violation
      if (c === "leases_one_active_per_property")
        return "This property already has an active lease. End that lease first.";
      if (c === "charges_one_per_period")
        return "A charge of this type already exists for that lease and month.";
      if (c.startsWith("lease_tenants_")) return "That tenant is already on this lease.";
      return "That would create a duplicate record.";
    case "23514": // check_violation
      if (c.endsWith("zip_check")) return "Zip must be 5 digits, like 30040.";
      if (c.endsWith("email_check")) return "Email must look like name@example.com.";
      if (c === "leases_check") return "End date must be after the start date.";
      if (c === "maintenance_requests_check")
        return "A request can only have a completed date when its status is Done.";
      if (c === "leases_rent_due_day_check") return "Rent due day must be between 1 and 28.";
      if (c === "leases_grace_days_check") return "Grace days must be between 0 and 31.";
      return "Some values are outside the allowed range. Please check the form.";
    case "P0001": // raised by our triggers
      if (/money fields/.test(e.message ?? ""))
        return "Amounts, dates and months can't be edited after saving. Void the entry and enter it again.";
      if (/is already on an active lease at/.test(e.message ?? "")) return e.message as string;
      if (/primary tenant is already|already a co-tenant/.test(e.message ?? ""))
        return "That tenant is already on this lease as the primary tenant or a co-tenant.";
      if (/voided/.test(e.message ?? "")) return "This record was voided and can't be changed.";
      if (/cannot be deleted/.test(e.message ?? "")) return HISTORY_MESSAGE;
      return "That change is not allowed.";
    case "22P02": // invalid_text_representation (bad id)
      return "That record could not be found.";
    case "42501": // insufficient_privilege
      return "That action is not allowed.";
    default:
      return "Something went wrong saving your changes. Please try again.";
  }
}
