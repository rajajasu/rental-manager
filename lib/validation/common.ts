// Shared form checking. Each table has its own file in this folder that uses
// the Checker below. The server always runs these checks, whatever the browser did.
import { dollarsToCents } from "@/lib/money";
import { isValidDate } from "@/lib/dates";

export type Values = Record<string, string>;
export type FormState = { errors: string[]; values: Values };
export type WarnState = { errors: string[]; warnings: string[]; values: Values };
export const emptyState: FormState = { errors: [], values: {} };

export function toValues(fd: FormData): Values {
  const out: Values = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  }
  return out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export class Checker {
  errors: string[] = [];
  constructor(readonly values: Values) {}

  private raw(name: string): string {
    return (this.values[name] ?? "").trim();
  }

  private missing(label: string): null {
    this.errors.push(`${label} is required.`);
    return null;
  }

  text(name: string, label: string, required = false): string | null {
    const s = this.raw(name);
    if (!s) return required ? this.missing(label) : null;
    return s;
  }

  email(name: string, label = "Email"): string | null {
    const s = this.raw(name);
    if (!s) return null;
    if (!EMAIL.test(s)) {
      this.errors.push(`${label} must look like name@example.com.`);
      return null;
    }
    return s;
  }

  state(name: string): string | null {
    const s = this.raw(name).toUpperCase();
    if (!s) return this.missing("State");
    if (!/^[A-Z]{2}$/.test(s)) {
      this.errors.push("State must be 2 letters, like GA.");
      return null;
    }
    return s;
  }

  zip(name: string): string | null {
    const s = this.raw(name);
    if (!s) return this.missing("Zip");
    if (!/^\d{5}(-\d{4})?$/.test(s)) {
      this.errors.push("Zip must be 5 digits, like 30040.");
      return null;
    }
    return s;
  }

  /** Dollars typed by the landlord -> whole cents. */
  dollars(
    name: string,
    label: string,
    opts: { required?: boolean; positive?: boolean } = {},
  ): number | null {
    const s = this.raw(name);
    if (!s) return opts.required ? this.missing(label) : null;
    let cents: number;
    try {
      cents = dollarsToCents(s);
    } catch {
      this.errors.push(`${label} must be a dollar amount, like 2,100 or 2100.00.`);
      return null;
    }
    if (opts.positive ? cents <= 0 : cents < 0) {
      this.errors.push(
        opts.positive ? `${label} must be more than $0.` : `${label} can't be negative.`,
      );
      return null;
    }
    return cents;
  }

  date(name: string, label: string, required = false): string | null {
    const s = this.raw(name);
    if (!s) return required ? this.missing(label) : null;
    if (!isValidDate(s)) {
      this.errors.push(`${label} must be a valid date.`);
      return null;
    }
    return s;
  }

  int(name: string, label: string, min: number, max: number): number | null {
    const s = this.raw(name);
    if (!s) return this.missing(label);
    const n = Number(s);
    if (!Number.isInteger(n) || n < min || n > max) {
      this.errors.push(`${label} must be a whole number from ${min} to ${max}.`);
      return null;
    }
    return n;
  }

  choice<T extends string>(
    name: string,
    label: string,
    allowed: readonly T[],
    required = true,
  ): T | null {
    const s = this.raw(name);
    if (!s) return required ? this.missing(label) : null;
    if (!(allowed as readonly string[]).includes(s)) {
      this.errors.push(`${label} has an option that isn't allowed.`);
      return null;
    }
    return s as T;
  }

  id(name: string, label: string, required = false): string | null {
    const s = this.raw(name);
    if (!s) return required ? this.missing(label) : null;
    if (!UUID.test(s)) {
      this.errors.push(`${label} is not valid.`);
      return null;
    }
    return s;
  }

  get ok(): boolean {
    return this.errors.length === 0;
  }
}

export function isUuid(s: string): boolean {
  return UUID.test(s);
}
