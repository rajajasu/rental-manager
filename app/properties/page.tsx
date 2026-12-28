import { DataList } from "@/components/data-list";
import { FilterBar, SearchFilter, SelectFilter, SwitchFilter } from "@/components/filter-bar";
import { Badge, Empty, LinkButton, Money, PageHeader } from "@/components/ui";
import { listProperties, propertyCities } from "@/lib/db/properties";
import { pick, type SearchParams } from "@/lib/params";

export const dynamic = "force-dynamic";

export default async function PropertiesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = pick(sp, "q");
  const city = pick(sp, "city");
  const occupancy = pick(sp, "occupancy");
  const archived = pick(sp, "archived") === "1";

  const [rows, cities] = await Promise.all([
    listProperties({ q, city, occupancy, archived }),
    propertyCities(),
  ]);

  return (
    <>
      <PageHeader title="Properties">
        <LinkButton href="/properties/new" primary>
          Add property
        </LinkButton>
      </PageHeader>
      <FilterBar resetHref="/properties">
        <SearchFilter value={q} placeholder="Name, address or city" />
        <SelectFilter
          name="city"
          label="City"
          value={city}
          options={cities.map((c) => ({ value: c, label: c }))}
          allLabel="All cities"
        />
        <SelectFilter
          name="occupancy"
          label="Status"
          value={occupancy}
          options={[
            { value: "occupied", label: "Occupied" },
            { value: "vacant", label: "Vacant" },
          ]}
          allLabel="All"
        />
        <SwitchFilter name="archived" label="Show archived" checked={archived} />
      </FilterBar>

      {rows.length === 0 ? (
        <Empty message="No properties found." addHref="/properties/new" addLabel="Add property" />
      ) : (
        <DataList
          columns={["Name", "Address", "City", "Current tenant", "Rent", "Status"]}
          rows={rows.map((r) => ({
            id: r.id,
            href: `/properties/${r.id}`,
            archived: r.archived,
            editHref: `/properties/${r.id}/edit`,
            cells: [
              r.name,
              r.address,
              r.city,
              r.tenant_name
                ? r.co_tenant_count > 0
                  ? `${r.tenant_name} (+${r.co_tenant_count} more)`
                  : r.tenant_name
                : "—",
              r.rent_cents == null ? "—" : <Money key="rent" cents={r.rent_cents} />,
              r.occupied ? <Badge key="s" tone="green">Occupied</Badge> : <Badge key="s" tone="amber">Vacant</Badge>,
            ],
          }))}
        />
      )}
    </>
  );
}
