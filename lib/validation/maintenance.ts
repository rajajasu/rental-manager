import { Checker, type Values } from "./common";

export const PRIORITIES = ["low", "medium", "high", "emergency"] as const;
export const MAINT_STATUSES = ["open", "in_progress", "done"] as const;
export type Priority = (typeof PRIORITIES)[number];
export type MaintStatus = (typeof MAINT_STATUSES)[number];

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  emergency: "Emergency",
};
export const MAINT_STATUS_LABELS: Record<MaintStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  done: "Done",
};

export function parseMaintenance(values: Values) {
  const c = new Checker(values);
  const data = {
    property_id: c.id("property_id", "Property", true),
    tenant_id: c.id("tenant_id", "Reported by"),
    title: c.text("title", "Title", true),
    description: c.text("description", "Description"),
    priority: c.choice("priority", "Priority", PRIORITIES),
    status: c.choice("status", "Status", MAINT_STATUSES),
    vendor_id: c.id("vendor_id", "Vendor"),
    cost_cents: c.dollars("cost", "Cost"),
    scheduled_for: c.date("scheduled_for", "Scheduled for"),
  };
  return { errors: c.errors, data };
}
