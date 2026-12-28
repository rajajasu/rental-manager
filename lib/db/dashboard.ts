// Dashboard numbers (PHASE2_SPEC §5). Voided charges/payments/expenses are
// ignored and archived properties are excluded everywhere.
import "server-only";
import { sql } from "./client";
import { addDays, monthRange, periodOf, yearOf, yearRange } from "@/lib/dates";

export type ComingUp = {
  kind: "lease_end" | "tax" | "insurance";
  date: string;
  label: string;
  href: string;
};

export type Dashboard = {
  rentExpected: number;
  collected: number;
  outstanding: number;
  propertiesActive: number;
  propertiesOccupied: number;
  openMaintenance: number;
  urgentMaintenance: number;
  incomeYtd: number;
  expensesYtd: number;
  comingUp: ComingUp[];
};

export async function getDashboard(today: string): Promise<Dashboard> {
  const month = monthRange(today);
  const year = yearRange(yearOf(today));
  const horizon = addDays(today, 60);

  const [rent, collected, outstanding, occupancy, maint, income, expenses, leaseEnds, dueDates] =
    await Promise.all([
      sql<{ v: number }[]>`
        select coalesce(sum(c.amount_cents), 0)::bigint as v
        from charges c
        join leases l on l.id = c.lease_id
        join properties p on p.id = l.property_id
        where c.voided_at is null and c.type = 'rent' and c.period = ${periodOf(today)}
          and p.archived_at is null`,
      sql<{ v: number }[]>`
        select coalesce(sum(pay.amount_cents), 0)::bigint as v
        from payments pay
        join leases l on l.id = pay.lease_id
        join properties p on p.id = l.property_id
        where pay.voided_at is null and pay.paid_on >= ${month.start} and pay.paid_on < ${month.next}
          and p.archived_at is null`,
      sql<{ v: number }[]>`
        select coalesce(sum(b.balance_cents), 0)::bigint as v
        from lease_balances b
        join leases l on l.id = b.lease_id
        join properties p on p.id = l.property_id
        where b.balance_cents > 0 and p.archived_at is null`,
      sql<{ active: number; occupied: number }[]>`
        select count(*)::int as active,
               count(*) filter (where exists (
                 select 1 from leases l where l.property_id = p.id and l.status = 'active'
               ))::int as occupied
        from properties p where p.archived_at is null`,
      sql<{ open: number; urgent: number }[]>`
        select count(*)::int as open,
               count(*) filter (where m.priority in ('high', 'emergency'))::int as urgent
        from maintenance_requests m join properties p on p.id = m.property_id
        where m.status in ('open', 'in_progress') and p.archived_at is null`,
      sql<{ v: number }[]>`
        select coalesce(sum(pay.amount_cents), 0)::bigint as v
        from payments pay
        join leases l on l.id = pay.lease_id
        join properties p on p.id = l.property_id
        where pay.voided_at is null and pay.paid_on >= ${year.start} and pay.paid_on < ${year.next}
          and p.archived_at is null`,
      sql<{ v: number }[]>`
        select coalesce(sum(e.amount_cents), 0)::bigint as v
        from expenses e join properties p on p.id = e.property_id
        where e.voided_at is null and e.spent_on >= ${year.start} and e.spent_on < ${year.next}
          and p.archived_at is null`,
      sql<{ id: string; end_date: string; property_name: string; tenant_name: string }[]>`
        select l.id, l.end_date, p.name as property_name, t.full_name as tenant_name
        from leases l
        join properties p on p.id = l.property_id
        join tenants t on t.id = l.tenant_id
        where l.status = 'active' and p.archived_at is null
          and l.end_date >= ${today} and l.end_date <= ${horizon}`,
      sql<{ id: string; name: string; tax_due_date: string | null; insurance_due_date: string | null }[]>`
        select id, name, tax_due_date, insurance_due_date from properties
        where archived_at is null
          and ((tax_due_date >= ${today} and tax_due_date <= ${horizon})
            or (insurance_due_date >= ${today} and insurance_due_date <= ${horizon}))`,
    ]);

  const comingUp: ComingUp[] = [];
  for (const l of leaseEnds) {
    comingUp.push({
      kind: "lease_end",
      date: l.end_date,
      label: `${l.tenant_name}'s lease at ${l.property_name} ends`,
      href: `/leases/${l.id}`,
    });
  }
  for (const p of dueDates) {
    if (p.tax_due_date && p.tax_due_date >= today && p.tax_due_date <= horizon) {
      comingUp.push({
        kind: "tax",
        date: p.tax_due_date,
        label: `Property tax due: ${p.name}`,
        href: `/properties/${p.id}`,
      });
    }
    if (p.insurance_due_date && p.insurance_due_date >= today && p.insurance_due_date <= horizon) {
      comingUp.push({
        kind: "insurance",
        date: p.insurance_due_date,
        label: `Insurance due: ${p.name}`,
        href: `/properties/${p.id}`,
      });
    }
  }
  comingUp.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));

  return {
    rentExpected: rent[0].v,
    collected: collected[0].v,
    outstanding: outstanding[0].v,
    propertiesActive: occupancy[0].active,
    propertiesOccupied: occupancy[0].occupied,
    openMaintenance: maint[0].open,
    urgentMaintenance: maint[0].urgent,
    incomeYtd: income[0].v,
    expensesYtd: expenses[0].v,
    comingUp,
  };
}
