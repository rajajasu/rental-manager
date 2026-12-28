import Link from "next/link";
import { Card, LinkButton, Money, PageHeader, Section } from "@/components/ui";
import { StatusLine } from "@/components/billing-status";
import { getBillingStatus } from "@/lib/db/billing";
import { daysBetween, formatDate, periodOf, relativeDays, todayGA } from "@/lib/dates";
import { getDashboard } from "@/lib/db/dashboard";

export const dynamic = "force-dynamic";

function Tile({
  label,
  href,
  children,
  note,
  tone = "violet",
}: {
  label: string;
  href?: string;
  children: React.ReactNode;
  note?: React.ReactNode;
  tone?: "violet" | "teal" | "amber" | "coral" | "indigo";
}) {
  const tones = {
    violet: "border-violet-200 bg-gradient-to-br from-violet-50 to-white",
    teal: "border-teal-200 bg-gradient-to-br from-teal-50 to-white",
    amber: "border-amber-200 bg-gradient-to-br from-amber-50 to-white",
    coral: "border-orange-200 bg-gradient-to-br from-orange-50 to-white",
    indigo: "border-indigo-200 bg-gradient-to-br from-indigo-50 to-white",
  };
  const body = (
    <Card className={`${tones[tone]} ${href ? "h-full transition-transform hover:-translate-y-0.5" : "h-full"}`}>
      <div className="text-xs uppercase tracking-wide text-violet-700/70">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-violet-950">{children}</div>
      {note && <div className="mt-1 text-sm">{note}</div>}
    </Card>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

export default async function DashboardPage() {
  const today = todayGA();
  const [d, billing] = await Promise.all([getDashboard(today), getBillingStatus(today)]);
  const net = d.incomeYtd - d.expensesYtd;
  const pct = d.propertiesActive === 0 ? 0 : Math.round((d.propertiesOccupied / d.propertiesActive) * 100);

  return (
    <>
      <PageHeader title="Dashboard">
        <LinkButton href="/payments/new" primary>
          + Payment
        </LinkButton>
      </PageHeader>
      <p className="-mt-2 mb-4 text-sm text-gray-500">Today is {formatDate(today)}.</p>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link href="/billing" className="block">
          <StatusLine tone={billing.status.tone} text={billing.status.text} />
        </Link>
        {billing.reviewCount > 0 && (
          <Link href="/billing#review" className="text-sm font-medium text-blue-700 hover:underline">
            Late fees to review ({billing.reviewCount})
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Rent expected (this month)" href="/leases" tone="violet">
          <Money cents={d.rentExpected} />
        </Tile>
        <Tile label="Collected (this month)" href={`/rent?month=${periodOf(today)}`} tone="teal">
          <Money cents={d.collected} />
        </Tile>
        <Tile label="Outstanding" href="/rent?tab=owes" tone="coral">
          <Money cents={d.outstanding} />
        </Tile>
        <Tile label="Occupancy" href="/properties" tone="indigo">
          {d.propertiesOccupied} of {d.propertiesActive} · {pct}%
        </Tile>
        <Tile
          label="Open maintenance"
          href="/maintenance"
          tone="amber"
          note={d.urgentMaintenance > 0 ? <span className="text-red-700">{d.urgentMaintenance} urgent</span> : undefined}
        >
          {d.openMaintenance}
        </Tile>
        <Tile label="Income (year to date)" href="/leases?status=all" tone="teal">
          <Money cents={d.incomeYtd} />
        </Tile>
        <Tile label="Expenses (year to date)" href="/expenses" tone="amber">
          <Money cents={d.expensesYtd} />
        </Tile>
        <Tile label="Net (year to date)" tone="violet">
          <span className={net < 0 ? "text-red-700" : undefined}>
            <Money cents={net} />
          </span>
        </Tile>
      </div>

      <Section title="Coming up (next 60 days)">
        {d.comingUp.length === 0 ? (
          <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">Nothing due in the next 60 days.</p>
        ) : (
          <ul className="divide-y rounded-lg border bg-white">
            {d.comingUp.map((c, i) => (
              <li key={`${c.href}-${c.kind}-${i}`}>
                <Link href={c.href} className="flex items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-gray-50">
                  <span>{c.label}</span>
                  <span className="text-right text-gray-600">
                    {formatDate(c.date)} · {relativeDays(daysBetween(today, c.date))}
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
