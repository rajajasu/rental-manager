import { DataList } from "@/components/data-list";
import { FilterBar, SearchFilter, SelectFilter, SwitchFilter } from "@/components/filter-bar";
import { Empty, LinkButton, PageHeader } from "@/components/ui";
import { listVendors, vendorTrades } from "@/lib/db/vendors";
import { pick, type SearchParams } from "@/lib/params";

export const dynamic = "force-dynamic";

export default async function VendorsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = pick(sp, "q");
  const trade = pick(sp, "trade");
  const archived = pick(sp, "archived") === "1";
  const [rows, trades] = await Promise.all([listVendors({ q, trade, archived }), vendorTrades()]);

  return (
    <>
      <PageHeader title="Vendors">
        <LinkButton href="/vendors/new" primary>
          Add vendor
        </LinkButton>
      </PageHeader>
      <FilterBar resetHref="/vendors">
        <SearchFilter value={q} placeholder="Name, trade, email or phone" />
        <SelectFilter
          name="trade"
          label="Trade"
          value={trade}
          options={trades.map((t) => ({ value: t, label: t }))}
          allLabel="All trades"
        />
        <SwitchFilter name="archived" label="Show archived" checked={archived} />
      </FilterBar>

      {rows.length === 0 ? (
        <Empty message="No vendors found." addHref="/vendors/new" addLabel="Add vendor" />
      ) : (
        <DataList
          columns={["Name", "Trade", "Phone", "Open jobs"]}
          rows={rows.map((r) => ({
            id: r.id,
            href: `/vendors/${r.id}`,
            archived: r.archived,
            cells: [r.name, r.trade ?? "—", r.phone ?? "—", String(r.open_jobs)],
          }))}
        />
      )}
    </>
  );
}
