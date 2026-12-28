// Small shared building blocks for the screens.
import Link from "next/link";
import type { ReactNode } from "react";

export const btn =
  "inline-flex items-center justify-center rounded-md border border-violet-200 bg-white px-3 py-2 text-sm font-medium text-violet-900 shadow-sm hover:border-violet-300 hover:bg-violet-50 disabled:opacity-50";
export const btnPrimary =
  "inline-flex items-center justify-center rounded-md border border-indigo-600 bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-md shadow-indigo-200 hover:border-indigo-700 hover:bg-indigo-700 disabled:opacity-50";
export const btnDanger =
  "inline-flex items-center justify-center rounded-md border border-red-600 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50";
export const inputClass =
  "w-full rounded-md border border-violet-200 bg-white px-3 py-2 text-sm text-violet-950 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200";

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function LinkButton({
  href,
  children,
  primary,
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <Link href={href} className={primary ? btnPrimary : btn}>
      {children}
    </Link>
  );
}

const FLASH: Record<string, string> = {
  "1": "Saved",
  archived: "Archived",
  unarchived: "Un-archived",
  activated: "Lease activated",
  ended: "Lease ended",
  voided: "Expense voided",
  uploaded: "File uploaded",
  latefee: "Late fee voided",
  cotenant: "Tenant added to the lease",
  "cotenant-removed": "Co-tenant removed",
};

export function Flash({ code }: { code?: string | string[] }) {
  const key = Array.isArray(code) ? code[0] : code;
  if (!key || !FLASH[key]) return null;
  return (
    <div role="status" className="mb-4 rounded-md border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-800">
      {FLASH[key]}
    </div>
  );
}

export function ErrorBox({ errors }: { errors: string[] }) {
  if (errors.length === 0) return null;
  return (
    <div role="alert" className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
      <ul className="list-disc pl-5">
        {errors.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </div>
  );
}

export function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-violet-100/80 bg-white p-4 shadow-[0_8px_24px_rgba(76,29,149,0.07)] ${className}`}>{children}</div>;
}

/** Label/value pairs on a detail page. Empty values show a dash. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs uppercase tracking-wide text-gray-500">{label}</dt>
          <dd className="mt-0.5 text-sm break-words">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

const BADGE_TONES = {
  gray: "bg-gray-100 text-gray-700",
  green: "bg-green-100 text-green-800",
  amber: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-800",
  blue: "bg-blue-100 text-blue-800",
} as const;

export function Badge({
  children,
  tone = "gray",
}: {
  children: ReactNode;
  tone?: keyof typeof BADGE_TONES;
}) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${BADGE_TONES[tone]}`}>
      {children}
    </span>
  );
}

const PRIORITY_TONE = { low: "gray", medium: "blue", high: "amber", emergency: "red" } as const;
export function PriorityBadge({ priority }: { priority: string }) {
  const tone = PRIORITY_TONE[priority as keyof typeof PRIORITY_TONE] ?? "gray";
  return <Badge tone={tone}>{priority.charAt(0).toUpperCase() + priority.slice(1)}</Badge>;
}

export function ArchivedBadge() {
  return <Badge>Archived</Badge>;
}

export function Empty({ message, addHref, addLabel }: { message: string; addHref?: string; addLabel?: string }) {
  return (
    <Card className="py-8 text-center">
      <p className="mb-3 text-gray-600">{message}</p>
      {addHref && (
        <LinkButton href={addHref} primary>
          {addLabel ?? "Add"}
        </LinkButton>
      )}
    </Card>
  );
}

export function NotFound({ what }: { what: string }) {
  return (
    <Card className="py-8 text-center">
      <p className="mb-3 text-gray-700">That {what} could not be found.</p>
      <LinkButton href="/">Back to the dashboard</LinkButton>
    </Card>
  );
}

export function Money({ cents, negativeRed }: { cents: number; negativeRed?: boolean }) {
  const text = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
  return <span className={negativeRed && cents < 0 ? "text-red-700" : undefined}>{text}</span>;
}

export type RowItem = { key: string; href?: string; left: ReactNode; right?: ReactNode };

/** A compact list of related records on a detail page. */
export function RowList({ items, empty }: { items: RowItem[]; empty: string }) {
  if (items.length === 0) {
    return <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">{empty}</p>;
  }
  return (
    <ul className="divide-y rounded-lg border bg-white">
      {items.map((i) => {
        const inner = (
          <div className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
            <span>{i.left}</span>
            {i.right && <span className="text-right text-gray-600">{i.right}</span>}
          </div>
        );
        return (
          <li key={i.key}>
            {i.href ? (
              <Link href={i.href} className="block hover:bg-gray-50">
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}
