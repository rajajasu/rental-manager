import { DataList } from "@/components/data-list";
import { FilterBar, SearchFilter, SelectFilter, SwitchFilter } from "@/components/filter-bar";
import { Empty, LinkButton, Money, PageHeader } from "@/components/ui";
import { formatDate, todayGA, yearOf } from "@/lib/dates";
import { expenseYears, listExpenses } from "@/lib/db/expenses";
import { propertyOptions } from "@/lib/db/lookups";
import { formatCents } from "@/lib/money";
import { pick, type SearchParams } from "@/lib/params";
import { CATEGORIES, CATEGORY_LABELS, type Category } from "@/lib/validation/expenses";

export const dynamic = "force-dynamic";

export default async function ExpensesPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = pick(sp, "q");
  const thisYear = yearOf(todayGA());
  const yearParam = pick(sp, "year") ?? String(thisYear);
  const year = yearParam === "all" ? null : Number(yearParam) || thisYear;
  const propertyId = pick(sp, "property_id");
  const category = pick(sp, "category");
  const showVoided = pick(sp, "voided") === "1";

  const [{ rows, total_cents }, properties, years] = await Promise.all([
    listExpenses({ q, year, propertyId, category, showVoided }),
    propertyOptions(),
    expenseYears(),
  ]);
  const yearList = Array.from(new Set([thisYear, ...years])).sort((a, b) => b - a);

  return (
    <>
      <PageHeader title="Expenses">
        <LinkButton href="/expenses/new" primary>
          New expense
        </LinkButton>
      </PageHeader>
      <FilterBar resetHref="/expenses">
        <SearchFilter value={q} placeholder="Note, property or vendor" />
        <SelectFilter
          name="year"
          label="Year"
          value={year ? String(year) : "all"}
          allLabel={null}
          options={[
            ...yearList.map((y) => ({ value: String(y), label: String(y) })),
            { value: "all", label: "All years" },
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
          name="category"
          label="Category"
          value={category}
          options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
          allLabel="All categories"
        />
        <SwitchFilter name="voided" label="Show voided" checked={showVoided} />
      </FilterBar>

      {rows.length === 0 ? (
        <Empty message="No expenses found." addHref="/expenses/new" addLabel="New expense" />
      ) : (
        <DataList
          columns={["Date", "Property", "Category", "Vendor", "Amount", "Note"]}
          footer={`Total: ${formatCents(total_cents)}`}
          rows={rows.map((r) => ({
            id: r.id,
            href: `/expenses/${r.id}`,
            archived: r.voided,
            label: "Voided",
            cells: [
              formatDate(r.spent_on),
              r.property_name,
              CATEGORY_LABELS[r.category as Category] ?? r.category,
              r.vendor_name ?? "—",
              <span key="a" className={r.voided ? "line-through" : undefined}>
                <Money cents={r.amount_cents} />
              </span>,
              r.note ?? "",
            ],
          }))}
        />
      )}
    </>
  );
}
