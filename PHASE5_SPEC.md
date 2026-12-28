# Phase 5 Spec – Launch Readiness

_Version 1 · 2026-11-24 · Part of SPEC.md §7 (Phase 5). Status: **partly built on 2026-11-24 using the §11 recommended defaults where they could be done locally; the access-protection passcode was built, then removed at the owner's request.** Production hosting, monitoring, real data and sign-off are still to do (see PROGRESS.md)._

## 1. Goal
Move from "works on my computer with sample data" to **"safe to hold real tenants' information and money records"**. Phase 5 adds no new features. It makes sure that:
- the live app runs on its own **clean production database**, separate from the sample data
- **only you can open it**
- **nothing is lost**: backups exist, and restoring from one has actually been tested
- **you hear about problems**: errors, the site being down, or billing not running
- the **legal terms** the app enforces have been reviewed by a Georgia attorney
- your **real data is entered and matches your own records** before automation is switched on

**Rule for this phase:** no real tenant information goes into the live app until §10 steps 5.1–5.5 are done and signed off.

## 2. In and out of scope

**In Phase 5**
- The production setup.
- Access protection.
- Security hardening and a security review.
- Backups and a restore test.
- Monitoring and alerts.
- The attorney review package.
- Entering real data, with opening balances.
- An operations runbook.
- A launch checklist and sign-off.

**Not in Phase 5**

| Item | Note |
|---|---|
| New features | Ask for them after launch; they're added as new phases. |
| Tenant logins or a portal, online payments | Out of scope for v1 (SPEC §8) |
| Legal advice | The app and this spec only prepare questions for the attorney. Decisions on terms are yours and your attorney's. |

## 3. Two separate environments

| | **Development** | **Production (live)** |
|---|---|---|
| Purpose | Building and checking new steps | Your real properties, tenants and money |
| Database | The current one, with sample data (Section 12) | **A new, empty database:** Sections 01–11 plus 14 and 15. **Section 12 is never run here.** |
| App | `npm run dev` on your computer | The deployed site (§11 decision 2) |
| Settings file | `.env.local` | Hosting provider's settings. **Different passwords and keys from development.** |
| Automatic late fees | On for testing | **Off** until the attorney review is done (§7) |

- The sample data can't be cleaned out of a database, because money records can't be deleted. That's why production must start fresh.
- Never point the development app at the production database, or the other way round. The app shows a small **"DEV"** badge whenever it isn't running in production.

## 4. Access protection (step 5.2)
The app has no login (SPEC §1). **Before real data goes in, choose one protection** (§11 decision 1):

| Option | How it works | Notes |
|---|---|---|
| **A. App passcode** (recommended) | One passcode screen in front of every page and action. After you enter it, a secure cookie keeps you signed in for 30 days on that device. Five wrong tries lock that browser out for 15 minutes. | Built into the app, so there are no extra services or costs. The passcode is stored only as a scrambled hash in the hosting settings. A **"Sign out everywhere"** button changes a secret, which logs out every device. |
| B. Hosting-level password | The hosting provider asks for a password before showing the site. | May need a paid hosting plan; check before choosing. |
| C. An access service (for example Cloudflare Access) | A service in front of the site sends a one-time code to **your email** before letting you in. | Strongest; needs your own domain and extra setup. |
| D. Stay fully open | Anyone with the address can see and change everything. | **Not recommended** once real tenant names, phone numbers and balances are stored. |

**Whichever option you choose:**
- `/api/health` stays reachable without the passcode for the uptime monitor (§8), but returns only `{"ok":true}` or `{"ok":false}` and no data.
- `/api/cron/billing` stays protected by its own secret key (Phase 4).
- Pages still tell search engines not to list the site.

## 5. Security hardening and review (step 5.3)

### 5.1 Hardening (built in this step)
- **Security headers** on every page:
  - only HTTPS
  - no embedding in other sites
  - no guessing of file types
  - a strict list of where scripts may load from
  - referrer limited
