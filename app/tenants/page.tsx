import { DataList } from "@/components/data-list";
import { FilterBar, SearchFilter, SwitchFilter } from "@/components/filter-bar";
import { Badge, Empty, LinkButton, PageHeader } from "@/components/ui";
import { listTenants } from "@/lib/db/tenants";
import { pick, type SearchParams } from "@/lib/params";

export const dynamic = "force-dynamic";

const roleBadge = (role: "Primary" | "Co-tenant") => (
  <Badge tone={role === "Primary" ? "blue" : "gray"}>{role === "Primary" ? "Primary tenant" : "Co-tenant"}</Badge>
);

/** One badge when every lease has the same role; otherwise one per line, matching the property lines. */
function Roles({ roles }: { roles: ("Primary" | "Co-tenant")[] }) {
  if (roles.length === 0) return <>—</>;
  if (roles.every((r) => r === roles[0])) return roleBadge(roles[0]);
  return (
    <ul className="space-y-1">
      {roles.map((r, i) => (
        <li key={i}>{roleBadge(r)}</li>
      ))}
    </ul>
  );
}

export default async function TenantsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = pick(sp, "q");
  const archived = pick(sp, "archived") === "1";
  const rows = await listTenants({ q, archived });

  return (
    <>
      <PageHeader title="Tenants">
        <LinkButton href="/tenants/new" primary>
          Add tenant
        </LinkButton>
      </PageHeader>
      <FilterBar resetHref="/tenants">
        <SearchFilter value={q} placeholder="Name, email or phone" />
        <SwitchFilter name="archived" label="Show archived" checked={archived} />
      </FilterBar>

      {rows.length === 0 ? (
        <Empty message="No tenants found." addHref="/tenants/new" addLabel="Add tenant" />
      ) : (
        <DataList
          columns={["Name", "Phone", "Email", "Current property", "Role"]}
          rows={rows.map((r) => ({
            id: r.id,
            href: `/tenants/${r.id}`,
            archived: r.archived,
            editHref: `/tenants/${r.id}/edit`,
            cells: [
              r.full_name,
              r.phone ?? "—",
              r.email ?? "—",
              r.properties.length === 0 ? (
                "No active lease"
              ) : (
                <ul key="props" className="space-y-1">
                  {r.properties.map((p) => (
                    <li key={`${p.name}-${p.role}`}>{p.name}</li>
                  ))}
                </ul>
              ),
              <Roles key="role" roles={r.properties.map((p) => p.role)} />,
            ],
          }))}
        />
      )}
    </>
  );
}
