import { EntityForm, type FieldSpec } from "@/components/entity-form";
import type { Vendor } from "@/lib/db/vendors";
import type { FormState, Values } from "@/lib/validation/common";

const FIELDS: FieldSpec[] = [
  { name: "name", label: "Name", required: true },
  { name: "trade", label: "Trade", hint: "Plumbing, HVAC, electrical…" },
  { name: "phone", label: "Phone", type: "tel", required: true },
  { name: "email", label: "Email", type: "email" },
  { name: "notes", label: "Notes", type: "textarea" },
];

export function vendorValues(v?: Vendor | null): Values {
  return {
    name: v?.name ?? "",
    trade: v?.trade ?? "",
    phone: v?.phone ?? "",
    email: v?.email ?? "",
    notes: v?.notes ?? "",
  };
}

export function VendorForm({
  action,
  values,
  cancelHref,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  values: Values;
  cancelHref: string;
}) {
  return <EntityForm action={action} fields={FIELDS} values={values} cancelHref={cancelHref} />;
}
