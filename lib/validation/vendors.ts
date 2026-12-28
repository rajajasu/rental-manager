import { Checker, type Values } from "./common";

export function parseVendor(values: Values) {
  const c = new Checker(values);
  const data = {
    name: c.text("name", "Name", true),
    trade: c.text("trade", "Trade"),
    phone: c.text("phone", "Phone", true),
    email: c.email("email"),
    notes: c.text("notes", "Notes"),
  };
  return { errors: c.errors, data };
}
