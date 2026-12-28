import Link from "next/link";
import { DeleteControl } from "@/components/confirm-controls";
import {
  ArchivedBadge,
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
import { getTenant, leasesForTenant, repairsForTenant } from "@/lib/db/tenants";
import { formatDate } from "@/lib/dates";
import { pick, type Params, type SearchParams } from "@/lib/params";
import { LEASE_STATUS_LABELS, type LeaseStatus } from "@/lib/validation/leases";
import { MAINT_STATUS_LABELS, type MaintStatus } from "@/lib/validation/maintenance";
import { archiveTenant, deleteTenant } from "../actions";

export const dynamic = "force-dynamic";

export default async function TenantPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tenant = await getTenant(id);
  if (!tenant) return <NotFound what="tenant" />;

  const [leases, repairs] = await Promise.all([leasesForTenant(id), repairsForTenant(id)]);
  const current = leases.find((l) => l.status === "active" && !l.property_archived);
  const archived = tenant.archived_at != null;
  const link = "text-blue-700 hover:underline";

  return (
    <>
      <Flash code={pick(sp, "saved")} />
      <PageHeader title={tenant.full_name}>
        <LinkButton href={`/tenants/${id}/edit`}>Edit</LinkButton>
        <form action={archiveTenant.bind(null, id, !archived)}>
          <button type="submit" className={btn}>
            {archived ? "Un-archive" : "Archive"}
          </button>
        </form>
      </PageHeader>
      {archived && (
        <p className="mb-3">
          <ArchivedBadge />
        </p>
      )}

      <Card>
        <Facts
          items={[
            ["Phone", tenant.phone && <a key="p" href={`tel:${tenant.phone}`} className={link}>{tenant.phone}</a>],
            ["Email", tenant.email && <a key="e" href={`mailto:${tenant.email}`} className={link}>{tenant.email}</a>],
            ["Emergency contact", tenant.emergency_contact],
          ]}
        />
      </Card>

      <Section title="Current lease">
        {current ? (
          <Card>
            <Facts
              items={[
                ["Property", <Link key="p" href={`/properties/${current.property_id}`} className={link}>{current.property_name}</Link>],
                ["Role on lease", current.role],
                ["Rent", <Money key="r" cents={current.monthly_rent_cents} />],
                ["Term", `${formatDate(current.start_date)} – ${formatDate(current.end_date)}`],
                ["Charged", <Money key="c" cents={current.charged_cents} />],
                ["Paid", <Money key="pd" cents={current.paid_cents} />],
                ["Balance", <strong key="b"><Money cents={current.balance_cents} /></strong>],
                ["Lease", <Link key="l" href={`/leases/${current.id}`} className={link}>Open lease</Link>],
                ["Payment", <Link key="rp" href={`/payments/new?lease_id=${current.id}`} className={link}>Record payment</Link>],
              ]}
            />
          </Card>
        ) : (
          <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">No active lease.</p>
        )}
      </Section>

      <Section title="Lease history">
        <RowList
          empty="No leases yet."
          items={leases.map((l) => ({
            key: l.id,
            href: `/leases/${l.id}`,
            left: `${l.property_name} · ${formatDate(l.start_date)} – ${formatDate(l.end_date)}`,
            right: `${l.role} · ${LEASE_STATUS_LABELS[l.status as LeaseStatus] ?? l.status}`,
          }))}
        />
      </Section>

      <Section title="Maintenance requests reported">
        <RowList
          empty="None reported."
          items={repairs.map((r) => ({
            key: r.id,
            href: `/maintenance/${r.id}`,
            left: (
              <span className="flex items-center gap-2">
                <PriorityBadge priority={r.priority} /> {r.title} · {r.property_name}
              </span>
            ),
            right: MAINT_STATUS_LABELS[r.status as MaintStatus] ?? r.status,
          }))}
        />
      </Section>

      <Section title="Delete">
        <DeleteControl
          noun="tenant"
          deleteAction={deleteTenant.bind(null, id)}
          archiveAction={archiveTenant.bind(null, id, true)}
        />
      </Section>
    </>
  );
}