- **Rate limits** on the passcode screen, **Run now**, file uploads and every form that saves: generous for one person, but enough to stop a script from flooding the database.
- **File uploads:** only the allowed types (images and PDF), a 10 MB maximum, files renamed on upload, and viewing only through short-lived links (Phase 2, step 2.9).
- **Error pages never show technical details** to the browser. Details go to the error log (§8) instead.
- **Dependencies:** run `npm audit` and fix anything rated high or critical. Pin versions with `package-lock.json`.

### 5.2 Security review checklist
Each item has a check you run, and a result to write down in `docs/SECURITY_REVIEW.md`.

| # | Check | Expected result |
|---|---|---|
| 1 | List the `rental_app` permissions in pgAdmin (query provided) | Exactly what SPEC §6 lists: no delete on money tables, no write to the audit log |
| 2 | Row-level security on every table (query provided) | All tables show `true` |
| 3 | Supabase only: try reading a table with the public key (script provided) | Refused |
| 4 | Try deleting a payment in pgAdmin as admin | Refused ("cannot be deleted") |
| 5 | Search the code for secrets and `NEXT_PUBLIC_` | No keys or passwords in code; nothing secret starts with `NEXT_PUBLIC_` |
| 6 | `git ls-files` (if using Git) | `.env.local` is **not** listed |
| 7 | Open any page in a private browser window without the passcode | The passcode screen; no data visible |
| 8 | Call `/api/cron/billing` without the secret | Refused |
| 9 | Open an uploaded file's link after 10 minutes | Expired |
| 10 | Check the site with a free security-header checker | All headers from §5.1 are present |
| 11 | `npm audit` | No high or critical issues |
| 12 | Production passwords and keys | Different from development; stored only in the hosting settings and your password manager |

## 6. Backups and restore (step 5.4)
**A backup that has never been restored doesn't count.** This step proves restoring works.

**Automatic backups**
- **Nightly**, using whatever your database host offers, **plus your own copy**:
  - a weekly `pg_dump` of the production database (the script is provided), saved somewhere **separate** from the database host, such as your cloud drive
  - keep at least the last **8 weekly** copies and the last **12 monthly** copies
- The backup files contain tenant information, so they're **encrypted** (password-protected archive). The password lives in your password manager.

**Uploaded files** (receipts, photos, lease PDFs) are backed up on the same schedule.

**Restore test** (once now, then **every quarter**):
1. Create a temporary empty database.
2. Restore the latest backup into it.
3. Run the check queries (the record counts match production; `lease_balances` totals match).
4. Write the date and result in `docs/RUNBOOK.md`.
5. Delete the temporary database.

**What restore means:** if the live database is lost, it comes back to the last backup. Anything entered after that backup has to be re-entered. The runbook (§9) explains how.

## 7. Attorney review (step 5.6)
The app **enforces** lease terms automatically: late fees, grace periods and due dates. It also **produces** documents tenants will see: receipts now, and notices and reminders if Phase 4 Part B is built. A Georgia attorney should review them before they're used with real tenants.

**This step produces a review package** (`docs/ATTORNEY_REVIEW_PACKAGE.md`, exportable to PDF) containing:
1. **How the app applies lease terms:**
   - one late fee per month
   - when a payment counts as late, and the grace-period rule
   - proration of partial months
   - how payments are applied (oldest charge first)
   - how credits are handled
   - the returned-check fee, which is offered but never automatic
2. **Every tenant-facing text the app produces:** the receipt, and any reminder or late-notice email texts from Phase 4 Part B.
3. **Your lease template(s)**, which you provide, and a summary of each real lease's terms as entered in the app.
4. **Questions for the attorney.** These are not answers; they are for the attorney to confirm:
   - Are the late-fee amounts and the grace period in my leases enforceable as written?
   - Is charging one flat late fee per month, after the grace period, consistent with my lease and Georgia law?
   - Is the returned-check fee I plan to charge allowed, and what is the maximum?
   - Is prorating partial months by days consistent with my lease?
   - What are my obligations for **security deposits** (holding, records, move-in and move-out inspection lists, and the deadline and method for returning them)? Does the app need to track anything more?
   - What must a **late notice** or **notice to pay** contain before any further action? Should the app send any notice at all, or should I send them myself?
   - Do I need to tell tenants how their information is stored and used?
   - Anything about **record keeping**: how long should payment and lease records be kept?

