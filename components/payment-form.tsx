"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { btn, btnPrimary, ErrorBox, inputClass } from "./ui";
import { centsToInput } from "@/lib/money";
import type { Values, WarnState } from "@/lib/validation/common";

export function WarningBox({ warnings, cancelHref, pending }: { warnings: string[]; cancelHref: string; pending: boolean }) {
  if (warnings.length === 0) return null;
  return (
    <div role="alert" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <ul className="list-disc pl-5">
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <button type="submit" name="confirmed" value="1" className={btnPrimary} disabled={pending}>
          Continue anyway
        </button>
        <Link href={cancelHref} className={btn}>
          Cancel
        </Link>
      </div>
    </div>
  );
}

export function PaymentForm({
  action,
  values,
  leaseLabel,
  cancelHref,
  balanceCents,
  charges,
  today,
}: {
  action: (prev: WarnState, fd: FormData) => Promise<WarnState>;
  values: Values;
  leaseLabel: string;
  cancelHref: string;
  balanceCents: number;
  charges: { value: string; label: string }[];
  today: string;
}) {
  const [state, formAction, pending] = useActionState(action, { errors: [], warnings: [], values });
  const [amount, setAmount] = useState(values.amount ?? "");
  const [method, setMethod] = useState(values.method ?? "check");
  const refRequired = method === "check" || method === "bank_transfer";

  return (
    <form action={formAction} className="rounded-lg border bg-white p-4">
      <ErrorBox errors={state.errors} />
      <WarningBox warnings={state.warnings} cancelHref={cancelHref} pending={pending} />
      <input type="hidden" name="lease_id" value={values.lease_id} />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <div className="mb-1 text-sm font-medium">Lease</div>
          <div className="rounded-md bg-gray-50 px-3 py-2 text-sm">{leaseLabel}</div>
        </div>
        <div>
          <label htmlFor="amount" className="mb-1 block text-sm font-medium">
            Amount <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-2 text-sm text-gray-500">$</span>
            <input
              id="amount"
              name="amount"
              type="text"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className={`${inputClass} pl-7`}
            />
          </div>
          {balanceCents > 0 && (
            <button
              type="button"
              onClick={() => setAmount(centsToInput(balanceCents))}
              className="mt-1 text-xs text-blue-700 underline"
            >
              Pay full balance (${centsToInput(balanceCents)})
            </button>
          )}
        </div>
        <div>
          <label htmlFor="paid_on" className="mb-1 block text-sm font-medium">
            Date paid <span className="text-red-600">*</span>
          </label>
          <input
            id="paid_on"
            name="paid_on"
            type="date"
            required
            max={today}
            defaultValue={state.values.paid_on ?? today}
            key={state.values.paid_on}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="method" className="mb-1 block text-sm font-medium">
            Method <span className="text-red-600">*</span>
          </label>
          <select
            id="method"
            name="method"
            required
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className={inputClass}
          >
            <option value="check">Check</option>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label htmlFor="reference" className="mb-1 block text-sm font-medium">
            Reference {refRequired && <span className="text-red-600">*</span>}
          </label>
          <input
            id="reference"
            name="reference"
            type="text"
            required={refRequired}
            defaultValue={state.values.reference ?? ""}
            key={state.values.reference}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-500">Check number, or Zelle/ACH confirmation.</p>
        </div>
        <div>
          <label htmlFor="charge_id" className="mb-1 block text-sm font-medium">
            For charge
          </label>
          <select id="charge_id" name="charge_id" defaultValue={state.values.charge_id ?? ""} key={state.values.charge_id} className={inputClass}>
            <option value="">General payment</option>
            {charges.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="note" className="mb-1 block text-sm font-medium">
            Note
          </label>
          <input id="note" name="note" type="text" defaultValue={state.values.note ?? ""} key={state.values.note} className={inputClass} />
        </div>
      </div>
      <div className="mt-6 flex gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>
          {pending ? "Saving…" : "Record payment"}
        </button>
        <Link href={cancelHref} className={btn}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
