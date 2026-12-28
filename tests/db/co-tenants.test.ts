// Co-tenants: one primary tenant (leases.tenant_id) plus extra tenants in lease_tenants.
// Runs in a transaction that is rolled back, so the real data stays as it was.
import { afterAll, describe, expect, it } from "vitest";
import { adminSql, SEED } from "./helpers";

const admin = adminSql();
afterAll(() => admin.end());

const marker = new Error("rollback");
async function inRollback(fn: (tx: Parameters<Parameters<typeof admin.begin>[1]>[0]) => Promise<void>) {
  await admin
    .begin(async (tx) => {
      await fn(tx);
      throw marker;
    })
    .catch((e) => {
      if (e !== marker) throw e;
    });
}

describe("co-tenants", () => {
  it("allows extra tenants, but not the primary again or the same tenant twice", async () => {
    await inRollback(async (tx) => {
      const [other] = await tx`insert into tenants (full_name) values ('Co Tenant') returning id`;
      await tx`insert into lease_tenants (lease_id, tenant_id) values (${SEED.lease1}, ${other.id})`;
      const rows = await tx`select 1 from lease_tenants where lease_id = ${SEED.lease1}`;
      expect(rows).toHaveLength(1);

      await expect(
        tx.savepoint((s) => s`insert into lease_tenants (lease_id, tenant_id) values (${SEED.lease1}, ${other.id})`),
      ).rejects.toThrow();
      await expect(
        tx.savepoint((s) => s`insert into lease_tenants (lease_id, tenant_id) values (${SEED.lease1}, ${SEED.tenant1})`),
      ).rejects.toThrow(/primary tenant is already/);
      await expect(
        tx.savepoint((s) => s`update leases set tenant_id = ${other.id} where id = ${SEED.lease1}`),
      ).rejects.toThrow(/already a co-tenant/);
    });
  });

  it("keeps a tenant with lease history from being deleted", async () => {
    await inRollback(async (tx) => {
      const [other] = await tx`insert into tenants (full_name) values ('Co Tenant') returning id`;
      await tx`insert into lease_tenants (lease_id, tenant_id) values (${SEED.lease1}, ${other.id})`;
      await expect(tx.savepoint((s) => s`delete from tenants where id = ${other.id}`)).rejects.toThrow();
    });
  });

  it("puts a tenant on only one active lease at a time", async () => {
    await inRollback(async (tx) => {
      const prop = async (n: string) =>
        (await tx`insert into properties (name, address, city, zip) values (${n}, '1 St', 'Cumming', '30040') returning id`)[0].id;
      const tenant = async (n: string) => (await tx`insert into tenants (full_name) values (${n}) returning id`)[0].id;
      const lease = async (p: string, t: string, status: string) =>
        (await tx`insert into leases (property_id, tenant_id, start_date, end_date, monthly_rent_cents, status)
                  values (${p}, ${t}, '2026-01-01', '2027-01-01', 100000, ${status}) returning id`)[0].id;
      const [pa, pb, a, b] = [await prop("One"), await prop("Two"), await tenant("Alex"), await tenant("Blake")];

      await lease(pa, a, "active");
      // Blake's lease at Two starts pending; Alex can be listed there, but not once it is active.
      const second = await lease(pb, b, "pending");
      await tx`insert into lease_tenants (lease_id, tenant_id) values (${second}, ${a})`;
      await expect(
        tx.savepoint((s) => s`update leases set status = 'active' where id = ${second}`),
      ).rejects.toThrow(/Alex is already on an active lease at One/);
      await tx`delete from lease_tenants where lease_id = ${second}`;
      await tx`update leases set status = 'active' where id = ${second}`;

      await expect(
        tx.savepoint((s) => s`insert into lease_tenants (lease_id, tenant_id) values (${second}, ${a})`),
      ).rejects.toThrow(/Alex is already on an active lease at One/);
      const pc = await prop("Three");
      await expect(tx.savepoint(() => lease(pc, a, "active"))).rejects.toThrow(/already on an active lease/);
      await expect(
        tx.savepoint((s) => s`update leases set tenant_id = ${a} where id = ${second}`),
      ).rejects.toThrow(/already on an active lease/);

      // Once the first lease has ended, Alex is free again.
      await tx`update leases set status = 'ended' where property_id = ${pa}`;
      await tx`insert into lease_tenants (lease_id, tenant_id) values (${second}, ${a})`;
    });
  });
});
