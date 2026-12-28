// Filters are a plain GET form, so the filtered page can be bookmarked or shared.
import Link from "next/link";
import type { ReactNode } from "react";
import { btn, inputClass } from "./ui";

export function FilterBar({ resetHref, children }: { resetHref: string; children: ReactNode }) {
  return (
    <form method="get" className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border bg-white p-3">
      {children}
      <button type="submit" className={btn}>
        Apply
      </button>
      <Link href={resetHref} className="py-2 text-sm text-gray-600 underline">
        Reset
      </Link>
    </form>
  );
}

export function SearchFilter({ value, placeholder }: { value?: string; placeholder: string }) {
  return (
    <label className="block min-w-48 flex-1 text-xs text-gray-500">
      Search
      <input
        type="search"
        name="q"
        defaultValue={value ?? ""}
        placeholder={placeholder}
        className={`${inputClass} mt-1`}
      />
    </label>
  );
}

export function SelectFilter({
  name,
  label,
  value,
  options,
  allLabel = "All",
}: {
  name: string;
  label: string;
  value?: string;
  options: { value: string; label: string }[];
  /** Pass null to leave out the "All" choice. */
  allLabel?: string | null;
}) {
  return (
    <label className="block text-xs text-gray-500">
      {label}
      <select name={name} defaultValue={value ?? ""} className={`${inputClass} mt-1`}>
        {allLabel !== null && <option value="">{allLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SwitchFilter({
  name,
  label,
  checked,
}: {
  name: string;
  label: string;
  checked: boolean;
}) {
  return (
    <label className="flex items-center gap-2 py-2 text-sm text-gray-700">
      <input type="checkbox" name={name} value="1" defaultChecked={checked} className="h-4 w-4" />
      {label}
    </label>
  );
}
