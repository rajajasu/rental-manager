"use client";

import { btnPrimary } from "./ui";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={btnPrimary}>
      Print / Save as PDF
    </button>
  );
}
