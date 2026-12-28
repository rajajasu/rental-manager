"use client";

import { useActionState } from "react";
import { btnDanger, inputClass } from "./ui";

export type VoidState = { error: string | null };

export function VoidForm({
  action,
}: {
  action: (prev: VoidState, fd: FormData) => Promise<VoidState>;
}) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  return (
    <form action={formAction} className="rounded-lg border bg-white p-4">
      <label htmlFor="reason" className="mb-1 block text-sm font-medium">
        Void this expense <span className="text-red-600">*</span>
      </label>
      <p className="mb-2 text-xs text-gray-500">
        Expenses can&apos;t be deleted. A voided expense stays on record but isn&apos;t counted in totals.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="reason" name="reason" required placeholder="Reason, e.g. duplicate entry" className={inputClass} />
        <button
          type="submit"
          className={btnDanger}
          disabled={pending}
          onClick={(e) => {
            if (!window.confirm("Void this expense? This can't be undone.")) e.preventDefault();
          }}
        >
          Void
        </button>
      </div>
      {state.error && (
        <p role="alert" className="mt-2 rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
    </form>
  );
}
