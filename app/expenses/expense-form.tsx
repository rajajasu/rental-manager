import { EntityForm, type FieldSpec } from "@/components/entity-form";
import type { Expense } from "@/lib/db/expenses";
import { propertyOptions, vendorOptions } from "@/lib/db/lookups";
import { todayGA } from "@/lib/dates";
import { centsToInput } from "@/lib/money";
import type { FormState, Values } from "@/lib/validation/common";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/validation/expenses";

export function expenseValues(e?: Expense | null, defaults: Partial<Values> = {}): Values {
  return {
    property_id: e?.property_id ?? defaults.property_id ?? "",
    spent_on: e?.spent_on ?? todayGA(),
    category: e?.category ?? defaults.category ?? "",
    amount: e ? centsToInput(e.amount_cents) : (defaults.amount ?? ""),
    vendor_id: e?.vendor_id ?? defaults.vendor_id ?? "",
    note: e?.note ?? defaults.note ?? "",
  };
}

export async function ExpenseForm({
  action,
  values,
  cancelHref,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  values: Values;
  cancelHref: string;
}) {
  const [properties, vendors] = await Promise.all([
    propertyOptions(values.property_id || null),
    vendorOptions(values.vendor_id || null),
  ]);
  const fields: FieldSpec[] = [
    { name: "property_id", label: "Property", type: "select", required: true, options: properties },
    { name: "spent_on", label: "Date", type: "date", required: true },
    {
      name: "category",
      label: "Category",
      type: "select",
      required: true,
      options: CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] })),
    },
    { name: "amount", label: "Amount", type: "money", required: true },
    { name: "vendor_id", label: "Vendor", type: "select", options: vendors },
    { name: "note", label: "Note", type: "textarea" },
  ];
  return (
    <EntityForm
      action={action}
      fields={fields}
      values={values}
      cancelHref={cancelHref}
      notice="Edits to an expense are recorded in the audit log."
    />
  );
}
