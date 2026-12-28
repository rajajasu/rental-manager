"use client";

import { useActionState } from "react";
import { btn, ErrorBox, inputClass } from "./ui";
import type { FormState } from "@/lib/validation/common";

/** Picks an existing tenant to add to a lease as a co-tenant. */
export function AddCoTenantForm({
  action,
  options,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  options: { value: string; label: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, { errors: [], values: {} });
  if (options.length === 0) {
    return <p className="text-sm text-gray-500">No other tenants to add. Add the person under Tenants first.</p>;
  }
  return (
    <form action={formAction}>
      <ErrorBox errors={state.errors} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <select name="tenant_id" required defaultValue="" aria-label="Tenant to add" className={inputClass}>
          <option value="" disabled>
            Add a tenant…
          </option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <button type="submit" className={`${btn} shrink-0`} disabled={pending}>
          Add tenant
        </button>
      </div>
    </form>
  );
}
