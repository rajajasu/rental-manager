import { EntityForm, type FieldSpec } from "@/components/entity-form";
import type { Property } from "@/lib/db/properties";
import { centsToInput } from "@/lib/money";
import type { FormState, Values } from "@/lib/validation/common";

const FIELDS: FieldSpec[] = [
  { name: "name", label: "Name", required: true, placeholder: "Maple Ridge House" },
  { name: "address", label: "Address", required: true },
  { name: "city", label: "City", required: true },
  { name: "state", label: "State", required: true, hint: "2 letters" },
  { name: "zip", label: "Zip", required: true, hint: "12345 or 12345-6789" },
  { name: "purchase_date", label: "Purchase date", type: "date" },
  { name: "purchase_price", label: "Purchase price", type: "money" },
  { name: "market_rent", label: "Market rent", type: "money" },
  { name: "tax_due_date", label: "Property tax due date", type: "date" },
  { name: "insurance_due_date", label: "Insurance due date", type: "date" },
  { name: "insurance_policy_no", label: "Insurance policy no." },
  { name: "notes", label: "Notes", type: "textarea" },
];

export function propertyValues(p?: Property | null): Values {
  return {
    name: p?.name ?? "",
    address: p?.address ?? "",
    city: p?.city ?? "",
    state: p?.state ?? "GA",
    zip: p?.zip ?? "",
    purchase_date: p?.purchase_date ?? "",
    purchase_price: centsToInput(p?.purchase_price_cents),
    market_rent: centsToInput(p?.market_rent_cents),
    tax_due_date: p?.tax_due_date ?? "",
    insurance_due_date: p?.insurance_due_date ?? "",
    insurance_policy_no: p?.insurance_policy_no ?? "",
    notes: p?.notes ?? "",
  };
}

export function PropertyForm({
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
