"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { btn, btnDanger, inputClass } from "./ui";

export type VoidEntryState = { error: string | null };

export function VoidEntryForm({
  action,
  reasons,
  cancelHref,
  noun,
}: {
  action: (prev: VoidEntryState, fd: FormData) => Promise<VoidEntryState>;
  reasons: readonly string[];
  cancelHref: string;
  noun: string;
}) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  const [reason, setReason] = useState("");
  return (
    <form action={formAction} className="rounded-lg border bg-white p-4">
      {state.error && (
        <p role="alert" className="mb-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {state.error}
        </p>
      )}
      <label htmlFor="reason" className="mb-1 block text-sm font-medium">
        Reason <span className="text-red-600">*</span>
      </label>
      <select
        id="reason"
        name="reason"
        required
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className={inputClass}
      >
        <option value="">Select a reason…</option>
        {reasons.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <label htmlFor="details" className="mb-1 mt-4 block text-sm font-medium">
        Details {reason === "Other" && <span className="text-red-600">*</span>}
      </label>
      <input
        id="details"
        name="details"
        type="text"
        required={reason === "Other"}
        placeholder={reason === "Other" ? "Please explain" : "Optional"}
        className={inputClass}
      />
      <div className="mt-6 flex gap-2">
        <button
          type="submit"
          className={btnDanger}
          disabled={pending}
          onClick={(e) => {
            if (!window.confirm(`Void this ${noun}? This can't be undone.`)) e.preventDefault();
          }}
        >
          Void {noun}
        </button>
        <Link href={cancelHref} className={btn}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
