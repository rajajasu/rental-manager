"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { WarningBox } from "./payment-form";
import { btn, btnPrimary, ErrorBox, inputClass } from "./ui";
import { dueDateIn, formatMonth } from "@/lib/dates";
import { centsToInput } from "@/lib/money";
import type { Values, WarnState } from "@/lib/validation/common";

export type ChargeLease = {
  rentCents: number;
  lateFeeCents: number | null;
  depositCents: number;
  dueDay: number;
};

export function ChargeForm({
  action,
  values,
  leaseLabel,
  lease,
  cancelHref,
}: {
  action: (prev: WarnState, fd: FormData) => Promise<WarnState>;
  values: Values;
  leaseLabel: string;
  lease: ChargeLease;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, { errors: [], warnings: [], values });
  const [type, setType] = useState(values.type || "rent");
  const [amount, setAmount] = useState(values.amount ?? "");
  const [period, setPeriod] = useState(values.period ?? "");
  const [dueDate, setDueDate] = useState(values.due_date ?? "");
  const [description, setDescription] = useState(values.description ?? "");
  const needsPeriod = type === "rent" || type === "late_fee";

  function describe(t: string, p: string): string {
    if (t === "deposit") return "Security deposit";
    if (t === "other") return "";
    return p ? `${t === "rent" ? "Rent" : "Late fee"} – ${formatMonth(p)}` : "";
  }

  function defaultAmount(t: string): string {
    if (t === "rent") return centsToInput(lease.rentCents);
    if (t === "late_fee") return centsToInput(lease.lateFeeCents);
    if (t === "deposit") return centsToInput(lease.depositCents);
    return "";
  }

  function onType(t: string) {
    setType(t);
    setAmount(defaultAmount(t));
    setDescription(describe(t, period));
  }

  function onPeriod(p: string) {
    setPeriod(p);
    if (p && type === "rent") setDueDate(dueDateIn(p, lease.dueDay));
    setDescription(describe(type, p));
  }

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
          <label htmlFor="type" className="mb-1 block text-sm font-medium">
            Type <span className="text-red-600">*</span>
          </label>
          <select id="type" name="type" required value={type} onChange={(e) => onType(e.target.value)} className={inputClass}>
            <option value="rent">Rent</option>
            {lease.lateFeeCents != null && <option value="late_fee">Late fee</option>}
            <option value="deposit">Deposit</option>
            <option value="other">Other</option>
          </select>
          {lease.lateFeeCents == null && (
            <p className="mt-1 text-xs text-gray-500">This lease has no late fee, so late fees can&apos;t be added.</p>
          )}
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
        </div>
        {needsPeriod && (
          <div>
            <label htmlFor="period" className="mb-1 block text-sm font-medium">
              Month <span className="text-red-600">*</span>
            </label>
            <input
              id="period"
              name="period"
              type="month"
              required
              value={period}
              onChange={(e) => onPeriod(e.target.value)}
              className={inputClass}
            />
          </div>
        )}
        <div>
          <label htmlFor="due_date" className="mb-1 block text-sm font-medium">
            Due date <span className="text-red-600">*</span>
          </label>
          <input
            id="due_date"
            name="due_date"
            type="date"
            required
            value={dueDate}
            onChange={(e) => {
              setDueDate(e.target.value);
              if (needsPeriod && !period && e.target.value) onPeriod(e.target.value.slice(0, 7));
            }}
            className={inputClass}
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="description" className="mb-1 block text-sm font-medium">
            Description {type === "other" && <span className="text-red-600">*</span>}
          </label>
          <input
            id="description"
            name="description"
            type="text"
            required={type === "other"}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>
      <div className="mt-6 flex gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>
          {pending ? "Saving…" : "Add charge"}
        </button>
        <Link href={cancelHref} className={btn}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
