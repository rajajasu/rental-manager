import { Checker, type Values } from "./common";

export function parseTenant(values: Values) {
  const c = new Checker(values);
  const data = {
    full_name: c.text("full_name", "Full name", true),
    phone: c.text("phone", "Phone", true),
    email: c.email("email"),
    emergency_contact: c.text("emergency_contact", "Emergency contact"),
  };
  return { errors: c.errors, data };
}
