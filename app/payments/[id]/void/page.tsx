import { VoidEntryForm } from "@/components/void-entry-form";
import { balanceText } from "@/components/ledger-view";
import { Card, Facts, LinkButton, Money, NotFound, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { getLeaseDetail } from "@/lib/db/leases";
import { getPaymentFull } from "@/lib/db/ledger";
import type { Params } from "@/lib/params";
import { paymentDescription } from "@/lib/ledger";
import { PAYMENT_VOID_REASONS } from "@/lib/validation/payments";
import { voidPaymentAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function VoidPaymentPage({ params }: { params: Params }) {
  const { id } = await params;
  const payment = await getPaymentFull(id);
  if (!payment) return <NotFound what="payment" />;
  const back = `/leases/${payment.lease_id}#ledger`;

  if (payment.voided_at) {
    return (
      <Card className="py-8 text-center">
        <p className="mb-3">This payment was already voided ({payment.void_reason}).</p>
        <LinkButton href={back}>Back to the ledger</LinkButton>
      </Card>
    );
  }
  const lease = await getLeaseDetail(payment.lease_id);
  const now = lease?.balance_cents ?? 0;

  return (
    <>
      <PageHeader title="Void payment" />
      <Card className="mb-4">
        <Facts
          items={[
            ["Date", formatDate(payment.paid_on)],
            ["Description", paymentDescription(payment)],
            ["Amount", <Money key="a" cents={payment.amount_cents} />],
            ["Lease", `${payment.property_name} – ${payment.tenant_name}`],
          ]}
        />
        <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Balance will change from <strong>{balanceText(now)}</strong> to{" "}
          <strong>{balanceText(now + payment.amount_cents)}</strong>.
        </p>
      </Card>
      <VoidEntryForm
        action={voidPaymentAction.bind(null, id)}
        reasons={PAYMENT_VOID_REASONS}
        cancelHref={back}
        noun="payment"
      />
    </>
  );
}
