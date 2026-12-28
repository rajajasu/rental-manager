// Lease ledger display: a table on a computer, one card per row on a phone.
import Link from "next/link";
import { Badge, Card, Money } from "./ui";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import type { AuditEntry } from "@/lib/db/ledger";
import type { Ledger, LedgerRow } from "@/lib/ledger";

/** "$1,450.00", or "Credit $50.00" when the lease has been overpaid. */
export function balanceText(cents: number): string {
  return cents < 0 ? `Credit ${formatCents(-cents)}` : formatCents(cents);
}

export function BalanceSummary({ ledger }: { ledger: Ledger }) {
  const owed = ledger.balanceCents > 0;
  return (
    <Card className="mb-3">
      <div className="grid grid-cols-3 gap-3 text-center sm:text-left">
        <div>
          <div className="text-xs uppercase tracking-wide text-gray-500">Charged</div>
          <div className="text-lg font-semibold"><Money cents={ledger.chargedCents} /></div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wide text-gray-500">Paid</div>
          <div className="text-lg font-semibold"><Money cents={ledger.paidCents} /></div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wide text-gray-500">
            {ledger.balanceCents < 0 ? "Credit" : "Balance"}
          </div>
          <div className={`text-2xl font-bold ${owed ? "text-red-700" : "text-green-700"}`}>
            {ledger.balanceCents < 0 ? formatCents(-ledger.balanceCents) : formatCents(ledger.balanceCents)}
          </div>
        </div>
      </div>
    </Card>
  );
}

function describeAudit(e: AuditEntry): string {
  if (e.action === "insert") return "Entered";
  if (e.action === "void") return `Voided${e.new_data?.void_reason ? ` – ${String(e.new_data.void_reason)}` : ""}`;
  const changed = Object.keys(e.new_data ?? {}).filter(
    (k) => k !== "updated_at" && JSON.stringify(e.new_data?.[k]) !== JSON.stringify(e.old_data?.[k]),
  );
  return `Changed: ${changed.length ? changed.join(", ") : "nothing visible"}`;
}

function StatusBadge({ row }: { row: LedgerRow }) {
  const auto = row.autoRunId ? (
    <Link href={`/billing/runs/${row.autoRunId}`} title="Created by automatic billing. Open the run." className="mr-1">
      <Badge tone="blue">Auto</Badge>
    </Link>
  ) : null;
  const s = row.status;
  if (!s) return auto;
  const badge =
    s.label === "Paid" ? (
      <Badge tone="green">Paid</Badge>
    ) : s.label === "Upcoming" ? (
      <Badge tone="blue">Upcoming</Badge>
    ) : s.label === "Part paid" ? (
      <Badge tone="amber">Part paid ({formatCents(s.leftCents)} left)</Badge>
    ) : (
      <Badge tone="red">Unpaid</Badge>
    );
  return (
    <>
      {auto}
      {badge}
    </>
  );
}

function RowActions({ row, history }: { row: LedgerRow; history: AuditEntry[] }) {
  const base = row.kind === "payment" ? "payments" : "charges";
  const link = "text-blue-700 hover:underline";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {!row.voided && (
        <Link href={`/${base}/${row.id}/void`} className={link}>
          Void
        </Link>
      )}
      {row.kind === "payment" && (
        <Link href={`/payments/${row.id}/receipt`} className={link}>
          Receipt
        </Link>
      )}
      <details>
        <summary className={`cursor-pointer ${link}`}>History</summary>
        <ul className="mt-1 space-y-0.5 rounded-md bg-gray-50 p-2 text-xs text-gray-700">
          {history.length === 0 && <li>No history recorded.</li>}
          {history.map((h, i) => (
            <li key={i}>
              {formatDateTime(h.changed_at)} · {describeAudit(h)}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function LedgerView({
  ledger,
  history,
  highlightId,
}: {
  ledger: Ledger;
  history: Map<string, AuditEntry[]>;
  highlightId?: string;
}) {
  if (ledger.rows.length === 0) {
    return <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">No charges or payments yet.</p>;
  }
  const rowClass = (r: LedgerRow) =>
    r.voided ? "bg-gray-50 text-gray-400" : r.id === highlightId ? "bg-yellow-50" : "";
  const voidedNote = (r: LedgerRow) =>
    r.voided ? (
      <div className="text-xs">
        Voided {r.voidedOn ? formatDate(r.voidedOn) : ""}
        {r.voidReason ? ` – ${r.voidReason}` : ""}
      </div>
    ) : null;

  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Description</th>
              <th className="px-3 py-2 text-right font-medium">Charge</th>
              <th className="px-3 py-2 text-right font-medium">Payment</th>
              <th className="px-3 py-2 text-right font-medium">Balance</th>
              <th className="px-3 py-2 font-medium"> </th>
            </tr>
          </thead>
          <tbody>
            {ledger.rows.map((r) => (
              <tr key={r.id} className={`border-t align-top ${rowClass(r)}`}>
                <td className="whitespace-nowrap px-3 py-2">{formatDate(r.date)}</td>
                <td className="px-3 py-2">
                  <span className={r.voided ? "line-through" : undefined}>{r.description}</span>{" "}
                  <StatusBadge row={r} />
                  {voidedNote(r)}
                </td>
                <td className={`px-3 py-2 text-right ${r.voided ? "line-through" : ""}`}>
                  {r.chargeCents != null ? formatCents(r.chargeCents) : ""}
                </td>
                <td className={`px-3 py-2 text-right ${r.voided ? "line-through" : ""}`}>
                  {r.paymentCents != null ? formatCents(r.paymentCents) : ""}
                </td>
                <td className="px-3 py-2 text-right font-semibold">
                  {r.balanceCents != null ? balanceText(r.balanceCents) : ""}
                </td>
                <td className="px-3 py-2">
                  <RowActions row={r} history={history.get(r.id) ?? []} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2 md:hidden">
        {ledger.rows.map((r) => (
          <li key={r.id} className={`rounded-lg border bg-white p-3 ${rowClass(r)}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs text-gray-500">{formatDate(r.date)}</div>
                <div className={`text-sm font-medium ${r.voided ? "line-through" : ""}`}>{r.description}</div>
                <StatusBadge row={r} />
                {voidedNote(r)}
              </div>
              <div className="text-right">
                <div className={`font-semibold ${r.voided ? "line-through" : ""}`}>
                  {r.kind === "charge" ? "+" : "−"}
                  {formatCents((r.chargeCents ?? r.paymentCents) as number)}
                </div>
                {r.balanceCents != null && (
                  <div className="text-xs text-gray-600">Balance {balanceText(r.balanceCents)}</div>
                )}
              </div>
            </div>
            <div className="mt-2">
              <RowActions row={r} history={history.get(r.id) ?? []} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