**Outcome:**
- Your attorney's answers are recorded (in your words) in `docs/ATTORNEY_REVIEW_OUTCOME.md`, with the date.
- Any changes go into the app as normal steps: template text, lease fields, settings, or new tracking for deposits.
- **Only after this outcome is recorded** can automatic late fees be switched on in production (Phase 4 §10 decision 6).

## 8. Monitoring and alerts (step 5.5)
You hear about problems by **email or text**, not by noticing them yourself.

| What | How | Alert when |
|---|---|---|
| **Site down** | An uptime service checks `/api/health` every 5 minutes. | Two failed checks in a row, then again when it recovers |
| **App errors** | An error-tracking service records crashes with technical details, never shown to the browser. Tenant information is removed from error reports before they're sent. | The first time a new kind of error appears |
| **Billing not running** (Phase 4) | `/api/health` also reports how many hours since the last successful billing run (no other data). The uptime service watches for a "stale" flag. | No successful run for more than 36 hours |
| **Billing failed** | A failed run is logged (Phase 4) and shown on the dashboard. | Shows as an app error alert |
| **Backup missed** | The backup script reports success or failure each week. | A missed or failed weekly backup |

Each alert in `docs/RUNBOOK.md` says what it means and what to do.

## 9. Runbook and handover (step 5.8)
`docs/RUNBOOK.md`, written in plain language, covers:
- **Monthly routine** (about 10 minutes):
  1. Check the 1st-of-month billing run.
  2. Review "Who owes".
  3. Review "Late fees to review".
  4. Record any payments received.
- **Quarterly:** a restore test (§6); `npm audit`; review who has the passcode; confirm the backups are arriving.
- **Yearly:** check every lease's dates and terms against the signed leases; export year-end reports (Phase 4 Part B) for the accountant.
- **When an alert arrives:** what each alert means and the steps to take.
- **Restoring from backup:** step by step.
- **Changing the passcode or other passwords:** where each one is used, and how to change it without breaking the app.
- **Where everything is:** hosting account, database host, backup location, monitoring services and domain (names of services only, **never passwords**).
- **Making changes later:** start a Claude Code session with `SPEC.md`, `PROGRESS.md` and the `docs/` folder.

## 10. Steps and checks
One step at a time. **Steps 5.1–5.5 must be done before any real tenant information is entered.**

| Step | Delivers | Check |
|---|---|---|
| 5.1 | **Production setup:** hosting chosen (§11 decision 2); fresh production database (Sections 01–11, 14, 15; **not** 12); `rental_app` with a new password; app deployed with production settings | The live dashboard shows **0 properties · 0 tenants · $0.00 owed**. `/api/health` → `{"ok":true}`. The development app still shows the sample data and the **DEV** badge; production doesn't. |
| 5.2 | **Access protection** (§4, per decision 1) | A private browser window shows only the passcode screen. A wrong passcode 5 times locks for 15 minutes. The right passcode opens the app. "Sign out everywhere" logs out a second device. |
| 5.3 | **Hardening + security review** (§5) | All 12 review checks pass and are written down in `docs/SECURITY_REVIEW.md`. |
| 5.4 | **Backups + first restore test** (§6) | The first nightly and weekly backups exist in two places. The restore test passes and is recorded in the runbook. |
| 5.5 | **Monitoring + alerts** (§8) | Stop the app or block `/api/health` for 15 minutes: a "down" alert arrives, then a "recovered" one. Trigger a test error: an error alert arrives. Make billing look stale on a test database: a stale alert arrives. |
| 5.6 | **Attorney review package** (§7) | The package is complete and sent to your attorney. The outcome is recorded later (this step can run alongside 5.7). |
| 5.7 | **Real data entry + opening balances** (§10.1) | Each lease's balance in the app equals your own records (signed off lease by lease). Automatic rent is on with the correct "Bill automatically from" month; automatic late fees are **off**. |
| 5.8 | **Runbook** (§9) | Read through it with me; every alert and routine has clear steps. |
| 5.9 | **Launch sign-off** (§12) | Every box in §12 ticked. |

