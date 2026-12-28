import { describe, expect, it } from "vitest";
import { activationWarning, billingStatus, formatMonthList, monthsToBill, type RunSummary } from "@/lib/billing";

const lease = { start_date: "2026-09-01", end_date: "2027-08-31", bill_from_month: null as string | null };

describe("months to bill", () => {
  it("lists every missing month from the start month to the current month", () => {
    expect(monthsToBill(lease, "2026-11-23", [])).toEqual(["2026-09", "2026-10", "2026-11"]);
  });

  it("skips months that already have rent, voided or not", () => {
    expect(monthsToBill(lease, "2026-11-23", ["2026-10"])).toEqual(["2026-09", "2026-11"]);
  });

  it("starts at 'bill from' and never before the lease starts or after it ends", () => {
    expect(monthsToBill({ ...lease, bill_from_month: "2026-11-01" }, "2026-11-23", [])).toEqual(["2026-11"]);
    expect(monthsToBill({ ...lease, bill_from_month: "2026-01-01" }, "2026-10-05", [])).toEqual(["2026-09", "2026-10"]);
    expect(monthsToBill({ ...lease, end_date: "2026-10-15" }, "2026-12-01", [])).toEqual(["2026-09", "2026-10"]);
  });
});

describe("month lists and the activation warning", () => {
  it("writes month lists the way the spec words them", () => {
    expect(formatMonthList(["2026-09", "2026-10", "2026-11"])).toBe("Sep, Oct and Nov 2026");
    expect(formatMonthList(["2026-12", "2027-01"])).toBe("Dec 2026 and Jan 2027");
    expect(formatMonthList(["2026-11"])).toBe("Nov 2026");
  });

  it("warns only when billing would start in a past month", () => {
    const l = { ...lease, auto_billing: true };
    expect(activationWarning(l, "2026-11-23", [])).toContain("create rent for Sep, Oct and Nov 2026 on the next run");
    expect(activationWarning({ ...l, bill_from_month: "2026-11-01" }, "2026-11-23", [])).toBeNull();
    expect(activationWarning({ ...l, auto_billing: false }, "2026-11-23", [])).toBeNull();
  });
});

describe("billing status line", () => {
  const run = (o: Partial<RunSummary> = {}): RunSummary => ({
    status: "success",
    started_at: new Date("2026-11-23T11:00:00Z"), // 6:00 am in Georgia
    trigger: "schedule",
    rent_count: 3,
    late_fee_count: 1,
    error: null,
    ...o,
  });

  it("shows the last run", () => {
    const s = billingStatus(run(), run().started_at, "2026-11-23");
    expect(s).toEqual({ tone: "ok", text: "Last run: today 6:00 am · 3 rent charges, 1 late fee · Success" });
  });

  it("goes red when the last success is more than 2 days old", () => {
    const old = new Date("2026-11-20T11:00:00Z");
    expect(billingStatus(run({ started_at: old }), old, "2026-11-22").tone).toBe("ok");
    expect(billingStatus(run({ started_at: old }), old, "2026-11-23")).toEqual({
      tone: "bad",
      text: "Billing hasn't run since Nov 20, 2026.",
    });
  });

  it("warns about a failed run and about no runs at all", () => {
    expect(billingStatus(run({ status: "failed", error: "boom" }), null, "2026-11-23")).toMatchObject({ tone: "bad" });
    expect(billingStatus(null, null, "2026-11-23").tone).toBe("warn");
  });
});
