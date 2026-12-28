// Phase 4 Part A: automatic rent and late fees (PHASE4_SPEC §7 and §9).
// The sample leases are built inside each test with fixed 2026 dates, then rolled back,
// so the real data is never touched and the results don't depend on today's date.
import { afterAll, describe, expect, it } from "vitest";
import type { TransactionSql } from "postgres";
import { adminSql } from "./helpers";

const admin = adminSql();
afterAll(() => admin.end());

type Tx = TransactionSql;

async function inRollback<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const marker = new Error("rollback");
  let result: T | undefined;
  let failure: unknown;
  await admin
    .begin(async (tx) => {
      try {
        result = await fn(tx);
      } catch (e) {
        failure = e;
      }
      throw marker;
    })
    .catch((e) => {
      if (e !== marker) throw e;
    });
  if (failure) throw failure;
  return result as T;
}

const ids = { jordan: "", riley: "", morgan: "" };

/** PHASE4_SPEC §7: three leases, November rent charged, Jordan and Riley partly paid. */
async function arrange(tx: Tx, opts: { lateFees: boolean }) {
  await tx`update settings set auto_late_fees_enabled = ${opts.lateFees}, auto_rent_enabled = true,
           prorate_partial_months = true, late_fee_min_unpaid_cents = 0`;
  const lease = async (name: string, rent: number, grace: number, fee: number | null, start: string, end: string) => {
    const [p] = await tx`insert into properties (name, address, city, zip) values (${"T " + name}, '1 Test St', 'Cumming', '30040') returning id`;
    const [t] = await tx`insert into tenants (full_name) values (${name}) returning id`;
    const [l] = await tx`
      insert into leases (property_id, tenant_id, start_date, end_date, monthly_rent_cents, rent_due_day,
                          grace_days, late_fee_cents, status, bill_from_month)
      values (${p.id}, ${t.id}, ${start}, ${end}, ${rent}, 1, ${grace}, ${fee}, 'active', '2026-11-01')
      returning id`;
    await tx`insert into charges (lease_id, type, amount_cents, due_date, period)
             values (${l.id}, 'rent', ${rent}, '2026-11-01', '2026-11')`;
    return l.id as string;
  };
  ids.jordan = await lease("Jordan", 210000, 5, 7500, "2026-01-06", "2027-01-06");
  ids.riley = await lease("Riley", 245000, 5, 10000, "2026-07-01", "2027-06-30");
  ids.morgan = await lease("Morgan", 195000, 3, null, "2026-09-01", "2027-08-31");
  await tx`insert into payments (lease_id, amount_cents, paid_on, method)
           values (${ids.jordan}, 210000, '2026-11-01', 'check'), (${ids.riley}, 100000, '2026-11-01', 'bank_transfer')`;
}

async function preview(tx: Tx, date: string) {
  const rows = await tx<{ lease_id: string; type: string; period: string; due_date: string; amount_cents: number; description: string }[]>`
    select lease_id, type, period, due_date::text, amount_cents, description from preview_billing(${date}::date)`;
  const mine = Object.values(ids);
  return rows.filter((r) => mine.includes(r.lease_id));
}
const who = (id: string) => Object.entries(ids).find(([, v]) => v === id)![0];

