import { describe, expect, it } from "vitest";
import { parseProperty } from "@/lib/validation/properties";
import { parseLease } from "@/lib/validation/leases";
import { parseTenant } from "@/lib/validation/tenants";
import { parseVendor } from "@/lib/validation/vendors";
import { centsToInput } from "@/lib/money";
import { friendlyDbError } from "@/lib/db/errors";

const goodProperty = { name: "Maple", address: "1 St", city: "Cumming", state: "ga", zip: "30040" };

describe("form validation", () => {
  it("accepts a property and normalizes state and money", () => {
    const { errors, data } = parseProperty({ ...goodProperty, market_rent: "$2,100.50" });
    expect(errors).toEqual([]);
    expect(data.state).toBe("GA");
    expect(data.market_rent_cents).toBe(210050);
  });

  it("explains a bad zip in plain English", () => {
    expect(parseProperty({ ...goodProperty, zip: "3004" }).errors).toContain(
      "Zip must be 5 digits, like 30040.",
    );
  });

  it("rejects a bad email and a missing name", () => {
    const { errors } = parseTenant({ full_name: " ", email: "nope" });
    expect(errors).toEqual([
      "Full name is required.",
      "Phone is required.",
      "Email must look like name@example.com.",
    ]);
  });

  it("requires a vendor phone", () => {
    expect(parseVendor({ name: "ABC Plumbing" }).errors).toContain("Phone is required.");
  });

  const lease = {
    property_id: "11111111-0000-4000-8000-000000000001",
    tenant_id: "22222222-0000-4000-8000-000000000001",
    start_date: "2026-12-01",
    end_date: "2027-11-30",
    monthly_rent: "1000",
    rent_due_day: "1",
    grace_days: "5",
    security_deposit: "0",
    status: "pending",
  };

  it("accepts a lease with a blank late fee", () => {
    const { errors, data } = parseLease(lease);
    expect(errors).toEqual([]);
    expect(data.late_fee_cents).toBeNull();
  });

  it("defaults 'bill automatically from' to the start month and reads the billing switch", () => {
    const blank = parseLease(lease);
    expect(blank.data.bill_from_month).toBe("2026-12-01");
    expect(blank.data.auto_billing).toBe(true);
    const set = parseLease({ ...lease, bill_from_month: "2027-02", auto_billing: "off" });
    expect(set.data.bill_from_month).toBe("2027-02-01");
    expect(set.data.auto_billing).toBe(false);
    expect(parseLease({ ...lease, bill_from_month: "2027-13" }).errors).toContain(
      "Bill automatically from must be a valid month.",
    );
  });

  it("rejects end date before start, rent of $0 and due day 29", () => {
    const { errors } = parseLease({ ...lease, end_date: "2026-11-30", monthly_rent: "0", rent_due_day: "29" });
    expect(errors).toContain("End date must be after the start date.");
    expect(errors).toContain("Monthly rent must be more than $0.");
    expect(errors).toContain("Rent due day must be a whole number from 1 to 28.");
  });

  it("formats cents for form fields", () => {
    expect(centsToInput(210000)).toBe("2100.00");
    expect(centsToInput(5)).toBe("0.05");
    expect(centsToInput(null)).toBe("");
  });
});

describe("database error messages", () => {
  it("maps the rules in SPEC §5 to plain English", () => {
    expect(friendlyDbError({ code: "23505", constraint_name: "leases_one_active_per_property" })).toBe(
      "This property already has an active lease. End that lease first.",
    );
    expect(friendlyDbError({ code: "23514", constraint_name: "properties_zip_check" })).toBe(
      "Zip must be 5 digits, like 30040.",
    );
    expect(friendlyDbError({ code: "23514", constraint_name: "leases_check" })).toBe(
      "End date must be after the start date.",
    );
    // ON DELETE RESTRICT reports 23001
    expect(friendlyDbError({ code: "23001" })).toBe(
      "This record has history, so it can't be deleted. Archive it instead.",
    );
  });
});