### 10.1 Entering real data (step 5.7)
Enter your data in this order:
1. **Settings:** business name, phone, mailing address (shown on receipts).
2. **Properties.**
3. **Tenants.**
4. **Vendors.**
5. **Leases**, copying the terms **exactly** from each signed lease. Set **"Bill automatically from"** to the **first month the app should bill**. Earlier months are handled by the opening balance in step 6.
6. **Opening balances** for any lease that already owes money, or has a credit, on the day you start:
   - **Money owed:** a charge of type **Other**, described as "Opening balance as of [your start date]", for the amount owed.
   - **A credit:** a payment with method **Other** and reference "Opening credit as of …".
   - **Security deposits held:** recorded the way your attorney advises (§7). Until then, put them in the lease's deposit field only. **Don't** add them as charges.
7. **Open maintenance requests**, and **this year's expenses** if you want year-to-date totals to be complete.
8. **Check:** for each lease, compare the app's balance with your own records, then write "matches" with the date in `PROGRESS.md`.
9. Switch on the **daily billing schedule**. Leave **automatic late fees off** until the attorney outcome is recorded.

## 11. Decisions needed from you
1. **Access protection** (§4): **Recommended: A, the app passcode.** No extra services, works on any host, and you can sign out every device at once.
2. **Production hosting.** **Recommended: Vercel for the app + Supabase for the database and files.** Daily billing then runs inside the database (Phase 4), and backups are offered by the host. If you'd rather keep everything on your own computer, the app only works there, and only while the computer is on. That rules out using it on your phone away from home.
3. **Where your own backup copies go:** for example your cloud drive, or an external disk you keep somewhere else. **Recommended:** a cloud drive you already use, in an encrypted archive.
4. **Monitoring services.** **Recommended:** free tiers of a well-known uptime monitor and error tracker. I'll suggest specific services and confirm what their free plans cover before you sign up. Per SPEC §2, nothing that costs money is set up without your approval.
5. **Custom web address** (for example `rent.yourname.com`): optional. You need one if you choose access option C, or want emails from your own domain (Phase 4 Part B).
6. **Your attorney:** you choose and contact them. I prepare the package (§7).
7. **Start month for real billing:** which month should the app start billing automatically (§10.1 step 5)? **Recommended:** the 1st of the month after your data is entered and checked.

## 12. Launch checklist (done when)
- [ ] Production database is fresh: no sample data, and Section 12 was never run on it.
- [ ] Production passwords and keys differ from development and are kept only in the hosting settings and your password manager.
- [ ] Access protection is on and checked from a private browser window.
- [ ] All 12 security review checks pass and are recorded.
- [ ] Nightly and weekly backups are running, and a **restore test has passed** and is recorded.
- [ ] Uptime, error, stale-billing and missed-backup alerts have each been **tested** and arrived.
- [ ] The attorney review package was sent, **and the outcome is recorded**. Any required changes are made.
- [ ] Real data is entered; **every lease balance matches your records** and is signed off.
- [ ] The daily billing schedule is on; automatic late fees are on **only if** the attorney outcome allows it.
- [ ] The runbook is complete and read through.
- [ ] `npm run build` finishes with no errors. `SPEC.md`, `PROGRESS.md` and the database script are up to date.
- [ ] **You sign off:** "Rental Manager v1 is live", with the date, in `PROGRESS.md`.
