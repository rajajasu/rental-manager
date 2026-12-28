import { DataList } from "@/components/data-list";
import { FilterBar, SearchFilter, SelectFilter, SwitchFilter } from "@/components/filter-bar";
import { Badge, Empty, LinkButton, Money, PageHeader } from "@/components/ui";
import { daysBetween, formatDate, todayGA } from "@/lib/dates";
import { listLeases } from "@/lib/db/leases";
import { propertyOptions } from "@/lib/db/lookups";
import { pick, type SearchParams } from "@/lib/params";
import { LEASE_STATUS_LABELS, LEASE_STATUSES, type LeaseStatus } from "@/lib/validation/leases";

export const dynamic = "force-dynamic";

const STATUS_TONE = { pending: "amber", active: "green", ended: "gray", cancelled: "gray" } as const;

export default async function LeasesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = pick(sp, "q");
  const status = pick(sp, "status") ?? "active";
  const propertyId = pick(sp, "property_id");
  const sort = pick(sp, "sort");
  const archived = pick(sp, "archived") === "1";

  const [rows, properties] = await Promise.all([
    listLeases({ q, status, propertyId, sort, archived }),
    propertyOptions(),
  ]);
  const today = todayGA();

  return (
    <>
      <PageHeader title="Leases">
        <LinkButton href="/leases/new" primary>
          New lease
        </LinkButton>
      </PageHeader>
      <FilterBar resetHref="/leases">
        <SearchFilter value={q} placeholder="Property or tenant" />
        <SelectFilter
          name="status"
          label="Status"
          value={status}
          allLabel={null}
          options={[
            ...LEASE_STATUSES.map((s) => ({ value: s, label: LEASE_STATUS_LABELS[s] })),
            { value: "all", label: "All" },
          ]}
        />
        <SelectFilter
          name="property_id"
          label="Property"
          value={propertyId}
          options={properties}
          allLabel="All properties"
        />
        <SelectFilter
          name="sort"
          label="Sort by"
          value={sort}
          allLabel={null}
          options={[
            { value: "", label: "Property" },
            { value: "balance", label: "Balance owed (highest first)" },
          ]}
        />
        <SwitchFilter name="archived" label="Show archived properties" checked={archived} />
      </FilterBar>

      {rows.length === 0 ? (
        <Empty message="No leases found." addHref="/leases/new" addLabel="New lease" />
      ) : (
        <DataList
          columns={["Property", "Tenant", "Rent", "Start – End", "Status", "Balance"]}
          rows={rows.map((r) => {
            const left = daysBetween(today, r.end_date);
            const endsSoon = r.status === "active" && left >= 0 && left <= 60;
            return {
              id: r.id,
              href: `/leases/${r.id}`,
              archived: r.property_archived,
              label: "Property archived",
              cells: [
                r.property_name,
                r.tenant_name,
                <Money key="rent" cents={r.monthly_rent_cents} />,
                `${formatDate(r.start_date)} – ${formatDate(r.end_date)}`,
                <span key="st" className="inline-flex flex-wrap gap-1">
                  <Badge tone={STATUS_TONE[r.status as LeaseStatus] ?? "gray"}>
                    {LEASE_STATUS_LABELS[r.status as LeaseStatus] ?? r.status}
                  </Badge>
                  {endsSoon && <Badge tone="amber">Ends in {left} days</Badge>}
                </span>,
                <Money key="bal" cents={r.balance_cents} />,
              ],
            };
          })}
        />
      )}
    </>
  );
}
