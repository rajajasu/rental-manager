import { VoidEntryForm } from "@/components/void-entry-form";
import { balanceText } from "@/components/ledger-view";
import { Card, Facts, LinkButton, Money, NotFound, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { getLeaseDetail } from "@/lib/db/leases";
import { getChargeFull, linkedPaymentCount } from "@/lib/db/ledger";
import { chargeDescription } from "@/lib/ledger";
import type { Params } from "@/lib/params";
import { CHARGE_VOID_REASONS } from "@/lib/validation/charges";
import { voidChargeAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function VoidChargePage({ params }: { params: Params }) {
  const { id } = await params;
  const charge = await getChargeFull(id);
  if (!charge) return <NotFound what="charge" />;
  const back = `/leases/${charge.lease_id}#ledger`;

  if (charge.voided_at) {
    return (
      <Card className="py-8 text-center">
        <p className="mb-3">This charge was already voided ({charge.void_reason}).</p>
        <LinkButton href={back}>Back to the ledger</LinkButton>
      </Card>
    );
  }
  const [lease, linked] = await Promise.all([getLeaseDetail(charge.lease_id), linkedPaymentCount(id)]);
  const now = lease?.balance_cents ?? 0;

  return (
    <>
      <PageHeader title="Void charge" />
      <Card className="mb-4">
        <Facts
          items={[
            ["Due date", formatDate(charge.due_date)],
            ["Description", chargeDescription(charge)],
            ["Amount", <Money key="a" cents={charge.amount_cents} />],
            ["Lease", lease ? `${lease.property_name} – ${lease.tenant_name}` : ""],
          ]}
        />
        <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Balance will change from <strong>{balanceText(now)}</strong> to{" "}
          <strong>{balanceText(now - charge.amount_cents)}</strong>.
        </p>
        {linked > 0 && (
          <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {linked === 1
              ? "1 payment was linked to this charge. It stays on the lease and will count toward other charges."
              : `${linked} payments were linked to this charge. They stay on the lease and will count toward other charges.`}
          </p>
        )}
      </Card>
      <VoidEntryForm
        action={voidChargeAction.bind(null, id)}
        reasons={CHARGE_VOID_REASONS}
        cancelHref={back}
        noun="charge"
      />
    </>
  );
}
