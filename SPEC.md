# Rental Manager – Project Spec (for Claude Code)

_Revision 2 (2026-11-22): single-user app with no login. The tenant portal, Stripe, roles and per-owner access rules are removed. See the change log at the end._

## 1. Goal
A web app for one small landlord managing single-family rental homes in Georgia. The landlord tracks properties, tenants, leases, rent, maintenance and expenses. There is no login: the app opens straight to the dashboard. Tenants do not use the app.

> **Warning: the app is open to anyone who has the web address.** Anyone who finds it can see and change all data, including tenant names, phone numbers, emails and payment history. Before real tenant data goes in, decide whether to add protection (see Phase 5).

## 2. Working agreements for Claude Code
- Build one phase at a time. Stop at the end of each phase and wait for my approval.
- Explain decisions in plain language; ask before big choices (new services, schema changes, costs).
- Keep a `PROGRESS.md` with decisions made, what is done, and what is next. Update it every session.
- Write tests for money calculations and data-protection rules.
- Never commit secrets. Use `.env.local` and an `.env.example`.

## 3. Stack
- Next.js (React + Node.js, App Router, TypeScript), Tailwind CSS, mobile-first
- Postgres hosted on Supabase (database + private file storage only; Supabase Auth not used)
- Resend (email: reminders and receipts sent by the landlord), Twilio (SMS, optional, last phase)
- Vercel hosting

## 4. Users
- **One landlord**, no login. No roles.
- Tenants, property managers and vendors do not have accounts.

## 5. Data model
All tables have `id`, `created_at`, `updated_at`. Money is stored as whole cents.

| Table | Key fields |
|---|---|
| properties | name, address, city, state, zip, purchase_date, purchase_price, market_rent, tax_due_date, insurance_due_date, insurance_policy_no, notes, archived_at |
| tenants | full_name, phone, email, emergency_contact, archived_at |
| lease_tenants | lease_id, tenant_id: the co-tenants on a lease (the primary tenant is `leases.tenant_id`) |
| leases | property_id, tenant_id, start_date, end_date, monthly_rent, rent_due_day (1–28), grace_days, late_fee_amount, security_deposit, status (active/ended/pending), auto_billing (default on), bill_from_month (1st of a month; blank = start month) |
| charges | lease_id, type (rent/late_fee/deposit/other), amount, due_date, period (YYYY-MM), description, voided_at, void_reason, source (manual/auto), billing_run_id |
| payments | lease_id, charge_id (nullable), amount, paid_at, method (check/cash/bank_transfer/other), reference, note, voided_at, void_reason |
| settings | one row: business_name, phone, mailing_address (printed on receipts); auto_rent_enabled, auto_late_fees_enabled (default off), prorate_partial_months, late_fee_min_unpaid_cents |
| billing_runs | run_date, trigger (schedule/manual), status (running/success/failed), started_at, finished_at, rent_count, late_fee_count, total_cents, error |
| late_fee_reviews | charge_id (auto late fee), payment_id (the payment that triggered it), resolved_at, resolution (voided/dismissed) |
| maintenance_requests | property_id, tenant_id (nullable), title, description, priority (low/medium/high/emergency), status (open/in_progress/done), vendor_id, cost, scheduled_for, completed_at |
| vendors | name, trade, phone, email, notes, archived_at |
| expenses | property_id, date, category (repairs/taxes/insurance/utilities/mortgage/management/other), amount, vendor_id, note, receipt_file |
| documents | property_id / lease_id / maintenance_request_id, type (lease/inspection/receipt/photo/other), file_path |
| notifications | recipient_email, type, payload, sent_at |
| audit_log | table_name, row_id, action (insert/update/void), old_data, new_data, changed_at |

Rules:
- A tenant balance = sum(charges) − sum(payments) for their lease, ignoring voided rows. It is calculated, never stored.
- Monthly rent charges are created automatically by the database function `run_billing` (on the 1st, or the first run after) for active leases with automatic billing on, and never twice for the same lease and month, even if the first was voided (migration 0008).
- Late fees are added only after the grace period, only if the fee is defined on the lease, only if rent was still unpaid at the end of grace, and only if automatic late fees are switched on (off by default).
- Deleting records with financial history is blocked; use archive or void flags instead.
- Amount, date, lease, type and period of a charge (and amount, date, lease, method and charge link of a payment) cannot be changed after saving; void the entry and enter it again. Only reference, note and description stay editable (migration 0007).
- Expenses are corrected by voiding with a reason (migration 0006). Leases can be `cancelled` as well as pending/active/ended.

