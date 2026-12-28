// One card per record on a phone, one table on a computer.
import Link from "next/link";
import type { ReactNode } from "react";

export type ListRow = {
  id: string;
  href: string;
  archived?: boolean;
  /** Text of the grey tag on greyed-out rows. Defaults to "Archived". */
  label?: string;
  /** One entry per column. The first is the link text. */
  cells: ReactNode[];
  /** Adds an Edit button after the last column (and under the card on a phone). */
  editHref?: string;
};

const editClass =
  "inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-3 py-1 text-sm font-medium text-gray-800 hover:bg-gray-50";

export function DataList({
  columns,
  rows,
  footer,
}: {
  columns: string[];
  rows: ListRow[];
  footer?: ReactNode;
}) {
  const hasEdit = rows.some((r) => r.editHref);
  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              {columns.map((c) => (
                <th key={c} className="px-4 py-2 font-medium">
                  {c}
                </th>
              ))}
              {hasEdit && <th className="px-4 py-2 font-medium"><span className="sr-only">Edit</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={`border-t ${r.archived ? "bg-gray-50 text-gray-400" : ""}`}>
                {r.cells.map((cell, i) => (
                  <td key={i} className="px-4 py-2 align-top">
                    {i === 0 ? (
                      <Link href={r.href} className="font-medium text-blue-700 hover:underline">
                        {cell}
                      </Link>
                    ) : (
                      cell
                    )}
                    {i === 0 && r.archived && (
                      <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-600">
                        {r.label ?? "Archived"}
                      </span>
                    )}
                  </td>
                ))}
                {hasEdit && (
                  <td className="px-4 py-2 align-top">
                    {r.editHref && (
                      <Link href={r.editHref} className={editClass}>
                        Edit
                      </Link>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          {footer && (
            <tfoot>
              <tr className="border-t bg-gray-50 font-medium">
                <td colSpan={columns.length + (hasEdit ? 1 : 0)} className="px-4 py-2">
                  {footer}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <ul className="space-y-2 md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link
              href={r.href}
              className={`block rounded-lg border p-3 ${r.archived ? "bg-gray-50 text-gray-400" : "bg-white"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-blue-700">{r.cells[0]}</span>
                {r.archived && (
                  <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-600">{r.label ?? "Archived"}</span>
                )}
              </div>
              <dl className="mt-1 space-y-0.5 text-sm">
                {r.cells.slice(1).map((cell, i) => (
                  <div key={i} className="flex justify-between gap-3">
                    <dt className="text-gray-500">{columns[i + 1]}</dt>
                    <dd className="text-right">{cell}</dd>
                  </div>
                ))}
              </dl>
            </Link>
            {r.editHref && (
              <Link href={r.editHref} className={`${editClass} mt-1`}>
                Edit
              </Link>
            )}
          </li>
        ))}
        {footer && <li className="rounded-lg border bg-gray-50 p-3 font-medium">{footer}</li>}
      </ul>
    </>
  );
}
