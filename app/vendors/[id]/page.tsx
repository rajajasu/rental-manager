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
import { expensesForVendor, getVendor, jobsForVendor } from "@/lib/db/vendors";
import { formatDate, todayGA, yearOf } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { pick, type Params, type SearchParams } from "@/lib/params";
import { CATEGORY_LABELS, type Category } from "@/lib/validation/expenses";
import { MAINT_STATUS_LABELS, type MaintStatus } from "@/lib/validation/maintenance";
import { archiveVendor, deleteVendor } from "../actions";

export const dynamic = "force-dynamic";

export default async function VendorPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const vendor = await getVendor(id);
  if (!vendor) return <NotFound what="vendor" />;

  const year = yearOf(todayGA());
  const [jobs, expenses] = await Promise.all([jobsForVendor(id), expensesForVendor(id, year)]);
  const archived = vendor.archived_at != null;
  const total = expenses.reduce((t, e) => t + e.amount_cents, 0);
  const link = "text-blue-700 hover:underline";

  return (
    <>
      <Flash code={pick(sp, "saved")} />
      <PageHeader title={vendor.name}>
        <LinkButton href={`/vendors/${id}/edit`}>Edit</LinkButton>
        <form action={archiveVendor.bind(null, id, !archived)}>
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
            ["Trade", vendor.trade],
            ["Phone", vendor.phone && <a key="p" href={`tel:${vendor.phone}`} className={link}>{vendor.phone}</a>],
            ["Email", vendor.email && <a key="e" href={`mailto:${vendor.email}`} className={link}>{vendor.email}</a>],
            ["Notes", vendor.notes],
          ]}
        />
      </Card>

      <Section title="Maintenance jobs">
        <RowList
          empty="No jobs yet."
          items={jobs.map((j) => ({
            key: j.id,
            href: `/maintenance/${j.id}`,
            left: (
              <span className="flex items-center gap-2">
                <PriorityBadge priority={j.priority} /> {j.title} · {j.property_name}
              </span>
            ),
            right: MAINT_STATUS_LABELS[j.status as MaintStatus] ?? j.status,
          }))}
        />
      </Section>

      <Section title={`Paid to this vendor in ${year}`}>
        <RowList
          empty="No expenses this year."
          items={expenses.map((e) => ({
            key: e.id,
            href: `/expenses/${e.id}`,
            left: `${formatDate(e.spent_on)} · ${CATEGORY_LABELS[e.category as Category] ?? e.category} · ${e.property_name}`,
            right: <Money cents={e.amount_cents} />,
          }))}
        />
        <p className="mt-2 text-right text-sm font-medium">Total: {formatCents(total)}</p>
      </Section>

      <Section title="Delete">
        <DeleteControl
          noun="vendor"
          deleteAction={deleteVendor.bind(null, id)}
          archiveAction={archiveVendor.bind(null, id, true)}
        />
      </Section>
    </>
  );
}