## 6. Data protection
- The browser never talks to the database directly. All reads and writes go through the app's server code, and database keys stay on the server.
- Row-level security is turned on for every table with no access rules, so Supabase's public key can read or write nothing.
- Files are kept in a private storage bucket and shown through short-lived signed links.
- Every change to money records (charges, payments, leases, expenses) is written to `audit_log`. With no login, the log records what changed and when, not who.
- No card or bank account numbers are stored.

## 7. Phases and acceptance criteria

### Phase 1 – Foundation
- Project setup, database schema, migrations, server-only database access, sample data.
- **Done when:** tests prove that (a) Supabase's public key cannot read or write any table or file, (b) charges and payments cannot be deleted, and (c) the money helpers are correct.

### Phase 2 – Landlord screens
- Add, edit and archive properties, tenants, leases, expenses, vendors and maintenance requests.
- Dashboard: rent expected/collected/outstanding this month, occupancy, open maintenance, YTD income/expenses/net, and lease end / tax / insurance dates in the next 60 days.
- **Done when:** the dashboard matches hand-calculated numbers on sample data.

### Phase 3 – Rent ledger (details: `PHASE3_SPEC.md`)
- Record payments (check, cash, bank transfer, other), add charges by hand, void mistakes with a reason, show each lease's charges, payments and running balance, a Rent screen with a Who-owes list, and printable receipts.
- Optional: email a receipt to the tenant through Resend (deferred to Phase 4 together with reminders).
- **Done when:** balances match hand-calculated numbers, including voided entries.

### Phase 4 – Automation and reports
- **Part A (details: `PHASE4_SPEC.md`, built):** automatic monthly rent charges (with proration) and automatic late fees, a daily schedule plus a Run now button, and a Billing screen (preview, run history, settings).
- **Part B (not started):** rent-due reminder and late-notice emails to tenants, lease-renewal alerts to the landlord.
- Reports: rent roll, income/expense by property, year-end CSV/PDF for the accountant.

### Phase 5 – Launch readiness
- Backups verified, error monitoring, uptime check.
- **Access decision before real tenant data is entered:** keep the app fully open, or add simple protection (for example, Vercel password protection or a single passcode).
- Attorney review of Georgia lease, late-fee, deposit and notice templates before any real tenant receives them.
- Security review of server-only database access, file access and the audit log.

## 8. Out of scope for v1
Login and user accounts, tenant portal, online rent payments (Stripe), tenant screening, e-signature, accounting-software sync, multiple landlords or management companies, mobile apps.

## 9. Sample data for development
3 properties (Cumming and Alpharetta, GA), 3 tenants, one lease ending within 60 days, one open high-priority maintenance request, a few expenses. Use fake names and emails only.

## 10. First instruction
Start with Phase 1 only. Propose the folder structure and schema, wait for approval, then implement.

## Change log
- **Rev 5 (2026-11-23):** migration 0009: `lease_tenants` for co-tenants; `leases.tenant_id` is the primary tenant.
- **Rev 4 (2026-11-23):** Phase 4 Part A (`PHASE4_SPEC.md`): migration 0008 (automatic billing columns, `billing_runs`, `late_fee_reviews`, billing settings, `preview_billing` and `run_billing`); Billing screen; Phase 4 split into Part A (built) and Part B.
- **Rev 3 (2026-11-22):** Phase 2 and 3 additions: migrations 0006 (void expenses, cancelled leases) and 0007 (frozen money fields, `settings` table); files stored in a private local folder; adding charges by hand moved from Phase 4 to Phase 3.
- **Rev 2 (2026-11-22):**
  - Removed login, roles, owner sign-up, email verification and rate-limited login.
  - Removed the tenant portal (old Phase 3) and Stripe online payments (old Phase 4). Payments are recorded manually instead.
  - Removed `owner_id` on all tables, `tenants.user_id`, `documents.uploaded_by` and `notifications.user_id`.
  - Replaced per-owner access rules with server-only database access.
  - Added money in whole cents, archive/void flags, `audit_log`, and maintenance photos through `documents`.
  - Phases renumbered from 6 to 5.
- **Rev 1:** original spec.
