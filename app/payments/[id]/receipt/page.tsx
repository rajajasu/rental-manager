import Link from "next/link";
import { PrintButton } from "@/components/print-button";
import { balanceText } from "@/components/ledger-view";
import { btn, NotFound } from "@/components/ui";
import { formatDate, formatDateTime, todayGA } from "@/lib/dates";
import { chargesForLedger, getPaymentFull, paymentsForLedger } from "@/lib/db/ledger";
import { getSettings } from "@/lib/db/settings";
import { buildLedger, chargeDescription, METHOD_LABELS } from "@/lib/ledger";
import { formatCents } from "@/lib/money";
import type { Params } from "@/lib/params";
import { dollarsInWords } from "@/lib/words";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({ params }: { params: Params }) {
  const { id } = await params;
  const payment = await getPaymentFull(id);
  if (!payment) return <NotFound what="payment" />;

  const [settings, charges, payments] = await Promise.all([
    getSettings(),
    chargesForLedger(payment.lease_id),
    paymentsForLedger(payment.lease_id),
  ]);
  const ledger = buildLedger(charges, payments, todayGA());
  const balanceAfter = ledger.rows.find((r) => r.id === id)?.balanceCents ?? null;
  const forCharge = payment.charge_id ? charges.find((c) => c.id === payment.charge_id) : null;
  const voided = payment.voided_at != null;
  const hasLandlord = settings.business_name || settings.phone || settings.mailing_address;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <PrintButton />
        <Link href={`/leases/${payment.lease_id}#ledger`} className={btn}>
          Back to the ledger
        </Link>
        {!hasLandlord && (
          <Link href="/settings" className="py-2 text-sm text-blue-700 underline">
            Add your name and phone to show them on receipts
          </Link>
        )}
      </div>

      <article className="relative rounded-lg border bg-white p-8 print:rounded-none print:border-0 print:p-0">
        {voided && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <span className="-rotate-12 rounded-lg border-8 border-red-600/40 px-8 py-2 text-8xl font-black text-red-600/40">
              VOID
            </span>
          </div>
        )}

        <header className="flex items-start justify-between gap-4 border-b pb-4">
          <div>
            <h1 className="text-3xl font-bold">Rent Receipt</h1>
            <p className="mt-1 text-sm text-gray-600">Receipt no. {payment.id.slice(0, 8).toUpperCase()}</p>
          </div>
          <div className="text-right text-sm">
            {settings.business_name && <div className="font-semibold">{settings.business_name}</div>}
            {settings.phone && <div>{settings.phone}</div>}
            {settings.mailing_address && <div className="whitespace-pre-line">{settings.mailing_address}</div>}
          </div>
        </header>

        {voided && (
          <p className="mt-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800">
            VOIDED{payment.voided_at ? ` on ${formatDateTime(payment.voided_at)}` : ""}: {payment.void_reason}
          </p>
        )}

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <div>
            <dt className="text-xs uppercase tracking-wide text-gray-500">Received from</dt>
            <dd className="mt-0.5 text-base">{payment.tenant_name}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-gray-500">Date paid</dt>
            <dd className="mt-0.5 text-base">{formatDate(payment.paid_on)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs uppercase tracking-wide text-gray-500">Property</dt>
            <dd className="mt-0.5 text-base">
              {payment.property_name} — {payment.property_address}
            </dd>
          </div>
          <div className="col-span-2 rounded-md bg-gray-50 p-4 print:border print:bg-white">
            <dt className="text-xs uppercase tracking-wide text-gray-500">Amount received</dt>
            <dd className="mt-0.5 text-3xl font-bold">{formatCents(payment.amount_cents)}</dd>
            <dd className="text-sm italic text-gray-700">{dollarsInWords(payment.amount_cents)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-gray-500">Method</dt>
            <dd className="mt-0.5 text-base">
              {METHOD_LABELS[payment.method] ?? payment.method}
              {payment.reference ? ` — ${payment.reference}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-gray-500">For</dt>
            <dd className="mt-0.5 text-base">{forCharge ? chargeDescription(forCharge) : "Rent payment (general)"}</dd>
          </div>
          {payment.note && (
            <div className="col-span-2">
              <dt className="text-xs uppercase tracking-wide text-gray-500">Note</dt>
              <dd className="mt-0.5 text-base">{payment.note}</dd>
            </div>
          )}
          {!voided && balanceAfter != null && (
            <div className="col-span-2 border-t pt-4">
              <dt className="text-xs uppercase tracking-wide text-gray-500">Lease balance after this payment</dt>
              <dd className="mt-0.5 text-xl font-semibold">{balanceText(balanceAfter)}</dd>
            </div>
          )}
        </dl>
      </article>
    </div>
  );
}
