import { DataList } from "@/components/data-list";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/filter-bar";
import { Badge, Empty, LinkButton, PageHeader, PriorityBadge } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { listMaintenance } from "@/lib/db/maintenance";
import { propertyOptions } from "@/lib/db/lookups";
import { pick, type SearchParams } from "@/lib/params";
import {
  MAINT_STATUS_LABELS,
  MAINT_STATUSES,
  PRIORITIES,
  PRIORITY_LABELS,
  type MaintStatus,
} from "@/lib/validation/maintenance";

export const dynamic = "force-dynamic";

const STATUS_TONE = { open: "amber", in_progress: "blue", done: "green" } as const;

export default async function MaintenancePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = pick(sp, "q");
  const status = pick(sp, "status") ?? "active";
  const propertyId = pick(sp, "property_id");
  const priority = pick(sp, "priority");

  const [rows, properties] = await Promise.all([
    listMaintenance({ q, status, propertyId, priority }),
    propertyOptions(),
  ]);

  return (
    <>
      <PageHeader title="Maintenance">
        <LinkButton href="/maintenance/new" primary>
          New request
        </LinkButton>
      </PageHeader>
      <FilterBar resetHref="/maintenance">
        <SearchFilter value={q} placeholder="Title, property or vendor" />
        <SelectFilter
          name="status"
          label="Status"
          value={status}
          allLabel={null}
          options={[
            { value: "active", label: "Open + In progress" },
            ...MAINT_STATUSES.map((s) => ({ value: s, label: MAINT_STATUS_LABELS[s] })),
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
          name="priority"
          label="Priority"
          value={priority}
          options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))}
          allLabel="All priorities"
        />
      </FilterBar>

      {rows.length === 0 ? (
        <Empty message="No maintenance requests found." addHref="/maintenance/new" addLabel="New request" />
      ) : (
        <DataList
          columns={["Title", "Priority", "Property", "Status", "Vendor", "Scheduled"]}
          rows={rows.map((r) => ({
            id: r.id,
            href: `/maintenance/${r.id}`,
            cells: [
              r.title,
              <PriorityBadge key="p" priority={r.priority} />,
              r.property_name,
              <Badge key="s" tone={STATUS_TONE[r.status as MaintStatus] ?? "gray"}>
                {MAINT_STATUS_LABELS[r.status as MaintStatus] ?? r.status}
              </Badge>,
              r.vendor_name ?? "—",
              r.scheduled_for ? formatDate(r.scheduled_for) : "—",
            ],
          }))}
        />
      )}
    </>
  );
}
