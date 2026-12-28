import { EntityForm, type FieldSpec } from "@/components/entity-form";
import type { Tenant } from "@/lib/db/tenants";
import type { FormState, Values } from "@/lib/validation/common";

const FIELDS: FieldSpec[] = [
  { name: "full_name", label: "Full name", required: true },
  { name: "phone", label: "Phone", type: "tel", required: true },
  { name: "email", label: "Email", type: "email" },
  { name: "emergency_contact", label: "Emergency contact", hint: "Name and phone, free text" },
];

export function tenantValues(t?: Tenant | null, currentProperty?: string | null): Values {
  return {
    full_name: t?.full_name ?? "",
    phone: t?.phone ?? "",
    email: t?.email ?? "",
    emergency_contact: t?.emergency_contact ?? "",
    ...(currentProperty !== undefined ? { current_property: currentProperty ?? "No active lease" } : {}),
  };
}

export function TenantForm({
  action,
  values,
  cancelHref,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  values: Values;
  cancelHref: string;
}) {
  // Only the edit screen passes a current property.
  const fields: FieldSpec[] =
    "current_property" in values
      ? [...FIELDS, { name: "current_property", label: "Current property", readOnly: true, hint: "Set by the tenant's active lease." }]
      : FIELDS;
  return <EntityForm action={action} fields={fields} values={values} cancelHref={cancelHref} />;
}
