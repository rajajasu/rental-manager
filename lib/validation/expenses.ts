import { Checker, type Values } from "./common";

export const CATEGORIES = [
  "repairs",
  "taxes",
  "insurance",
  "utilities",
  "mortgage",
  "management",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  repairs: "Repairs",
  taxes: "Taxes",
  insurance: "Insurance",
  utilities: "Utilities",
  mortgage: "Mortgage",
  management: "Management",
  other: "Other",
};

export function parseExpense(values: Values) {
  const c = new Checker(values);
  const data = {
    property_id: c.id("property_id", "Property", true),
    spent_on: c.date("spent_on", "Date", true),
    category: c.choice("category", "Category", CATEGORIES),
    amount_cents: c.dollars("amount", "Amount", { required: true, positive: true }),
    vendor_id: c.id("vendor_id", "Vendor"),
    note: c.text("note", "Note"),
  };
  return { errors: c.errors, data };
}
