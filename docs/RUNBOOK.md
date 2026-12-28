# Runbook (PHASE5_SPEC §9)

Plain-language instructions for running Rental Manager. Fill in the "Where everything is" table when production is set up. **Never write passwords in this file.**

## Monthly routine (about 10 minutes)
1. Open **Billing**. On the 1st, the status line should say last run "today … Success". If it shows a red "Billing hasn't run since…", see *Alerts* below.
2. Open **Rent → Who owes** and review what is owed.
3. Open **Billing → Late fees to review** and void or dismiss each one.
4. Record any payments received (**+ Payment**).

## Quarterly
- **Restore test** (see below) and write the date and result in the log at the bottom of this file.
- `npm audit` should say 0 vulnerabilities. Fix anything high or critical.
- Check the backups are arriving in the backup folder (a recent `rental-db-…dump.enc` and `backup-status.json`).

## Yearly
- Compare every lease's dates and terms in the app with the signed lease.
- Export the year-end reports for the accountant (Phase 4 Part B, not built yet).

## Alerts (PHASE5_SPEC §8)
| Alert | What it means | What to do |
|---|---|---|
| **Site down** | The uptime monitor could not get `{"ok":true}` from `/api/health` twice in a row. | Check the hosting status page and the database host. If the database is the problem, wait for it to come back; nothing is lost. If it lasts over an hour, see *Restoring from backup*. |
| **App error** | A new kind of crash was recorded. | Open the error tracker, note what you were doing, and start a Claude Code session with the error text. |
| **Billing stale** | `/api/health` reports `billingStale: true`: no successful run for over 36 hours. | Open Billing. Press **Run now** (safe any time). If it fails, read the message; check the schedule (Task Scheduler / Vercel Cron / pg_cron) is still on. |
| **Billing failed** | The last run failed; the dashboard shows a warning and nothing was changed. | Read the error on the run in Billing → Run history, fix the cause, press **Run now**. |
| **Backup missed** | The weekly backup did not report success. | Run `npm run backup` by hand and read any error. Check disk space and `BACKUP_DIR`. |

## Backups
- **Weekly:** `npm run backup` (scheduled with `powershell -File scripts/register-backup-task.ps1`, Sundays 2:00 am). It writes an encrypted copy of the database and the uploaded-files folder to `BACKUP_DIR` and keeps the newest 8 plus one per month for 12 months. The hosting database provider's own nightly backups are in addition to this.
- **Keep `BACKUP_DIR` somewhere other than the database host** (a cloud-drive folder or an external disk kept elsewhere).
- The password (`BACKUP_PASSWORD`) lives in your password manager. **Without it a backup cannot be opened.**

## Restore test (do now, then every quarter)
1. `npm run restore-test` (needs `BACKUP_DIR`, `BACKUP_PASSWORD` and the admin database URL in `.env.local`).
2. It restores the newest backup into a temporary database, compares record counts and the lease balance totals with the live database, then deletes the temporary database.
3. It must print **RESTORE TEST PASSED**. Record the date below.

## Restoring from backup (if the live database is lost)
1. Create a new empty Postgres database on the host and run `npm run db:migrate -- --url=<new admin url>` so the structure and security rules exist. (Never run `supabase/seed.sql`.)
2. Decrypt and restore the newest `rental-db-….dump.enc`: the quickest way is to adapt `scripts/restore-test.mjs`, which decrypts a backup and runs `pg_restore`. Restore into the new database, then check counts the same way the restore test does.
3. Restore the files: decrypt `rental-files-….tar.gz.enc` the same way and unpack it into the files folder (`FILE_STORAGE_DIR`).
4. Point the app's `DATABASE_URL` at the restored database and open the site.
5. **Anything entered after the last backup is gone and must be re-entered.** Run Billing → Preview before pressing Run now so nothing is created twice.

## Changing passwords
| What | Where it is used | How to change it |
|---|---|---|
| `rental_app` database password | The app's `DATABASE_URL` | Run `npm run db:role` with a new `RENTAL_APP_DB_PASSWORD`, then update `DATABASE_URL` and restart. |
| `FILE_SIGNING_SECRET` | File links | Change it; old links stop working (they only last 5 minutes anyway). |
| `CRON_SECRET` | `/api/cron/billing` | Change it in the hosting settings **and** in the Vercel Cron configuration. |
| `BACKUP_PASSWORD` | New backups | Old backups still need the old password: keep it. |

## Where everything is (fill in)
| Item | Service / place |
|---|---|
| App hosting | _(e.g. Vercel; not set up yet)_ |
| Database host | _(e.g. Supabase; development uses Postgres on this computer, port 9091)_ |
| Backup location | _(folder or drive)_ |
| Uptime monitor | _(service name)_ |
| Error tracker | _(service name)_ |
| Domain | _(if any)_ |
| Daily billing schedule | _(Task Scheduler "RentalManagerBilling", Vercel Cron, or pg_cron)_ |

## Making changes later
Start a Claude Code session with `SPEC.md`, `PROGRESS.md` and the `docs/` folder. Say which phase or change you want; new features are added as new phases.

## Log
| Date | What | Result |
|---|---|---|
| 2026-11-24 | Restore test of the **development** database (backup → temporary database → compare) | **Passed:** properties, tenants, leases, co-tenants, charges, payments, expenses, audit rows and lease balance totals all matched. A wrong backup password was refused. |
| _(production)_ | First restore test on production | _(to do)_ |