describe("preview_billing on the sample data", () => {
  it("Nov 23: only Riley's $100 late fee, and nothing when late fees are off", async () => {
    await inRollback(async (tx) => {
      await arrange(tx, { lateFees: true });
      const rows = await preview(tx, "2026-11-23");
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ lease_id: ids.riley, type: "late_fee", amount_cents: 10000, due_date: "2026-11-07" });
      await tx`update settings set auto_late_fees_enabled = false`;
      expect(await preview(tx, "2026-11-23")).toEqual([]);
    });
  });

  it("Dec 1: December rent for all three, plus Riley's missing November late fee", async () => {
    await inRollback(async (tx) => {
      await arrange(tx, { lateFees: true });
      const rows = await preview(tx, "2026-12-01");
      const rent = rows.filter((r) => r.type === "rent");
      expect(rent.map((r) => [who(r.lease_id), r.amount_cents])).toEqual(
        expect.arrayContaining([["jordan", 210000], ["riley", 245000], ["morgan", 195000]]),
      );
      expect(rent.reduce((t, r) => t + r.amount_cents, 0)).toBe(650000);
      expect(rows.filter((r) => r.type === "late_fee").map((r) => [who(r.lease_id), r.period])).toEqual([["riley", "2026-11"]]);
    });
  });

  it("Dec 7: December late fees for Jordan and Riley, none for Morgan", async () => {
    await inRollback(async (tx) => {
      await arrange(tx, { lateFees: true });
      const fees = (await preview(tx, "2026-12-07")).filter((r) => r.type === "late_fee" && r.period === "2026-12");
      expect(fees.map((r) => [who(r.lease_id), r.amount_cents, r.due_date]).sort()).toEqual([
        ["jordan", 7500, "2026-12-07"],
        ["riley", 10000, "2026-12-07"],
      ]);
    });
  });

  it("Jan 1: Jordan's last month is prorated 6/31, Feb 1: his lease has ended", async () => {
    await inRollback(async (tx) => {
      await arrange(tx, { lateFees: false });
      const jan = (await preview(tx, "2027-01-01")).filter((r) => r.type === "rent" && r.period === "2027-01");
      expect(jan.map((r) => [who(r.lease_id), r.amount_cents]).sort()).toEqual([
        ["jordan", 40645],
        ["morgan", 195000],
        ["riley", 245000],
      ]);
      expect(jan.find((r) => r.lease_id === ids.jordan)!.description).toBe("Rent – January 2027 (prorated 6/31 days)");
      const feb = (await preview(tx, "2027-02-01")).filter((r) => r.period === "2027-02");
      expect(feb.map((r) => who(r.lease_id)).sort()).toEqual(["morgan", "riley"]);
    });
  });

  it("never lists a voided charge again, and honours the minimum unpaid amount", async () => {
    await inRollback(async (tx) => {
      await arrange(tx, { lateFees: true });
      await tx`insert into charges (lease_id, type, amount_cents, due_date, period, voided_at, void_reason)
               values (${ids.riley}, 'late_fee', 10000, '2026-11-07', '2026-11', now(), 'Waived')`;
      expect(await preview(tx, "2026-11-23")).toEqual([]);
    });
    await inRollback(async (tx) => {
      await arrange(tx, { lateFees: true });
      await tx`update settings set late_fee_min_unpaid_cents = 150000`; // Riley owes $1,450.00
      expect(await preview(tx, "2026-11-23")).toEqual([]);
    });
  });
});

describe("run_billing", () => {
  const today = async (tx: Tx) =>
    (await tx<{ d: string }[]>`select ((now() at time zone 'America/New_York')::date)::text as d`)[0].d;

  it("creates each month's rent once, never re-creates a voided one, and keeps balances in step", async () => {
    await inRollback(async (tx) => {
      await tx`update settings set auto_rent_enabled = true, auto_late_fees_enabled = false`;
      const d = await today(tx);
      const [p] = await tx`insert into properties (name, address, city, zip) values ('T Run', '1 Test St', 'Cumming', '30040') returning id`;
      const [t] = await tx`insert into tenants (full_name) values ('Run Tester') returning id`;
      const [l] = await tx`
        insert into leases (property_id, tenant_id, start_date, end_date, monthly_rent_cents, status, bill_from_month)
        values (${p.id}, ${t.id}, ${d}::date - 400, ${d}::date + 400, 150000, 'active', month_start(${d}::date))
        returning id`;

      const [first] = await tx`select * from run_billing(null, 'manual')`;
      expect(first.status).toBe("success");
      const live = () => tx`select id, source, billing_run_id from charges where lease_id = ${l.id} and voided_at is null`;
      expect(await live()).toHaveLength(1);
      expect((await live())[0]).toMatchObject({ source: "auto", billing_run_id: first.id });

      const [second] = await tx`select * from run_billing(null, 'manual')`;
      expect(second.rent_count + second.late_fee_count).toBe(0);
      expect(await live()).toHaveLength(1);

      await tx`update charges set voided_at = now(), void_reason = 'Waived' where lease_id = ${l.id}`;
      const [third] = await tx`select * from run_billing(null, 'manual')`;
      expect(third.rent_count).toBe(0);
      expect(await live()).toHaveLength(0);

      const [bal] = await tx`select balance_cents from lease_balances where lease_id = ${l.id}`;
      expect(bal.balance_cents).toBe(0);
    });
  });

  it("refuses a future date and refuses automatic charges made any other way", async () => {
    await inRollback(async (tx) => {
      await expect(tx.savepoint((s) => s`select * from run_billing(current_date + 40, 'manual')`)).rejects.toThrow(/future date/);
      const [l] = await tx`select id from leases limit 1`;
      const [run] = await tx`insert into billing_runs (run_date, trigger, status) values (current_date, 'manual', 'success') returning id`;
      await expect(
        tx.savepoint(
          (s) => s`insert into charges (lease_id, type, amount_cents, due_date, period, source, billing_run_id)
                   values (${l.id}, 'other', 100, current_date, null, 'auto', ${run.id})`,
        ),
      ).rejects.toThrow(/only be created by run_billing/);
    });
  });
});
