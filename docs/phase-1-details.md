# Phase 1 – Foundation: Details

This covers the five parts of Phase 1: project setup, database schema, migrations, server-only database access and sample data. Every file mentioned is included in the project zip.

> **Status:** written but **not yet run**. This workspace can't install packages or start a database. Only the money helpers were checked, by running them in Node. The SQL and the database tests are untested until you run Section 1 on your machine.

---

## 1. Project setup

### What you need installed
- Node.js 20 or newer, and pnpm (`npm install -g pnpm`)
- Docker Desktop, which the local Supabase database runs in
- Git

### Steps
```bash
# 1. Create the Next.js app (React + Node.js, TypeScript, Tailwind)
pnpm create next-app@latest rental-manager --ts --tailwind --eslint --app \
  --no-src-dir --import-alias "@/*" --use-pnpm
cd rental-manager

# 2. Add libraries
pnpm add postgres server-only @supabase/supabase-js
pnpm add -D vitest dotenv dotenv-cli supabase

# 3. Copy in the Phase 1 files from the zip (app/, lib/, supabase/, scripts/,
#    tests/, docs/, vitest.config.ts, .env.example, .gitignore, SPEC.md, PROGRESS.md).
#    Let them overwrite app/page.tsx and .gitignore.

# 4. Start a local Supabase (Postgres + storage) in Docker
pnpm supabase init        # creates supabase/config.toml; keep our migrations/ and seed.sql
pnpm supabase start       # prints the local URL, anon key and service_role key

# 5. Create your local env file
cp .env.example .env.local
#    Fill it in from the `supabase start` output:
#    ADMIN_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
#    RENTAL_APP_DB_PASSWORD=<any 16+ character password you make up>
#    DATABASE_URL=postgresql://rental_app:<that password>@127.0.0.1:54322/postgres
#    SUPABASE_URL=http://127.0.0.1:54321
#    SUPABASE_SERVICE_ROLE_KEY=<service_role key>
#    SUPABASE_ANON_KEY=<anon key>

# 6. Build the database and give the app role its password
pnpm db:reset
pnpm db:role

# 7. Run the tests, then the app
pnpm test
pnpm dev                  # open http://localhost:3000
```

### Scripts to add to `package.json`
```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "next lint",
  "db:reset": "supabase db reset",
  "db:role": "node --env-file=.env.local scripts/set-app-role-password.mjs",
  "test": "dotenv -e .env.local -- vitest run",
  "test:unit": "vitest run tests/unit"
}
```

### Folder layout
```
app/
  page.tsx                 placeholder home: counts + amount owed (proves DB works)
  api/health/route.ts      returns {ok:true} if the server reaches the database
lib/
  db/client.ts             the ONLY way to reach Postgres (server-only)
  db/errors.ts             database errors → plain-English messages
  storage.ts               private file upload + short-lived links (server-only)
  money.ts                 dollars ⇄ cents helpers
supabase/
  migrations/              5 SQL files, run in order
  seed.sql                 sample data
scripts/
  set-app-role-password.mjs
tests/
  unit/money.test.ts
  db/helpers.ts
  db/public-access.test.ts
  db/guards.test.ts
docs/                      proposal + this file
```

---

## 2. Database schema

All money is stored as **whole cents** (`monthly_rent_cents = 210000` means $2,100.00), so there are no rounding errors.

| Table | Main fields | Rules the database enforces |
|---|---|---|
| properties | name, address, city, state (default GA), zip, purchase date/price, market rent, tax & insurance due dates, policy no., notes, archived_at | Zip must look like `30040` or `30040-1234`. |
| tenants | full_name, phone, email, emergency_contact, archived_at | Email format is checked. |
| vendors | name, trade, phone, email, notes, archived_at | |
| leases | property, tenant, start/end date, monthly rent, due day, grace days, late fee, deposit, status | End date is after the start date. Due day is 1–28. A property can have **only one active lease**. A blank late fee means no late fee. |
| charges | lease, type (rent/late_fee/deposit/other), amount, due date, period (YYYY-MM), description, voided_at, void_reason | Amount > 0. Rent and late fees need a period. **Only one live rent charge per lease per month**, and the same for late fees. A void needs a reason. |
| payments | lease, charge (optional), amount, paid_on, method (check/cash/bank_transfer/other), reference, note, voided_at, void_reason | Amount > 0. If a charge is given, it must belong to the same lease. A void needs a reason. |
| maintenance_requests | property, tenant (optional), title, description, priority, status, vendor, cost, scheduled_for, completed_at | completed_at only when status is done. |
| expenses | property, spent_on, category, amount, vendor, note, receipt_file | Amount > 0. Category comes from the fixed list. |
| documents | property / lease / maintenance request, type (lease/inspection/receipt/photo/other), file_path, file_name | Must belong to at least one of the three. |
| notifications | recipient_email, type, payload, sent_at | |
| audit_log | table_name, row_id, action (insert/update/void), old_data, new_data, changed_at | Append-only: no edits, no deletes. |

**`lease_balances` (view):** live charges minus live payments for each lease. Voided rows are ignored. It is calculated on every read, so it can't drift.

**Small renames from the spec:** `paid_at` → `paid_on` and expense `date` → `spent_on`. Both are plain dates, and `date` is a reserved word in SQL.

---

## 3. Migrations

They are in `supabase/migrations/` and run in filename order by `supabase db reset` (locally) or `supabase db push` (production).

