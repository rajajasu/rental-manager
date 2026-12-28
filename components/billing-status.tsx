const TONE = {
  ok: "border-teal-200 bg-teal-50 text-teal-900",
  warn: "border-amber-300 bg-amber-50 text-amber-900",
  bad: "border-orange-300 bg-orange-50 text-orange-950",
} as const;

/** The one-line billing status shown on the Billing screen and the dashboard. */
export function StatusLine({ tone, text }: { tone: keyof typeof TONE; text: string }) {
  return (
    <p role="status" className={`rounded-md border px-4 py-2 text-sm ${TONE[tone]}`}>
      {text}
    </p>
  );
}
