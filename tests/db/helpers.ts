// Shared helpers for database tests. These run against the LOCAL Supabase
// started with `supabase start`, after `pnpm db:reset`.
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} must be set for database tests (see .env.example)`);
  return v;
}

const bigintAsNumber = {
  bigint: {
    to: 20,
    from: [20],
    serialize: (x: number) => String(x),
    parse: (x: string) => Number(x),
  },
};

/** Connection as the app's least-privilege role. */
export const appSql = () =>
  postgres(need("DATABASE_URL"), { max: 1, prepare: false, types: bigintAsNumber, onnotice: () => {} });

/** Admin connection, used only to arrange test data. */
export const adminSql = () =>
  postgres(need("ADMIN_DATABASE_URL"), { max: 1, types: bigintAsNumber, onnotice: () => {} });

/** What a browser holding the public key would get. */
export const publicClient = () =>
  createClient(need("SUPABASE_URL"), need("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false },
  });

export const PUBLIC_TABLES = [
  "properties",
  "tenants",
  "vendors",
  "leases",
  "charges",
  "payments",
  "maintenance_requests",
  "expenses",
  "documents",
  "notifications",
  "audit_log",
  "lease_balances",
] as const;

// IDs from supabase/seed.sql
export const SEED = {
  property1: "11111111-0000-4000-8000-000000000001",
  tenant1: "22222222-0000-4000-8000-000000000001",
  lease1: "44444444-0000-4000-8000-000000000001",
  lease2: "44444444-0000-4000-8000-000000000002",
  lease3: "44444444-0000-4000-8000-000000000003",
  charge1: "55555555-0000-4000-8000-000000000001",
  charge2: "55555555-0000-4000-8000-000000000002",
  payment1: "66666666-0000-4000-8000-000000000001",
} as const;
