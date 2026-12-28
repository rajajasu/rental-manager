import Link from "next/link";
import { DeleteControl } from "@/components/confirm-controls";
import {
  ArchivedBadge,
  Badge,
  btn,
  Card,
  Facts,
  Flash,
  LinkButton,
  Money,
  NotFound,
  PageHeader,
  PriorityBadge,
  RowList,
  Section,
} from "@/components/ui";
import {
  expensesForProperty,
  getProperty,
  leasesForProperty,
  openRepairsForProperty,
} from "@/lib/db/properties";
import { coTenantsForLease, tenantsToAdd } from "@/lib/db/leases";
import { ActionButton } from "@/components/confirm-controls";
import { AddCoTenantForm } from "@/components/add-co-tenant-form";
import { addCoTenantAction, removeCoTenantAction } from "@/app/leases/actions";
import { formatDate, todayGA, yearOf } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { pick, type Params, type SearchParams } from "@/lib/params";
import { CATEGORY_LABELS, type Category } from "@/lib/validation/expenses";
import { LEASE_STATUS_LABELS, type LeaseStatus } from "@/lib/validation/leases";
import { MAINT_STATUS_LABELS, type MaintStatus } from "@/lib/validation/maintenance";
import { archiveProperty, deleteProperty } from "../actions";

export const dynamic = "force-dynamic";

export default async function PropertyPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const property = await getProperty(id);
  if (!property) return <NotFound what="property" />;

  const year = yearOf(todayGA());
  const [leases, repairs, expenses] = await Promise.all([
    leasesForProperty(id),
    openRepairsForProperty(id),
    expensesForProperty(id, year),
  ]);
  const current = leases.find((l) => l.status === "active");
  const coTenants = current ? await coTenantsForLease(current.id) : [];
  const addable = current ? await tenantsToAdd(current.id) : [];
  const archived = property.archived_at != null;
  const expenseTotal = expenses.reduce((t, e) => t + e.amount_cents, 0);

  return (
    <>
      <Flash code={pick(sp, "saved")} />
      <PageHeader title={property.name}>
        <LinkButton href={`/properties/${id}/edit`}>Edit</LinkButton>
        <form action={archiveProperty.bind(null, id, !archived)}>
          <button type="submit" className={btn}>
            {archived ? "Un-archive" : "Archive"}
          </button>
        </form>
        <LinkButton href={`/leases/new?property_id=${id}`}>New lease</LinkButton>
        <LinkButton href={`/maintenance/new?property_id=${id}`}>New maintenance request</LinkButton>
        <LinkButton href={`/expenses/new?property_id=${id}`}>New expense</LinkButton>
      </PageHeader>
      {archived && (
        <p className="mb-3">
          <ArchivedBadge />
        </p>
      )}

      <Card>
        <Facts
          items={[
            ["Address", `${property.address}, ${property.city}, ${property.state} ${property.zip}`],
            ["Status", current ? <Badge key="s" tone="green">Occupied</Badge> : <Badge key="s" tone="amber">Vacant</Badge>],
            ["Purchase date", property.purchase_date ? formatDate(property.purchase_date) : null],
            ["Purchase price", property.purchase_price_cents == null ? null : formatCents(property.purchase_price_cents)],
            ["Market rent", property.market_rent_cents == null ? null : formatCents(property.market_rent_cents)],
            ["Property tax due", property.tax_due_date ? formatDate(property.tax_due_date) : null],
            ["Insurance due", property.insurance_due_date ? formatDate(property.insurance_due_date) : null],
            ["Insurance policy no.", property.insurance_policy_no],
            ["Notes", property.notes],
          ]}
        />
      </Card>

      <Section title="Current lease">
        {current ? (
          <Card>
            <Facts
              items={[
                ["Primary tenant", <Link key="t" href={`/tenants/${current.tenant_id}`} className="text-blue-700 hover:underline">{current.tenant_name}</Link>],
                ["Rent", <Money key="r" cents={current.monthly_rent_cents} />],
                ["Term", `${formatDate(current.start_date)} – ${formatDate(current.end_date)}`],
                ["Lease", <Link key="l" href={`/leases/${current.id}`} className="text-blue-700 hover:underline">Open lease</Link>],
              ]}
            />
          </Card>
        ) : (
          <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">No active lease.</p>
        )}
      </Section>

      {current && (
        <Section title="Co-tenants">
          <div id="tenants" className="scroll-mt-4" />
          {coTenants.length > 0 && (
            <ul className="mb-2 divide-y rounded-lg border bg-white">
              {coTenants.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                  <Link href={`/tenants/${t.tenant_id}`} className="text-blue-700 hover:underline">
                    {t.full_name}
                  </Link>
                  <ActionButton
                    action={removeCoTenantAction.bind(null, t.id, `/properties/${id}`)}
                    confirm={`Remove ${t.full_name} from this lease?`}
                  >
                    Remove
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
          <AddCoTenantForm action={addCoTenantAction.bind(null, current.id, `/properties/${id}`)} options={addable} />
        </Section>
      )}

      <Section title="Lease history">
        <RowList
          empty="No leases yet."
          items={leases.map((l) => ({
            key: l.id,
            href: `/leases/${l.id}`,
            left: `${l.tenant_name} · ${formatDate(l.start_date)} – ${formatDate(l.end_date)}`,
            right: LEASE_STATUS_LABELS[l.status as LeaseStatus] ?? l.status,
          }))}
        />
      </Section>

      <Section title="Open maintenance requests">
        <RowList
          empty="No open requests."
          items={repairs.map((r) => ({
            key: r.id,
            href: `/maintenance/${r.id}`,
            left: (
              <span className="flex items-center gap-2">
                <PriorityBadge priority={r.priority} /> {r.title}
              </span>
            ),
            right: MAINT_STATUS_LABELS[r.status as MaintStatus] ?? r.status,
          }))}
        />
      </Section>

      <Section title={`Expenses in ${year}`}>
        <RowList
          empty="No expenses this year."
          items={expenses.map((e) => ({
            key: e.id,
            href: `/expenses/${e.id}`,
            left: `${formatDate(e.spent_on)} · ${CATEGORY_LABELS[e.category as Category] ?? e.category}${e.note ? ` · ${e.note}` : ""}`,
            right: <Money cents={e.amount_cents} />,
          }))}
        />
        <p className="mt-2 text-right text-sm font-medium">Total: {formatCents(expenseTotal)}</p>
      </Section>

      <Section title="Delete">
        <DeleteControl
          noun="property"
          deleteAction={deleteProperty.bind(null, id)}
          archiveAction={archiveProperty.bind(null, id, true)}
        />
      </Section>
    </>
  );
}
