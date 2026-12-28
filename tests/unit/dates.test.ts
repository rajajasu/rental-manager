import { describe, expect, it } from "vitest";
import { addDays, daysBetween, formatDate, isValidDate, monthRange, todayGA } from "@/lib/dates";

describe("dates", () => {
  it("uses Georgia time for today", () => {
    // 02:00 UTC on Nov 23 is still the evening of Nov 22 in Georgia.
    expect(todayGA(new Date("2026-11-23T02:00:00Z"))).toBe("2026-11-22");
    expect(todayGA(new Date("2026-07-01T12:00:00Z"))).toBe("2026-07-01");
  });

  it("does date math without time-zone drift", () => {
    expect(addDays("2026-11-22", 45)).toBe("2027-01-06");
    expect(daysBetween("2026-11-22", "2026-12-15")).toBe(23);
    expect(daysBetween("2026-03-01", "2026-02-01")).toBe(-28);
  });

  it("finds month boundaries, including December", () => {
    expect(monthRange("2026-12-15")).toEqual({ start: "2026-12-01", next: "2027-01-01" });
  });

  it("rejects impossible dates", () => {
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-2-3")).toBe(false);
    expect(isValidDate("2026-02-28")).toBe(true);
  });

  it("formats for display", () => {
    expect(formatDate("2027-01-06")).toBe("Jan 6, 2027");
    expect(formatDate(null)).toBe("—");
  });
});
