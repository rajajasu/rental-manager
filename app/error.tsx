"use client";

import { useEffect } from "react";
import { btnPrimary } from "@/components/ui";

// Shown when a page crashes. The browser never sees technical details; only the short reference
// (digest) is shown, and it matches the line in the server's error log.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error.digest ? `Page error ${error.digest}` : "Page error");
  }, [error]);
  return (
    <div className="mx-auto mt-16 max-w-md rounded-lg border bg-white p-6 text-center">
      <h1 className="mb-2 text-xl font-semibold">Something went wrong</h1>
      <p className="mb-4 text-sm text-gray-600">
        Nothing was lost. Please try again. If it keeps happening, tell the person who looks after this app
        {error.digest ? ` and quote reference ${error.digest}` : ""}.
      </p>
      <button type="button" className={btnPrimary} onClick={reset}>
        Try again
      </button>
    </div>
  );
}
