import Link from "next/link";
import { ActionButton } from "@/components/confirm-controls";
import { EntityForm } from "@/components/entity-form";
import { StatusLine } from "@/components/billing-status";
import { Badge, btn, btnDanger, btnPrimary, Card, Flash, inputClass, PageHeader, Section } from "@/components/ui";
import { runCounts, runWhen } from "@/lib/billing";
import { formatDate, formatMonth, isValidDate, todayGA } from "@/lib/dates";
import {
  getBillingSettings,
  getBillingStatus,
  getRun,
  listRuns,
  openLateFeeReviews,
  previewBilling,
  type PreviewRow,
} from "@/lib/db/billing";
import { centsToInput, formatCents } from "@/lib/money";
import { CHARGE_TYPE_LABELS } from "@/lib/ledger";
import { pick, type SearchParams } from "@/lib/params";
import { dismissReview, runBillingNow, saveBillingSettingsAction, voidLateFee } from "./actions";

export const dynamic = "force-dynamic";

function PreviewTable({ rows }: { rows: PreviewRow[] }) {
  if (rows.length === 0) {
    return <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">Nothing to create. A run would add no charges.</p>;
  }
  const total = rows.reduce((t, r) => t + r.amount_cents, 0);
  return (
    <div className="overflow-x-auto rounded-lg border bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="px-3 py-2 font-medium">Lease</th>
            <th className="px-3 py-2 font-medium">Type</th>
            <th className="px-3 py-2 font-medium">Month</th>
            <th className="px-3 py-2 font-medium">Due</th>
            <th className="px-3 py-2 text-right font-medium">Amount</th>
            <th className="px-3 py-2 font-medium">Why</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.lease_id}-${r.type}-${r.period}`} className="border-t align-top">
              <td className="px-3 py-2">
                <Link href={`/leases/${r.lease_id}`} className="text-blue-700 hover:underline">
                  {r.property_name} – {r.tenant_name}
                </Link>
              </td>
              <td className="px-3 py-2">{CHARGE_TYPE_LABELS[r.type] ?? r.type}</td>
              <td className="whitespace-nowrap px-3 py-2">{formatMonth(r.period)}</td>
              <td className="whitespace-nowrap px-3 py-2">{formatDate(r.due_date)}</td>
              <td className="px-3 py-2 text-right">{formatCents(r.amount_cents)}</td>
              <td className="px-3 py-2 text-gray-600">{r.reason}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t bg-gray-50 font-semibold">
            <td className="px-3 py-2" colSpan={4}>
              {rows.length} {rows.length === 1 ? "charge" : "charges"}
            </td>
            <td className="px-3 py-2 text-right">{formatCents(total)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default async function BillingPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const today = todayGA();
  const previewParam = pick(sp, "preview");
  const dateParam = pick(sp, "date");
  const previewDate = dateParam && isValidDate(dateParam) ? dateParam : today;
  const ranId = pick(sp, "ran");

  const [{ status }, settings, runs, reviews, preview, ran] = await Promise.all([
    getBillingStatus(today),
    getBillingSettings(),
    listRuns(),
    openLateFeeReviews(),
    previewParam ? previewBilling(previewDate) : Promise.resolve(null),
    ranId ? getRun(ranId) : Promise.resolve(null),
  ]);

  const saved = pick(sp, "saved");
  return (
    <>
      <Flash code={saved} />
      <PageHeader title="Billing" />

      {ran && (
        <div
          role="status"
          className={`mb-4 rounded-md border px-4 py-2 text-sm ${
            ran.status === "success" ? "border-green-300 bg-green-50 text-green-800" : "border-red-300 bg-red-50 text-red-800"
          }`}
        >
          {ran.status === "success"
            ? `Billing ran for ${formatDate(ran.run_date)}: ${runCounts(ran)}.`
            : `Billing failed and nothing was changed: ${ran.error ?? "unknown error"}`}{" "}
          <Link href={`/billing/runs/${ran.id}`} className="font-medium underline">
            See the run
          </Link>
        </div>
      )}

      <StatusLine tone={status.tone} text={status.text} />
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <Link href="/billing?preview=1" className={btn}>
          Preview next run
        </Link>
        <ActionButton action={runBillingNow} className={btnPrimary}>
          Run now
        </ActionButton>
      </div>
      {!settings.auto_late_fees_enabled && (
        <p className="mt-2 text-sm text-gray-600">
          Automatic late fees are off, so previews and runs only create rent. Turn them on under Settings below.
        </p>
      )}

      {preview && (
        <Section title={`Preview – a run on ${formatDate(previewDate)} would create`}>
          <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
            <input type="hidden" name="preview" value="1" />
            <div>
              <label htmlFor="date" className="mb-1 block text-xs text-gray-600">
                Preview as of
              </label>
              <input id="date" name="date" type="date" defaultValue={previewDate} className={`${inputClass} w-auto`} />
            </div>
            <button type="submit" className={btn}>
              Update preview
            </button>
          </form>
          <PreviewTable rows={preview} />
          <p className="mt-2 text-xs text-gray-500">
            This is a preview only; nothing was created. Run now always uses today&apos;s date ({formatDate(today)}).
          </p>
        </Section>
      )}

      <Section title="Late fees to review">
        <div id="review" className="scroll-mt-4" />
        {reviews.length === 0 ? (
          <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">No late fees need a second look.</p>
        ) : (
          <ul className="divide-y rounded-lg border bg-white">
            {reviews.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 px-4 py-3 text-sm md:flex-row md:items-center md:justify-between">
                <span>
                  <Link href={`/leases/${r.lease_id}#ledger`} className="font-medium text-blue-700 hover:underline">
                    {r.property_name} – {r.tenant_name}
                  </Link>
                  : late fee of {formatCents(r.amount_cents)} for {formatMonth(r.period)}, but a payment of{" "}
                  {formatCents(r.payment_cents)} is dated {formatDate(r.paid_on)}, inside the grace period.
                </span>
                <span className="flex gap-2">
                  <ActionButton action={voidLateFee.bind(null, r.charge_id, "/billing")} className={btnDanger} confirm="Void this late fee?">
                    Void late fee
                  </ActionButton>
                  <ActionButton action={dismissReview.bind(null, r.id, "/billing")}>Dismiss</ActionButton>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Run history">
        {runs.length === 0 ? (
          <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">No runs yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Run date</th>
                  <th className="px-3 py-2 font-medium">Started</th>
                  <th className="px-3 py-2 font-medium">How</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium">Rent</th>
                  <th className="px-3 py-2 text-right font-medium">Late fees</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="whitespace-nowrap px-3 py-2">
                      <Link href={`/billing/runs/${r.id}`} className="text-blue-700 hover:underline">
                        {formatDate(r.run_date)}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">{runWhen(r.started_at, today)}</td>
                    <td className="px-3 py-2">{r.trigger === "schedule" ? "Schedule" : "Run now"}</td>
                    <td className="px-3 py-2">
                      <Badge tone={r.status === "success" ? "green" : r.status === "failed" ? "red" : "amber"}>
                        {r.status === "success" ? "Success" : r.status === "failed" ? "Failed" : "Running"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right">{r.rent_count}</td>
                    <td className="px-3 py-2 text-right">{r.late_fee_count}</td>
                    <td className="px-3 py-2 text-right">{formatCents(r.total_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Settings">
        <div id="settings" className="scroll-mt-4" />
        <Card className="mb-3 text-sm text-gray-700">
          Rent, due day, grace days and late fee come only from each lease&apos;s record. Check that a lease matches
          the signed lease before leaving automatic billing on for it.
        </Card>
        <EntityForm
          action={saveBillingSettingsAction}
          cancelHref="/billing"
          values={{
            auto_rent_enabled: settings.auto_rent_enabled ? "on" : "off",
            auto_late_fees_enabled: settings.auto_late_fees_enabled ? "on" : "off",
            prorate_partial_months: settings.prorate_partial_months ? "on" : "off",
            late_fee_min_unpaid: centsToInput(settings.late_fee_min_unpaid_cents) || "0.00",
          }}
          fields={[
            {
              name: "auto_rent_enabled",
              label: "Automatic rent charges",
              type: "select",
              required: true,
              options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }],
            },
            {
              name: "auto_late_fees_enabled",
              label: "Automatic late fees",
              type: "select",
              required: true,
              options: [{ value: "on", label: "On" }, { value: "off", label: "Off" }],
              hint: "Keep this off until the lease and late-fee terms have been reviewed (Phase 5).",
            },
            {
              name: "prorate_partial_months",
              label: "Prorate partial months",
              type: "select",
              required: true,
              options: [{ value: "on", label: "On (by days)" }, { value: "off", label: "Off (full month)" }],
            },
            {
              name: "late_fee_min_unpaid",
              label: "Minimum unpaid amount for a late fee",
              type: "money",
              required: true,
              hint: "$0.00 means any unpaid amount, following the lease.",
            },
          ]}
        />
      </Section>
    </>
  );
}
