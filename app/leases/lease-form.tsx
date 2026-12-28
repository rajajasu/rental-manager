import { EntityForm, type FieldSpec } from "@/components/entity-form";
import { propertyOptions, tenantOptions } from "@/lib/db/lookups";
import type { Lease } from "@/lib/db/leases";
import { centsToInput } from "@/lib/money";
import type { FormState, Values } from "@/lib/validation/common";
import { LEASE_STATUS_LABELS, LEASE_STATUSES } from "@/lib/validation/leases";
import { ACCEPT } from "@/lib/files";

export function leaseValues(l?: Lease | null, defaults: Partial<Values> = {}): Values {
  return {
    property_id: l?.property_id ?? defaults.property_id ?? "",
    tenant_id: l?.tenant_id ?? defaults.tenant_id ?? "",
    start_date: l?.start_date ?? "",
    end_date: l?.end_date ?? "",
    monthly_rent: centsToInput(l?.monthly_rent_cents),
    rent_due_day: String(l?.rent_due_day ?? 1),
    grace_days: String(l?.grace_days ?? 5),
    late_fee: centsToInput(l?.late_fee_cents),
    security_deposit: l ? centsToInput(l.security_deposit_cents) : "0.00",
    status: l?.status ?? "pending",
    auto_billing: l && !l.auto_billing ? "off" : "on",
    bill_from_month: l?.bill_from_month ? l.bill_from_month.slice(0, 7) : "",
  };
}

export async function LeaseForm({
  action,
  values,
  cancelHref,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  values: Values;
  cancelHref: string;
}) {
  const [properties, tenants] = await Promise.all([
    propertyOptions(values.property_id || null),
    tenantOptions(values.tenant_id || null),
  ]);
  const audit = "Changes to rent or late-fee terms on an active lease are logged automatically.";
  const fields: FieldSpec[] = [
    { name: "property_id", label: "Property", type: "select", required: true, options: properties },
    { name: "tenant_id", label: "Primary tenant", type: "select", required: true, options: tenants, hint: "Other tenants are added from the lease page." },
    { name: "start_date", label: "Start date", type: "date", required: true },
    { name: "end_date", label: "End date", type: "date", required: true, hint: "Must be after the start date" },
    { name: "monthly_rent", label: "Monthly rent", type: "money", required: true, hint: audit },
    { name: "rent_due_day", label: "Rent due day", type: "number", min: 1, max: 28, required: true, hint: "Day of the month, 1–28" },
    { name: "grace_days", label: "Grace days", type: "number", min: 0, max: 31, required: true },
    { name: "late_fee", label: "Late fee", type: "money", hint: `Leave blank for no late fee. ${audit}` },
    { name: "security_deposit", label: "Security deposit", type: "money", required: true },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      options: LEASE_STATUSES.map((s) => ({ value: s, label: LEASE_STATUS_LABELS[s] })),
      hint: "Use Cancelled for a lease that never really happened.",
    },
    {
      name: "auto_billing",
      label: "Automatic billing",
      type: "select",
      required: true,
      options: [
        { value: "on", label: "On" },
        { value: "off", label: "Off (bill by hand)" },
      ],
      hint: "Turn off for a lease you want to bill by hand.",
    },
    {
      name: "bill_from_month",
      label: "Bill automatically from",
      type: "month",
      followsField: "start_date",
      hint: "Rent is created automatically for this month and every month after it, while the lease is active. Blank means the start month.",
    },
    {
      name: "lease_document",
      label: "Signed lease document",
      type: "file",
      accept: ACCEPT,
      requiredWhen: { name: "status", value: "active" },
      wide: true,
      hint: "Required whenever a lease is set to Active. PDF, Word, Excel or image files, up to 10 MB.",
    },
  ];
  return <EntityForm action={action} fields={fields} values={values} cancelHref={cancelHref} />;
}
