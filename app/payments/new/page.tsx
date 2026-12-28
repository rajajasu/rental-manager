import { PaymentForm } from "@/components/payment-form";
import { btnPrimary, Card, inputClass, NotFound, PageHeader } from "@/components/ui";
import { todayGA } from "@/lib/dates";
import { getLeaseDetail } from "@/lib/db/leases";
import { chargesForLedger, getPaymentFull, leasePickerOptions, paymentsForLedger } from "@/lib/db/ledger";
import { buildLedger } from "@/lib/ledger";
import { centsToInput, formatCents } from "@/lib/money";
import { pick, type SearchParams } from "@/lib/params";
import { isUuid } from "@/lib/validation/common";
import { savePayment } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewPaymentPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const today = todayGA();
  const copyId = pick(sp, "copy");
  const copy = copyId ? await getPaymentFull(copyId) : null;
  const leaseId = copy?.lease_id ?? pick(sp, "lease_id");

  if (!leaseId || !isUuid(leaseId)) {
    const options = await leasePickerOptions();
    return (
      <>
        <PageHeader title="Record payment" />
        <form method="get" className="rounded-lg border bg-white p-4">
          <label htmlFor="lease_id" className="mb-1 block text-sm font-medium">
            Which lease is this payment for? <span className="text-red-600">*</span>
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select id="lease_id" name="lease_id" required className={inputClass} defaultValue="">
              <option value="" disabled>
                Select a lease…
              </option>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <button type="submit" className={btnPrimary}>
              Continue
            </button>
          </div>
        </form>
      </>
    );
  }

  const lease = await getLeaseDetail(leaseId);
  if (!lease) return <NotFound what="lease" />;

  const [charges, payments] = await Promise.all([chargesForLedger(leaseId), paymentsForLedger(leaseId)]);
  const ledger = buildLedger(charges, payments, today);
  const openCharges = ledger.rows
    .filter((r) => r.kind === "charge" && r.status && r.status.label !== "Paid")
    .map((r) => ({ value: r.id, label: `${r.description} (${formatCents(r.status!.leftCents)} left)` }));

  const values = {
    lease_id: leaseId,
    amount: copy ? centsToInput(copy.amount_cents) : "",
    paid_on: copy?.paid_on ?? today,
    method: copy?.method ?? "check",
    reference: copy?.reference ?? "",
    charge_id: copy?.charge_id && openCharges.some((c) => c.value === copy.charge_id) ? copy.charge_id : "",
    note: copy?.note ?? "",
  };

  return (
    <>
      <PageHeader title="Record payment" />
      {copy && (
        <Card className="mb-3 border-amber-300 bg-amber-50 text-sm">
          Pre-filled from the voided payment. Change whatever was wrong, then save.
        </Card>
      )}
      <PaymentForm
        action={savePayment}
        values={values}
        leaseLabel={`${lease.property_name} – ${lease.tenant_name}`}
        cancelHref={`/leases/${leaseId}#ledger`}
        balanceCents={ledger.balanceCents}
        charges={openCharges}
        today={today}
      />
    </>
  );
}