| File | What it does |
|---|---|
| `…0001_helpers.sql` | The `updated_at` trigger, the "block delete" trigger, and the `rental_app` database role. The role has no password here. |
| `…0002_core_tables.sql` | All tables, constraints, indexes and the `lease_balances` view. |
| `…0003_lock_public_access.sql` | Removes every permission from Supabase's public roles (`anon`, `authenticated`). Turns on row-level security everywhere, with a single rule that only admits `rental_app`. Gives `rental_app` only what it needs (see below). |
| `…0004_audit_and_delete_guards.sql` | Writes an audit row for every insert, update or void on charges, payments, leases and expenses. Blocks deletes on those tables even for admin connections. Freezes voided charges and payments so they can't be edited or un-voided. |
| `…0005_storage.sql` | A private `files` bucket: 10 MB limit; images and PDFs only; no public access. |

**What `rental_app` may do:**
- Read everything.
- Add and edit everything except the audit log.
- Delete only properties, tenants, vendors, maintenance requests, documents and notifications. Even then, a property, tenant or vendor with any history can't be deleted, because the database refuses and the app will offer **Archive** instead.

**Rule going forward:** never edit a migration that has already run. Every schema change is a new migration file, and I'll ask before writing one (per SPEC §2).

---

## 4. Server-only database access

How a request reaches the data:

```
Browser ──(page request / form submit)──► Next.js server code ──(rental_app login)──► Postgres
   ✗ never talks to Postgres or Supabase directly
```

- **`lib/db/client.ts`** is the single connection. It starts with `import "server-only"`, so if any browser-side component tries to import it, the build fails. Money columns come back as normal numbers.
- **Reads** happen in server components (like `app/page.tsx`). **Writes** will happen in server actions (Phase 2). Both run only on the server.
- **Keys:**

  | Variable | Used by | Ever sent to the browser? |
  |---|---|---|
  | `DATABASE_URL` (rental_app) | the app | No |
  | `SUPABASE_SERVICE_ROLE_KEY` | file storage only | No |
  | `ADMIN_DATABASE_URL` | setup script and tests | No; not set on Vercel |
  | `SUPABASE_ANON_KEY` | tests only, to prove it's useless | No; not set on Vercel |

  None of them start with `NEXT_PUBLIC_`, which is what would expose a variable to the browser.
- **Files:** `lib/storage.ts` uploads to the private bucket and hands out links that expire after 5 minutes.
- **Errors:** `lib/db/errors.ts` turns database refusals into messages like "This record has history attached. Archive it instead of deleting."

**Production (Vercel + hosted Supabase), for later:**
- Run `supabase db push`.
- Run `pnpm db:role` once against the hosted admin URL.
- Set `DATABASE_URL` to the pooler address with user `rental_app.<project-ref>` on port 6543.
- Optionally turn off Supabase's Data API in the dashboard, since the app never uses it.

---

## 5. Sample data (`supabase/seed.sql`)

Fake names, emails, addresses and policy numbers. Dates are relative to "today", so the scenarios stay true whenever you reset.

| | Property | City | Tenant | Rent | This month |
|---|---|---|---|---|---|
| Lease 1 | Maple Ridge House | Cumming 30040 | Jordan Avery | $2,100 | Paid by check. **Lease ends in 45 days.** Insurance due in 40 days. |
| Lease 2 | Windward Cottage | Alpharetta 30005 | Riley Chen | $2,450 | Paid $1,000 by bank transfer |
| Lease 3 | Haynes Bridge Ranch | Alpharetta 30009 | Morgan Patel | $1,950 | Unpaid; this lease has no late fee |

- **Maintenance:** "AC not cooling" at Haynes Bridge Ranch, **high** priority, open, assigned to Sample HVAC Services.
- **Vendors:** Example Plumbing Co, Sample HVAC Services.
- **Expenses this year:** repairs $325, insurance $1,680, utilities $84, management $150 (total **$2,239**).

**Hand-calculated numbers** (Phase 2 dashboard must match):
- Rent expected this month: **$6,500.00**
- Collected: **$3,100.00**
- Outstanding: **$3,400.00**. Lease 1 owes $0, Lease 2 owes $1,450, Lease 3 owes $1,950.
- Occupancy: 3 of 3.
- Open maintenance: 1.

*If you reset the database in the first few months of a year, some sample expenses get dates later in the year. That's a known quirk of relative dates and only affects test data.*

---

## 6. Phase 1 tests ("done when")

| Test file | Proves |
|---|---|
| `tests/db/public-access.test.ts` | With the public key: every table and the balance view are unreadable; inserts, updates and deletes fail; the file bucket can't be listed, uploaded to, or opened by public URL. |
| `tests/db/guards.test.ts` | Charges, payments and leases can't be deleted, not even by admin. A property with history can't be deleted, but one without can. The app can't write to the audit log. Voids are audited and frozen, and need a reason. No duplicate rent for a month. A payment can't point at another lease's charge. Seeded balances are $0 / $1,450 / $1,950. The worked example (1,500 + 75 − 1,500 − voided 75) comes to $75. |
| `tests/unit/money.test.ts` | Dollar/cent conversion, formatting and exact sums. |

Each database test runs inside a transaction that's rolled back, so the sample data is never changed.

**Phase 1 is done when** `pnpm test` passes on your machine.
