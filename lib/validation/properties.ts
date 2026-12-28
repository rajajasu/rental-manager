import { Checker, type Values } from "./common";

export function parseProperty(values: Values) {
  const c = new Checker(values);
  const data = {
    name: c.text("name", "Name", true),
    address: c.text("address", "Address", true),
    city: c.text("city", "City", true),
    state: c.state("state"),
    zip: c.zip("zip"),
    purchase_date: c.date("purchase_date", "Purchase date"),
    purchase_price_cents: c.dollars("purchase_price", "Purchase price"),
    market_rent_cents: c.dollars("market_rent", "Market rent"),
    tax_due_date: c.date("tax_due_date", "Property tax due date"),
    insurance_due_date: c.date("insurance_due_date", "Insurance due date"),
    insurance_policy_no: c.text("insurance_policy_no", "Insurance policy no."),
    notes: c.text("notes", "Notes"),
  };
  return { errors: c.errors, data };
}
