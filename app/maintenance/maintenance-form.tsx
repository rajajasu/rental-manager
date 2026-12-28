import { EntityForm, type FieldSpec } from "@/components/entity-form";
import type { Maintenance } from "@/lib/db/maintenance";
import { propertyOptions, tenantOptionsForProperty, vendorOptions } from "@/lib/db/lookups";
import { centsToInput } from "@/lib/money";
import type { FormState, Values } from "@/lib/validation/common";
import {
  MAINT_STATUS_LABELS,
  MAINT_STATUSES,
  PRIORITIES,
  PRIORITY_LABELS,
} from "@/lib/validation/maintenance";

export function maintenanceValues(m?: Maintenance | null, defaults: Partial<Values> = {}): Values {
  return {
    property_id: m?.property_id ?? defaults.property_id ?? "",
    tenant_id: m?.tenant_id ?? "",
    title: m?.title ?? "",
    description: m?.description ?? "",
    priority: m?.priority ?? "medium",
    status: m?.status ?? "open",
    vendor_id: m?.vendor_id ?? "",
    cost: centsToInput(m?.cost_cents),
    scheduled_for: m?.scheduled_for ?? "",
  };
}

export async function MaintenanceForm({
  action,
  values,
  cancelHref,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  values: Values;
  cancelHref: string;
}) {
  const [properties, tenants, vendors] = await Promise.all([
    propertyOptions(values.property_id || null),
    tenantOptionsForProperty(values.property_id || null, values.tenant_id || null),
    vendorOptions(values.vendor_id || null),
  ]);
  const fields: FieldSpec[] = [
    { name: "property_id", label: "Property", type: "select", required: true, options: properties },
    {
      name: "tenant_id",
      label: "Reported by (tenant)",
      type: "select",
      options: tenants,
      hint: "Current tenants of the selected property are listed first.",
    },
    { name: "title", label: "Title", required: true, wide: true },
    { name: "description", label: "Description", type: "textarea" },
    {
      name: "priority",
      label: "Priority",
      type: "select",
      required: true,
      options: PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] })),
    },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      options: MAINT_STATUSES.map((s) => ({ value: s, label: MAINT_STATUS_LABELS[s] })),
    },
    { name: "vendor_id", label: "Vendor", type: "select", options: vendors },
    { name: "cost", label: "Cost", type: "money" },
    { name: "scheduled_for", label: "Scheduled for", type: "date" },
  ];
  return <EntityForm action={action} fields={fields} values={values} cancelHref={cancelHref} />;
}
