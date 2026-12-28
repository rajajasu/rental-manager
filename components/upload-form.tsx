"use client";

import { useActionState } from "react";
import { btn, inputClass } from "./ui";

export type UploadState = { error: string | null };

export function UploadForm({
  action,
  label,
  accept,
}: {
  action: (prev: UploadState, fd: FormData) => Promise<UploadState>;
  label: string;
  accept: string;
}) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  return (
    <form action={formAction} className="rounded-lg border bg-white p-4">
      <label htmlFor="file" className="mb-2 block text-sm font-medium">
        {label}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="file" name="file" type="file" accept={accept} required className={inputClass} />
        <button type="submit" className={btn} disabled={pending}>
          {pending ? "Uploading…" : "Upload"}
        </button>
      </div>
      <p className="mt-1 text-xs text-gray-500">JPG, PNG, WebP, HEIC, PDF, Word or Excel, up to 10 MB.</p>
      {state.error && (
        <p role="alert" className="mt-2 rounded-md border border-red-300 bg-red-50 p-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
    </form>
  );
}
