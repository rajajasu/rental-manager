# Phase 1 Proposal – Foundation (revised for SPEC rev 2: no login)

Status: **waiting for owner approval**. Nothing below is implemented yet.

## 1. Folder structure

```
rental-manager/
├── app/                          # Next.js App Router (React screens + Node server code)
│   ├── layout.tsx
│   ├── page.tsx                  # opens straight to the dashboard (placeholder in Phase 1)
│   └── api/health/route.ts       # simple check that the app can reach the database
├── components/ui/                # small Tailwind components
├── lib/
│   ├── db/
│   │   ├── client.ts             # server-only Postgres connection (import "server-only")
│   │   └── queries/              # one file per table, used by server actions
│   ├── money.ts                  # cents ⇄ dollars helpers
│   └── types/database.ts         # generated from the schema
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 0001_helpers.sql              # updated_at trigger
│   │   ├── 0002_core_tables.sql          # all tables from SPEC §5
│   │   ├── 0003_lock_public_access.sql   # RLS on, no policies, revoke from anon/authenticated
│   │   ├── 0004_audit_and_delete_guards.sql
│   │   └── 0005_storage.sql              # private bucket, no public access
│   └── seed.sql                  # sample data from SPEC §9
├── tests/
│   ├── db/public-access.test.ts  # public key can't read/write any table or file
│   ├── db/delete-guards.test.ts  # charges/payments can't be deleted; voids are audited
│   ├── db/balances.test.ts       # lease_balances view math
│   └── unit/money.test.ts
├── .env.example
├── PROGRESS.md
├── SPEC.md
└── package.json
```

Tooling: pnpm, Vitest, ESLint + Prettier, Supabase CLI for the local database. Database access uses the `postgres` (postgres.js) library from server code only.

## 2. Schema
Conventions: `uuid` ids, `created_at`/`updated_at` (trigger), money as `bigint` cents (`monthly_rent_cents`), statuses as `text` + `check`.

Tables exactly as SPEC §5. Extra database rules:
- `charges`: unique (lease_id, type, period) for rent and late fees, so a month is never charged twice.
- `leases`: `end_date > start_date`, `rent_due_day` 1–28, `grace_days ≥ 0`.
- Amounts on charges and payments must be greater than 0.
- `documents`: at least one of property / lease / maintenance request must be set.
- `lease_balances` view: charges minus payments per lease, ignoring voided rows.

## 3. Protection
- RLS is turned on for every table with no policies, and access is revoked from Supabase's `anon` and `authenticated` roles. The public key reaches nothing.
- The app connects with a server-only database URL kept in `.env.local` and Vercel env vars.
- Delete guards: triggers block deleting charges, payments, leases, expenses and audit rows. They also block deleting a property, tenant or vendor that has financial history, which gets archived instead.
- `audit_log` is filled by triggers on charges, payments, leases and expenses.

## 4. Phase 1 tests
1. With the public key, every table read returns nothing or an error, every insert, update and delete fails, and storage reads fail.
2. Deleting a charge or payment fails; voiding works and writes an audit row.
3. Creating the same rent charge twice for one lease and month fails.
4. Balance view: charges 1,500.00 + late fee 75.00 − payment 1,500.00 − voided payment 75.00 = 75.00.
5. Money helpers round-trip correctly ("1,234.56" ⇄ 123456).

## 5. Running the tests
This workspace can't download packages or run a database. Either turn on package installs in network settings (takes effect in a new chat), or run `pnpm install && supabase start && pnpm test` on your own machine.
