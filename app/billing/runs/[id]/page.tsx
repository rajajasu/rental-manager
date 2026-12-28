import Link from "next/link";
import { Badge, Card, Facts, LinkButton, NotFound, PageHeader, Section } from "@/components/ui";
import { runCounts } from "@/lib/billing";
import { formatDate, formatDateTime, formatMonth } from "@/lib/dates";
import { chargesForRun, getRun } from "@/lib/db/billing";
import { CHARGE_TYPE_LABELS } from "@/lib/ledger";
import { formatCents } from "@/lib/money";
import type { Params } from "@/lib/params";

export const dynamic = "force-dynamic";

export default async function BillingRunPage({ params }: { params: Params }) {
  const { id } = await params;
  const run = await getRun(id);
  if (!run) return <NotFound what="billing run" />;
  const charges = await chargesForRun(id);

  return (
    <>
      <PageHeader title={`Billing run for ${formatDate(run.run_date)}`}>
        <LinkButton href="/billing">Back to Billing</LinkButton>
      </PageHeader>
      <Card>
        <Facts
          items={[
            ["Status", <Badge key="s" tone={run.status === "success" ? "green" : run.status === "failed" ? "red" : "amber"}>{run.status}</Badge>],
            ["Started", `${formatDateTime(run.started_at)} (${run.trigger === "schedule" ? "schedule" : "Run now"})`],
            ["Created", `${runCounts(run)} · ${formatCents(run.total_cents)}`],
            ["Error", run.error],
          ]}
        />
      </Card>
      <Section title="Charges created">
        {charges.length === 0 ? (
          <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">This run created no charges.</p>
        ) : (
          <ul className="divide-y rounded-lg border bg-white">
            {charges.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/leases/${c.lease_id}#ledger`}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm hover:bg-gray-50"
                >
                  <span className={c.voided_at ? "text-gray-400 line-through" : undefined}>
                    {c.property_name} – {c.tenant_name}: {CHARGE_TYPE_LABELS[c.type] ?? c.type}
                    {c.period ? ` ${formatMonth(c.period)}` : ""}
                    {c.voided_at ? " (voided)" : ""}
                  </span>
                  <span className="text-gray-600">
                    due {formatDate(c.due_date)} · {formatCents(c.amount_cents)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
