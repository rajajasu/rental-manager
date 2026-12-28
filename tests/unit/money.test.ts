import { describe, expect, it } from "vitest";
import { dollarsToCents, formatCents, sumCents } from "@/lib/money";

describe("dollarsToCents", () => {
  it.each([
    ["1,234.56", 123456],
    ["$1234.5", 123450],
    ["0.01", 1],
    ["2100", 210000],
    [" 75.00 ", 7500],
    [19.99, 1999],
    ["-5.25", -525],
  ])("%s → %i", (input, cents) => {
    expect(dollarsToCents(input)).toBe(cents);
  });

  it("avoids floating-point drift (0.1 + 0.2)", () => {
    expect(dollarsToCents("0.10") + dollarsToCents("0.20")).toBe(30);
  });

  it.each(["", "abc", "1.234", "1..2", "$", "12,34.5.6"])("rejects %j", (bad) => {
    expect(() => dollarsToCents(bad)).toThrow();
  });
});

describe("formatCents", () => {
  it("formats as US dollars", () => {
    expect(formatCents(123456)).toBe("$1,234.56");
    expect(formatCents(0)).toBe("$0.00");
    expect(formatCents(5)).toBe("$0.05");
  });

  it("rejects non-integer cents", () => {
    expect(() => formatCents(1.5)).toThrow();
  });
});

describe("sumCents", () => {
  it("adds exactly", () => {
    expect(sumCents([210000, 7500, -210000])).toBe(7500);
  });
});
