import Link from "next/link";
import { DataList } from "@/components/data-list";
import { FilterBar, SelectFilter, SwitchFilter } from "@/components/filter-bar";
import { btnPrimary, Empty, inputClass, LinkButton, Money, PageHeader } from "@/components/ui";
import { daysBetween, formatDate, formatMonth, periodOf, relativeDays, todayGA } from "@/lib/dates";
import { propertyOptions } from "@/lib/db/lookups";
import { chargesForLedger, listPayments, owingLeases, paymentsForLedger } from "@/lib/db/ledger";
import { METHOD_LABELS, oldestUnpaid } from "@/lib/ledger";
import { formatCents } from "@/lib/money";
import { pick, type SearchParams } from "@/lib/params";
import { METHODS } from "@/lib/validation/payments";

export const dynamic = "force-dynamic";

export default async function RentPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const tab = pick(sp, "tab") === "owes" ? "owes" : "payments";
  const today = todayGA();

  const tabClass = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm ${active ? "bg-blue-600 text-white" : "border bg-white text-gray-700 hover:bg-gray-50"}`;

  return (
    <>
      <PageHeader title="Rent">
        <LinkButton href="/payments/new" primary>
          + Payment
        </LinkButton>
      </PageHeader>
      <div className="mb-4 flex gap-2">
        <Link href="/rent" className={tabClass(tab === "payments")}>
          Payments
        </Link>
        <Link href="/rent?tab=owes" className={tabClass(tab === "owes")}>
          Who owes
        </Link>
      </div>
      {tab === "owes" ? <WhoOwes today={today} /> : <Payments sp={sp} today={today} />}
    </>
  );
}

async function Payments({ sp, today }: { sp: Record<string, string | string[] | undefined>; today: string }) {
  const allMonths = pick(sp, "all_months") === "1";
  const monthParam = pick(sp, "month");
  const month = allMonths ? null : monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : periodOf(today);
  const propertyId = pick(sp, "property_id");
  const method = pick(sp, "method");
  const showVoided = pick(sp, "voided") === "1";

  const [{ rows, byMethod, total }, properties] = await Promise.all([
    listPayments({ month, propertyId, method, showVoided }),
    propertyOptions(),
  ]);

  return (
    <>
      <FilterBar resetHref="/rent">
        <label className="block text-xs text-gray-500">
          Month
          <input type="month" name="month" defaultValue={month ?? periodOf(today)} className={`${inputClass} mt-1`} />
        </label>
        <SwitchFilter name="all_months" label="All months" checked={allMonths} />
        <SelectFilter
          name="property_id"
          label="Property"
          value={propertyId}
          options={properties}
          allLabel="All properties"
        />
        <SelectFilter
          name="method"
          label="Method"
          value={method}
          options={METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m] }))}
          allLabel="All methods"
        />
        <SwitchFilter name="voided" label="Show voided" checked={showVoided} />
      </FilterBar>

      {rows.length === 0 ? (
        <Empty
          message={`No payments found${month ? ` for ${formatMonth(month)}` : ""}.`}
          addHref="/payments/new"
          addLabel="Record payment"
        />
      ) : (
        <DataList
          columns={["Date", "Property", "Tenant", "Method", "Reference", "Amount"]}
          footer={
            <>
              Total: {formatCents(total)}
              {byMethod.length > 0 && (
                <span className="ml-2 font-normal text-gray-600">
                  ({byMethod.map((m) => `${METHOD_LABELS[m.method] ?? m.method} ${formatCents(m.total)}`).join(" · ")})
                </span>
              )}
            </>
          }
          rows={rows.map((r) => ({
            id: r.id,
            href: `/payments/${r.id}/receipt`,
            archived: r.voided,
            label: "Voided",
            cells: [
              formatDate(r.paid_on),
              r.property_name,
              r.tenant_name,
              METHOD_LABELS[r.method] ?? r.method,
              r.reference ?? "—",
              <span key="a" className={r.voided ? "line-through" : undefined}>
                <Money cents={r.amount_cents} />
              </span>,
            ],
          }))}
        />
      )}
    </>
  );
}

async function WhoOwes({ today }: { today: string }) {
  const owing = await owingLeases();
  if (owing.length === 0) {
    return <Empty message="Nobody owes anything right now." />;
  }
  const oldest = await Promise.all(
    owing.map(async (o) => {
      const [c, p] = await Promise.all([chargesForLedger(o.lease_id), paymentsForLedger(o.lease_id)]);
      return oldestUnpaid(c, p, today);
    }),
  );

  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-2 font-medium">Property</th>
              <th className="px-4 py-2 font-medium">Tenant</th>
              <th className="px-4 py-2 font-medium">Balance</th>
              <th className="px-4 py-2 font-medium">Oldest unpaid charge</th>
              <th className="px-4 py-2 font-medium"> </th>
            </tr>
          </thead>
          <tbody>
            {owing.map((o, i) => (
              <tr key={o.lease_id} className="border-t">
                <td className="px-4 py-2">
                  <Link href={`/leases/${o.lease_id}#ledger`} className="font-medium text-blue-700 hover:underline">
                    {o.property_name}
                  </Link>
                </td>
                <td className="px-4 py-2">{o.tenant_name}</td>
                <td className="px-4 py-2 font-semibold text-red-700">
                  <Money cents={o.balance_cents} />
                </td>
                <td className="px-4 py-2">{oldestText(oldest[i], today)}</td>
                <td className="px-4 py-2 text-right">
                  <Link href={`/payments/new?lease_id=${o.lease_id}`} className={btnPrimary}>
                    Record payment
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-2 md:hidden">
        {owing.map((o, i) => (
          <li key={o.lease_id} className="rounded-lg border bg-white p-3">
            <Link href={`/leases/${o.lease_id}#ledger`} className="font-medium text-blue-700">
              {o.property_name}
            </Link>
            <div className="text-sm text-gray-600">{o.tenant_name}</div>
            <div className="mt-1 flex justify-between text-sm">
              <span className="font-semibold text-red-700">
                <Money cents={o.balance_cents} />
              </span>
              <span className="text-gray-600">{oldestText(oldest[i], today)}</span>
            </div>
            <Link href={`/payments/new?lease_id=${o.lease_id}`} className={`${btnPrimary} mt-2 w-full`}>
              Record payment
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function oldestText(o: { date: string } | null, today: string): string {
  if (!o) return "—";
  return `${formatDate(o.date)} (${relativeDays(daysBetween(today, o.date))})`;
}
