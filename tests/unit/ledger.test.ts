import { describe, expect, it } from "vitest";
import { buildLedger, oldestUnpaid, type LedgerCharge, type LedgerPayment } from "@/lib/ledger";
import { dollarsInWords } from "@/lib/words";

const t = (s: string) => new Date(s);
const charge = (o: Partial<LedgerCharge> & { id: string }): LedgerCharge => ({
  type: "rent",
  amount_cents: 245000,
  due_date: "2026-11-01",
  period: "2026-11",
  description: null,
  voided_at: null,
  void_reason: null,
  created_at: t("2026-11-01T10:00:00Z"),
  ...o,
});
const payment = (o: Partial<LedgerPayment> & { id: string }): LedgerPayment => ({
  charge_id: null,
  amount_cents: 100000,
  paid_on: "2026-11-01",
  method: "bank_transfer",
  reference: "Zelle conf TEST123",
  note: null,
  voided_at: null,
  void_reason: null,
  created_at: t("2026-11-01T11:00:00Z"),
  ...o,
});
const TODAY = "2026-11-22";

describe("lease ledger", () => {
  it("matches Riley's sample ledger", () => {
    const l = buildLedger([charge({ id: "c1" })], [payment({ id: "p1" })], TODAY);
    expect(l.rows.map((r) => [r.description, r.balanceCents])).toEqual([
      ["Rent – November 2026", 245000],
      ["Payment – Bank transfer (Zelle conf TEST123)", 145000],
    ]);
    expect(l.balanceCents).toBe(145000);
    expect(l.rows[0].status).toEqual({ label: "Part paid", leftCents: 145000 });
  });

  it("puts charges before payments on the same date", () => {
    const l = buildLedger(
      [charge({ id: "c1", created_at: t("2026-11-01T12:00:00Z") })],
      [payment({ id: "p1", created_at: t("2026-11-01T09:00:00Z") })],
      TODAY,
    );
    expect(l.rows.map((r) => r.kind)).toEqual(["charge", "payment"]);
  });

  it("skips voided rows in the balance and keeps them visible", () => {
    const l = buildLedger(
      [charge({ id: "c1" })],
      [payment({ id: "p1", amount_cents: 245000 }), payment({ id: "p2", voided_at: t("2026-11-25T12:00:00Z"), void_reason: "Entered twice" })],
      TODAY,
    );
    expect(l.balanceCents).toBe(0);
    const voided = l.rows.find((r) => r.id === "p2")!;
    expect(voided.voided).toBe(true);
    expect(voided.balanceCents).toBeNull();
    expect(voided.voidReason).toBe("Entered twice");
    expect(l.rows[0].status?.label).toBe("Paid");
  });

  it("applies payments to the oldest charge first and labels upcoming charges", () => {
    const l = buildLedger(
      [
        charge({ id: "oct", due_date: "2026-10-01", period: "2026-10", amount_cents: 100000 }),
        charge({ id: "nov", amount_cents: 100000 }),
        charge({ id: "dec", due_date: "2026-12-01", period: "2026-12", amount_cents: 100000 }),
      ],
      [payment({ id: "p", amount_cents: 150000, paid_on: "2026-11-02" })],
      TODAY,
    );
    const status = Object.fromEntries(l.rows.filter((r) => r.kind === "charge").map((r) => [r.id, r.status]));
    expect(status.oct).toEqual({ label: "Paid", leftCents: 0 });
    expect(status.nov).toEqual({ label: "Part paid", leftCents: 50000 });
    expect(status.dec).toEqual({ label: "Upcoming", leftCents: 100000 });
  });

  it("shows a credit as a negative balance", () => {
    const l = buildLedger([charge({ id: "c1" })], [payment({ id: "p1", amount_cents: 250000 })], TODAY);
    expect(l.balanceCents).toBe(-5000);
  });

  it("finds the oldest unpaid charge", () => {
    const o = oldestUnpaid(
      [charge({ id: "oct", due_date: "2026-10-01", period: "2026-10" }), charge({ id: "nov" })],
      [],
      TODAY,
    );
    expect(o).toEqual({ date: "2026-10-01", id: "oct" });
  });
});

describe("amount in words", () => {
  it("writes receipt amounts", () => {
    expect(dollarsInWords(210000)).toBe("Two thousand one hundred and 00/100 dollars");
    expect(dollarsInWords(145050)).toBe("One thousand four hundred fifty and 50/100 dollars");
    expect(dollarsInWords(2500)).toBe("Twenty-five and 00/100 dollars");
    expect(dollarsInWords(5)).toBe("Zero and 05/100 dollars");
  });
});
