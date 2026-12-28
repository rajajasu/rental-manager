// Money helpers. The database stores whole cents; the screens show dollars.

/** "1,234.56" | "$1234.5" | 1234.56 → 123456. Throws on anything that isn't a clean amount. */
export function dollarsToCents(input: string | number): number {
  const s = String(input).trim().replace(/[$,\s]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) {
    throw new Error(`Invalid amount: "${input}"`);
  }
  const negative = s.startsWith("-");
  const [whole, frac = ""] = s.replace("-", "").split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new Error(`Amount too large: "${input}"`);
  return negative ? -cents : cents;
}

/** 123456 → "$1,234.56" */
export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new Error(`Invalid cents: ${cents}`);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
}

/** 210000 → "2100.00" for a form field (no $ or commas). Empty for null. */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null) return "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${whole}.${frac}`;
}

/** Sums cent amounts exactly. */
export function sumCents(values: readonly number[]): number {
  return values.reduce((total, v) => {
    if (!Number.isSafeInteger(v)) throw new Error(`Invalid cents: ${v}`);
    return total + v;
  }, 0);
}
