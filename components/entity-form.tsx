"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { btn, btnPrimary, ErrorBox, inputClass } from "./ui";
import type { FormState, Values } from "@/lib/validation/common";

export type FieldSpec = {
  name: string;
  label: string;
  type?: "text" | "email" | "tel" | "date" | "month" | "money" | "number" | "textarea" | "select" | "file";
  required?: boolean;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  hint?: string;
  placeholder?: string;
  wide?: boolean;
  /** Shown but can't be changed; it isn't submitted with the form. */
  readOnly?: boolean;
  /** A month field that copies the month of this date field until it already has a saved value or is edited. */
  followsField?: string;
  accept?: string;
  requiredWhen?: { name: string; value: string };
};

export function EntityForm({
  action,
  fields,
  values,
  cancelHref,
  notice,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  fields: FieldSpec[];
  values: Values;
  cancelHref: string;
  notice?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { errors: [], values });
  const v = state.values;
  const [dependentValues, setDependentValues] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(v).map(([key, value]) => [key, String(value ?? "")]))
  );

  // Keeps "follower" month fields in step with the date field they follow.
  function syncFollowers(e: React.FormEvent<HTMLFormElement>) {
    const target = e.target as HTMLInputElement;
    if (target.name) setDependentValues((current) => ({ ...current, [target.name]: target.value }));
    for (const f of fields) {
      if (f.name === target.name) target.dataset.edited = "1";
      if (f.followsField !== target.name) continue;
      const follower = e.currentTarget.elements.namedItem(f.name) as HTMLInputElement | null;
      if (follower && follower.defaultValue === "" && !follower.dataset.edited) {
        follower.value = /^\d{4}-\d{2}-\d{2}$/.test(target.value) ? target.value.slice(0, 7) : "";
      }
    }
  }

  return (
    <form action={formAction} onChange={syncFollowers} className="rounded-lg border bg-white p-4">
      <ErrorBox errors={state.errors} />
      {notice && <p className="mb-4 rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">{notice}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {fields.map((f) => (
          <div key={f.name} className={f.wide || f.type === "textarea" ? "md:col-span-2" : undefined}>
            <label htmlFor={f.name} className="mb-1 block text-sm font-medium">
              {f.label}
              {f.required && <span className="text-red-600"> *</span>}
              {f.requiredWhen && dependentValues[f.requiredWhen.name] === f.requiredWhen.value && (
                <span className="text-red-600"> *</span>
              )}
            </label>
            <Control
              spec={f}
              value={f.readOnly ? (values[f.name] ?? "") : (v[f.name] ?? "")}
              conditionalRequired={
                f.requiredWhen
                  ? dependentValues[f.requiredWhen.name] === f.requiredWhen.value
                  : false
              }
            />
            {f.hint && <p className="mt-1 text-xs text-gray-500">{f.hint}</p>}
          </div>
        ))}
      </div>
      <div className="mt-6 flex gap-2">
        <button type="submit" className={btnPrimary} disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        <Link href={cancelHref} className={btn}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

function Control({
  spec: f,
  value,
  conditionalRequired,
}: {
  spec: FieldSpec;
  value: string;
  conditionalRequired: boolean;
}) {
  if (f.readOnly) {
    return (
      <input
        id={f.name}
        type="text"
        value={value}
        readOnly
        disabled
        className="w-full rounded-md border border-gray-200 bg-gray-100 px-3 py-2 text-sm text-gray-600"
      />
    );
  }
  const common = {
    id: f.name,
    name: f.name,
    className: inputClass,
    required: f.required || conditionalRequired,
  };
  switch (f.type) {
    case "file":
      return (
        <input
          {...common}
          type="file"
          accept={f.accept}
          className={`${inputClass} file:mr-3 file:border-0 file:bg-violet-100 file:px-3 file:py-1 file:text-violet-900`}
        />
      );
    case "textarea":
      return <textarea {...common} rows={3} defaultValue={value} key={value} />;
    case "select": {
      // One flat list with a key on every entry; repeated values are shown once.
      const seen = new Set<string>();
      const choices = [
        ...(!f.required || !value ? [{ value: "", label: f.required ? "Select…" : "—" }] : []),
        ...(f.options ?? []),
      ].filter((o) => !seen.has(o.value) && seen.add(o.value));
      return (
        <select {...common} defaultValue={value} key={value}>
          {choices.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    }
    case "money":
      return (
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-2 text-sm text-gray-500">$</span>
          <input
            {...common}
            type="text"
            inputMode="decimal"
            className={`${inputClass} pl-7`}
            defaultValue={value}
            key={value}
            placeholder={f.placeholder ?? "0.00"}
          />
        </div>
      );
    case "number":
      return (
        <input {...common} type="number" min={f.min} max={f.max} defaultValue={value} key={value} />
      );
    case "date":
    case "month":
    case "email":
    case "tel":
      return <input {...common} type={f.type} defaultValue={value} key={value} placeholder={f.placeholder} />;
    default:
      return <input {...common} type="text" defaultValue={value} key={value} placeholder={f.placeholder} />;
  }
}
