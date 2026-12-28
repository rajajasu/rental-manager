# Security review (PHASE5_SPEC §5.2)

Run on **2026-11-24** against the **development** setup (local Postgres). **Access protection (the app passcode) was built and tested, then removed at the owner's request, so the app is currently open to anyone who can reach its address.** Checks marked **PENDING** can only be completed against the real production site and database (step 5.1). Repeat every check there and update this file before launch.

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | `rental_app` permissions | **PASS (database); ACTION before launch** | `rental_app` can SELECT everywhere, INSERT/UPDATE on charges, payments, leases, expenses, settings, late_fee_reviews; **no DELETE** on charges, payments, leases, expenses, settings or late_fee_reviews; **SELECT only** on `audit_log` and `billing_runs`; may run only `run_billing`, `preview_billing` and `tenant_other_active_property`. `anon` / `authenticated` have **0** privileges on public tables. **The development app still connects as `postgres`, not `rental_app`.** Production must use `rental_app` (`npm run db:role`, then put its URL in the hosting settings). |
| 2 | Row-level security on every table | **PASS** | Every table in `public` has RLS on (0 without). `lease_balances` is a `security_invoker` view. `npm run db:migrate` also locks its own `schema_migrations` table. |
| 3 | Public key can't read a table (Supabase only) | **PENDING** | Needs the Supabase project. Script: `tests/db/public-access.test.ts`. |
| 4 | Deleting a payment as admin | **PASS** | Inside a rolled-back transaction: "payments rows cannot be deleted; void or archive instead". Same for charges, and `audit_log is append-only` on update. |
| 5 | No secrets in code; nothing secret starts with `NEXT_PUBLIC_` | **PASS** | Searched `app/`, `lib/`, `components/`, `scripts/`, `supabase/`, `proxy.ts`, `next.config.ts`: no hard-coded passwords or keys, no `NEXT_PUBLIC_`. |
| 6 | `.env.local` is not committed | **N/A for now** | This project folder is not a Git repository. `.gitignore` already lists `.env*.local`. If you start using Git, run `git ls-files` and confirm `.env.local` is not listed. |
| 7 | Private window without the passcode | **FAILS BY DESIGN (no access protection)** | The passcode was removed, so any page opens without signing in. Keep the site off the public internet, or choose protection before real data goes in (PHASE5_SPEC §4: hosting-level password, or an access service). |
| 8 | `/api/cron/billing` without the secret | **PASS** | 401. With `CRON_SECRET` unset the address is always refused. |
| 9 | File link expires | **PASS (automated)** | `tests/unit/files.test.ts` proves a link older than 5 minutes is refused. **PENDING:** open a real uploaded file's link after 10 minutes on production. |
| 10 | Security headers | **PASS (local); PENDING external checker** | Present on every response: Content-Security-Policy, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy, Permissions-Policy, X-Robots-Tag, and Strict-Transport-Security (production). Run a free header checker on the production address and paste the grade here. |
| 11 | `npm audit` | **PASS** | 0 vulnerabilities. Repeat quarterly. |
| 12 | Production passwords and keys differ from development | **PENDING** | Create them when production is set up: database password, `rental_app` password, `FILE_SIGNING_SECRET`, `CRON_SECRET`, `BACKUP_PASSWORD`. Store only in the hosting settings and your password manager. |

## Hardening built in Phase 5
- **No access protection** (removed at the owner's request): there is no sign-in. `/api/health` returns only `ok` and hours since the last good billing run, no records; `/api/cron/billing` has its own secret.
- **Rate limits** (`proxy.ts` and the actions): 120 saves per minute per address; Run now 10 per hour; uploads 30 per 10 minutes. These counters live in the server's memory, so on serverless hosting each instance counts separately.
- **Errors:** `app/error.tsx` and `app/global-error.tsx` show a short reference only; details stay in the server log.
- **Uploads:** images and PDF only, 10 MB, renamed, opened only through 5-minute signed links (Phase 2).
- **Headers:** see check 10. The script policy allows inline scripts because Next.js writes small inline scripts itself; everything else is limited to the site's own address.

## Known limits (decide before launch)
- The in-memory rate limits are best-effort (see above).
- Anyone who can reach the address can see and change everything: there is no sign-in and no user accounts (SPEC §4).
- The audit log records what changed and when, not who.
