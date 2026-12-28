// Phase 1 "done when" (b): charges and payments cannot be deleted; voids are
// audited and frozen; rent can't be charged twice for one month; balances add up.
// Each test runs in a transaction that is rolled back, so the seed data stays intact.
import { afterAll, describe, expect, it } from "vitest";
import { appSql, adminSql, SEED } from "./helpers";

const app = appSql();
const admin = adminSql();
afterAll(async () => {
  await app.end();
  await admin.end();
});

/** Runs fn in a transaction and always rolls back. Returns fn's result or throws its error. */
async function inRollback<T>(sql: ReturnType<typeof appSql>, fn: (tx: any) => Promise<T>) {
  const marker = new Error("rollback");
  let result: T | undefined;
  let failure: unknown;
  await sql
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

describe("delete guards", () => {
  it.each([
    ["charges", SEED.charge1],
    ["payments", SEED.payment1],
    ["leases", SEED.lease1],
  ])("app role cannot delete from %s", async (table, id) => {
    await expect(
      inRollback(app, (tx) => tx`delete from ${tx(table)} where id = ${id}`),
    ).rejects.toThrow();
  });

  it("even the admin connection cannot delete a payment (trigger)", async () => {
    await expect(
      inRollback(admin, (tx) => tx`delete from payments where id = ${SEED.payment1}`),
    ).rejects.toThrow(/cannot be deleted/);
  });

  it("a property with leases cannot be deleted (archive instead)", async () => {
    await expect(
      inRollback(app, (tx) => tx`delete from properties where id = ${SEED.property1}`),
    ).rejects.toMatchObject({ code: "23503" });
  });

  it("a property with no history can be deleted", async () => {
    await inRollback(app, async (tx) => {
      const [p] = await tx`
        insert into properties (name, address, city, zip)
        values ('Typo', '1 Test St', 'Cumming', '30040') returning id`;
      const res = await tx`delete from properties where id = ${p.id}`;
      expect(res.count).toBe(1);
    });
  });

  it("app role cannot write to audit_log directly", async () => {
    await expect(
      inRollback(
        app,
        (tx) => tx`insert into audit_log (table_name, row_id, action)
                   values ('x', ${SEED.charge1}, 'insert')`,
      ),
    ).rejects.toThrow();
  });
});

describe("voids and audit trail", () => {
  it("voiding a payment writes a 'void' audit row", async () => {
    await inRollback(app, async (tx) => {
      await tx`update payments set voided_at = now(), void_reason = 'bounced check'
               where id = ${SEED.payment1}`;
      const rows = await tx`select action from audit_log
                            where row_id = ${SEED.payment1} order by id desc limit 1`;
      expect(rows[0].action).toBe("void");
    });
  });

  it("a voided payment cannot be edited or un-voided", async () => {
    await expect(
      inRollback(app, async (tx) => {
        await tx`update payments set voided_at = now(), void_reason = 'error'
                 where id = ${SEED.payment1}`;
        await tx`update payments set voided_at = null, void_reason = null
                 where id = ${SEED.payment1}`;
      }),
    ).rejects.toThrow(/cannot be changed/);
  });

  it("voiding requires a reason", async () => {
    await expect(
      inRollback(app, (tx) => tx`update payments set voided_at = now() where id = ${SEED.payment1}`),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("charge rules", () => {
  it("cannot add a second rent charge for the same lease and month", async () => {
    await expect(
      inRollback(
        app,
        (tx) => tx`insert into charges (lease_id, type, amount_cents, due_date, period)
                   select lease_id, 'rent', amount_cents, due_date, period
                   from charges where id = ${SEED.charge1}`,
      ),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("can re-charge rent for a month after the first charge is voided", async () => {
    await inRollback(app, async (tx) => {
      await tx`update charges set voided_at = now(), void_reason = 'wrong amount'
               where id = ${SEED.charge1}`;
      const res = await tx`insert into charges (lease_id, type, amount_cents, due_date, period)
                           select lease_id, 'rent', 200000, due_date, period
                           from charges where id = ${SEED.charge1}`;
      expect(res.count).toBe(1);
    });
  });

  it("a payment cannot point at a charge on a different lease", async () => {
    await expect(
      inRollback(
        app,
        (tx) => tx`insert into payments (lease_id, charge_id, amount_cents, paid_on, method)
                   values (${SEED.lease1}, ${SEED.charge2}, 100, current_date, 'cash')`,
      ),
    ).rejects.toMatchObject({ code: "23503" });
  });
});

describe("lease_balances", () => {
  it("matches the seed data", async () => {
    const rows = await app`select lease_id, balance_cents from lease_balances
                           where lease_id in ${app([SEED.lease1, SEED.lease2, SEED.lease3])}`;
    const byId = Object.fromEntries(rows.map((r) => [r.lease_id, r.balance_cents]));
    expect(byId[SEED.lease1]).toBe(0);
    expect(byId[SEED.lease2]).toBe(145000);
    expect(byId[SEED.lease3]).toBe(195000);
  });

  it("charges 1,500 + late fee 75 − payment 1,500 − voided payment 75 = 75", async () => {
    await inRollback(app, async (tx) => {
      const [l] = await tx`
        insert into leases (property_id, tenant_id, start_date, end_date,
                            monthly_rent_cents, late_fee_cents, status)
        values (${SEED.property1}, ${SEED.tenant1}, '2030-01-01', '2030-12-31',
                150000, 7500, 'pending')
        returning id`;
      await tx`insert into charges (lease_id, type, amount_cents, due_date, period) values
               (${l.id}, 'rent', 150000, '2030-01-01', '2030-01'),
               (${l.id}, 'late_fee', 7500, '2030-01-07', '2030-01')`;
      await tx`insert into payments (lease_id, amount_cents, paid_on, method) values
               (${l.id}, 150000, '2030-01-02', 'check')`;
      const [v] = await tx`insert into payments (lease_id, amount_cents, paid_on, method)
                           values (${l.id}, 7500, '2030-01-08', 'cash') returning id`;
      await tx`update payments set voided_at = now(), void_reason = 'entered twice'
               where id = ${v.id}`;
      const [b] = await tx`select balance_cents from lease_balances where lease_id = ${l.id}`;
      expect(b.balance_cents).toBe(7500);
    });
  });
});
