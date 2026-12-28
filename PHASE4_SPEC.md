# Phase 4 Spec (Part A) – Automatic Monthly Rent and Late Fees

_Version 1 · 2026-11-23 · Part of SPEC.md §7 (Phase 4). Status: **built and checked on 2026-11-23 using the §10 recommended defaults** (scheduler: Windows Task Scheduler; see PROGRESS.md). Part B is still to come._
_Part B of Phase 4 (reminder and late-notice emails, lease-renewal alerts, reports) will be specified separately._

## 1. Goal
Stop entering rent by hand. Every day, the app checks every lease and:
- **creates the month's rent charge** for each lease that should be billed, and
- **adds a late fee** when rent is still unpaid after the grace period, if the lease has a late fee.

The same day can be run as many times as you like: **it never creates the same charge twice, and it never re-creates a charge you voided.**

## 2. In and out of scope

**In Part A**
- Automatic rent charges, with optional proration for partial months.
- Automatic late fees.
- A daily schedule, plus a **Run now** button.
- A **Billing** screen: a preview of what the next run would create, the run history, and settings.
- Per-lease billing settings.
- A dashboard status line.

**Not in Part A**

| Item | Where it lives |
|---|---|
| Emails to tenants (rent due reminders, late notices) | Phase 4 Part B |
| Lease-renewal alerts to the landlord | Phase 4 Part B |
| Rent roll, income/expense reports, year-end CSV/PDF | Phase 4 Part B |
| Daily or growing late fees, interest | Not planned. One flat fee per month, from the lease. |
| Changing a lease's rent on a set future date (rent increases) | Not planned; edit the lease when the new rent starts. |

## 3. How a daily run works
**Run date** = **today in Georgia (America/New_York)**. A run can never be for a future date.

### 3.1 Which leases get rent charges
A lease is billed for a month when **all** of these are true:
1. Status is **Active**.
2. **Automatic billing** is on for the lease (new field, default on).
3. The month is **on or after the lease's "Bill automatically from" month** (new field, see §6), and **no later than the run date's month**.
4. The lease covers at least one day of that month: its start date is on or before the month's last day, and its end date is on or after the month's first day.
5. **No rent charge for that lease and month exists at all, live or voided.** This rule is what stops the job from re-creating rent you voided on purpose, for example when you waived a month or fixed it by hand.

**When:** a month's rent is created **on the 1st of the month** (see §10 decision 2), or on the first run after that if a run was missed.

### 3.2 What the rent charge looks like

| Field | Value |
|---|---|
| Type | Rent |
| Period | That month (YYYY-MM) |
| Due date | The lease's due day in that month. If the lease **starts** after that day, its start date instead. |
| Amount | The lease's monthly rent, or **prorated** for a partial first or last month (§3.3) |
| Description | "Rent – December 2026", or "Rent – January 2027 (prorated 6/31 days)" |
| Source | **auto** (new field), plus the id of the run that created it |

### 3.3 Proration (if §10 decision 3 = prorate)
- **Days in the lease that month ÷ days in that month × monthly rent**, rounded to the nearest cent (half a cent rounds up).
- Only first and last months can be partial. A lease that starts and ends in the same month is prorated once.
- Example: Jordan's lease ends **Jan 6, 2027**. January rent is 6 ÷ 31 × $2,100.00 = **$406.45**.

### 3.4 Catching up after missed runs
- Each run creates **every missing month** from "Bill automatically from" up to the current month. If the app was off from Nov 28 to Jan 3, the Jan 3 run creates both December and January.
- The **preview** (§5.1) always shows catch-up charges before they're created, so nothing surprising appears.

### 3.5 Late fees
A late fee is created for a month when **all** of these are true:
1. The lease has a **late fee** amount (blank means never).
2. **Automatic late fees** are switched on in Settings (**off by default**, §10 decision 6), and automatic billing is on for the lease.
3. A **live rent charge** exists for that month.
4. **The grace period has passed.** The late date is the rent's due date + grace days + 1 day, and the run date is on or after it.
   - Example: due Nov 1 with 5 grace days, so late from **Nov 7**.
5. **Rent for that month was still unpaid at the end of the grace period.** Payments are applied to the oldest charges first, matching Phase 3:

   > **still owed** = (all live charges due on or before that rent's due date) − (all live payments dated on or before the last grace day)

   A late fee is added only if **still owed is more than $0** (or more than a minimum amount, if §10 decision 5 sets one). Payments dated after the grace period don't stop the fee, because the rent was late.
6. No late fee for that lease and month exists at all, live or voided. So a fee you waived (voided) is never added back, and a month gets at most one late fee (also enforced by the database).
7. The rent month is on or after the lease's "Bill automatically from" month, so months handled before Phase 4 never get back-billed late fees.

**What the late-fee charge looks like:**

| Field | Value |
|---|---|
| Type | Late fee |
| Period | Same month as the rent |
| Due date | **The late date** (for example Nov 7), the same whatever day the run happens |
| Amount | The lease's late fee amount |
| Description | "Late fee – November 2026" |
| Source | **auto** |

**Late fees are created for active leases only.** For an ended lease, add any late fee by hand (Phase 3).

### 3.6 After a late fee: when a payment is entered late
Sometimes a check arrives on time but is recorded days later. When a payment is saved with a **paid date inside the grace period** of a month that already has an **auto** late fee, the app shows:

> "A late fee was added for November 2026, but this payment is dated within the grace period. If rent is now fully paid on time, void the late fee." with a **Void late fee** button (reason: *Charged in error*).

The **Billing** screen also lists these as **"Late fees to review"** until each one is voided or dismissed.

### 3.7 Safety rules
- **One run at a time.** A run that starts while another is going waits, then finds nothing left to do.
- **All or nothing.** If anything fails, the run's charges are undone, the run is logged as **failed** with the error, and the dashboard shows a warning. The next run tries again.
- **No future dates:** a run for tomorrow or later is refused.
- **Everything is logged:** every charge created goes through the normal audit log, and each run is recorded in the run history (§6).
- **Only the database function creates automatic charges.** The schedule, the **Run now** button and pgAdmin all call that same function, so the rules are identical whichever way it's started.

## 4. When runs happen
- **Daily at 6:00 am Georgia time**, using whichever scheduler fits your hosting (§10 decision 1):

  | Hosting | Scheduler |
  |---|---|
  | App on Vercel | **Vercel Cron** calls a protected address in the app, `/api/cron/billing`, which requires a secret key. |
  | Database on Supabase | **pg_cron** runs the function inside the database itself, so the app doesn't even need to be running. |
  | Postgres on your computer | **Windows Task Scheduler** runs `npm run billing` each morning. This only works when the computer is on, but missed days are caught up (§3.4). |

- **Run now:** a button on the Billing screen runs today's billing immediately. It's safe to press any time.

## 5. Screens

### 5.1 Billing screen (new menu item: **Billing**)

**Top: status**
- "Last run: today 6:00 am · 3 rent charges, 1 late fee · Success". If the last successful run was more than 2 days ago, a red **"Billing hasn't run since Nov 20"** shows instead.
- Buttons: **Preview next run** and **Run now**.

**Preview** (a dry run, which creates nothing):
- Lists every charge a run today would create: lease, type, month, due date, amount, and a reason (for example "Prorated 6/31 days", "Catch-up month", "Unpaid $1,450.00 at end of grace").
- **Run now** creates exactly what the preview showed. If something changed in between, the run reports what it actually did.

**Run history:** the date, how it was started (schedule or button), the status, how many rent charges and late fees were created, and their total. Clicking a run shows the charges it created, each linking to its lease ledger.

**Late fees to review:** see §3.6.

**Settings** (stored in the `settings` table):
- **Automatic rent charges:** on/off. Default **on**.
- **Automatic late fees:** on/off. Default **off**, until the lease and late-fee terms are reviewed (Phase 5).
- **Prorate partial months:** on/off (§10 decision 3).
- **Minimum unpaid amount for a late fee:** default $0.00 (§10 decision 5).

### 5.2 Lease form: new fields
- **Automatic billing:** on/off. Default **on**. Turn it off for a lease you want to bill by hand.
- **Bill automatically from:** a month. For new leases it defaults to the **start month**. The form explains: "Rent is created automatically for this month and every month after it, while the lease is active."
- **Activating a lease** whose "Bill automatically from" month is in the past shows a warning: "Activating this lease will create rent for Sep, Oct and Nov 2026 on the next run. Change 'Bill automatically from' if those months were already handled."

### 5.3 Lease ledger (Phase 3)
- Automatic charges show a small **Auto** label. Clicking it opens the run that created the charge.
- **Voiding** an auto charge works like any other void, and the next run will **not** re-create it.

### 5.4 Dashboard
- Adds the billing status line from §5.1 and a **"Late fees to review (N)"** link when there are any.

## 6. Database changes (new Section 15)
_It depends on Section 14 (Phase 3) for the `settings` table. If Section 14 wasn't added, Section 15 creates `settings` itself._

| Change | Detail |
|---|---|
| `leases.auto_billing` | boolean, default true |
| `leases.bill_from_month` | date (always the 1st of a month), optional. Blank means the lease's start month. **For leases that already exist when Section 15 is run: set to the current month**, so no past months are back-billed (§10 decision 4). |
| `charges.source` | 'manual' or 'auto', default 'manual'. Every existing charge becomes 'manual'. |
| `charges.billing_run_id` | Links an auto charge to its run. |
| `billing_runs` table | id, run_date, trigger (schedule/manual), status (running/success/failed), started_at, finished_at, rent_count, late_fee_count, total_cents, error |
| `late_fee_reviews` table | late-fee charge id, the payment that triggered the review, created_at, resolved_at, resolution (voided/dismissed) |
| `settings` columns | auto_rent_enabled (default true), auto_late_fees_enabled (default **false**), prorate_partial_months, late_fee_min_unpaid_cents (default 0) |
| `preview_billing(run_date)` | A function that returns the charges a run would create and changes nothing. Read-only for `rental_app`. |
| `run_billing(run_date, trigger)` | A function that creates the charges in one transaction, uses a lock so only one run happens at a time, refuses future dates, and logs to `billing_runs`. `rental_app` may run it; it can't otherwise create auto charges. |

As with every section: safe to run again, and it ends with check queries and their expected results.

## 7. Worked examples on the sample data
Assumptions: sample data loaded on **Nov 22, 2026**; Section 15 run in **November 2026**, so all three leases have "Bill automatically from" = **Nov 2026**; proration on; automatic late fees switched **on for testing**; no other changes.

| Lease | Rent | Due day / grace | Late fee | Lease dates |
|---|---|---|---|---|
| Jordan Avery – Maple Ridge | $2,100.00 | 1st / 5 days | $75.00 | ends **Jan 6, 2027** |
| Riley Chen – Windward | $2,450.00 | 1st / 5 days | $100.00 | Jul 1, 2026 – Jun 30, 2027 |
| Morgan Patel – Haynes Bridge | $1,950.00 | 1st / 3 days | none | Sep 1, 2026 – Aug 31, 2027 |

November state: Jordan paid $2,100.00 on Nov 1. Riley paid $1,000.00 on Nov 1 and owes $1,450.00. Morgan paid nothing and owes $1,950.00.

| Preview as of | Should list | Why |
|---|---|---|
| **Nov 23, 2026** | **1 charge: Riley, Late fee – November 2026, $100.00, due Nov 7** | November rent already exists for all three, so no rent is created. Riley still owed $1,450.00 at the end of grace (Nov 6). Jordan paid on time. Morgan's lease has no late fee. |
| **Dec 1, 2026** (no new payments) | **Rent – December 2026** for Jordan $2,100.00, Riley $2,450.00, Morgan $1,950.00 (total **$6,500.00**), plus Riley's November late fee if it wasn't already created | All three leases cover all of December. |
| **Dec 7, 2026** (Dec rent created, no payments since Nov 1) | **Late fee – December 2026**: Jordan **$75.00**, Riley **$100.00** | Both still owe at the end of grace (Dec 6). Morgan has no late fee. |
| **Jan 1, 2027** | Rent – January 2027: Jordan **$406.45** "(prorated 6/31 days)", Riley $2,450.00, Morgan $1,950.00 | Jordan's lease ends Jan 6. |
| **Feb 1, 2027** | Riley and Morgan only | Jordan's lease has ended. |

**Behaviour checks:**
- **Run twice in a day:** the second run on Nov 23 creates **0** charges.
- **Voided fee stays voided:** void Riley's November late fee with reason *Waived*. The next preview does **not** list it again.
- **Late payment entered:** on Dec 8, record a $2,100.00 check for Jordan dated **Dec 3** (inside the grace period), after his December late fee was created. The app shows the "void the late fee" prompt (§3.6), and the fee appears under **Late fees to review**.

You can only check previews for future dates. A real run always uses today's date.

## 8. Steps and checks

| Step | Delivers | Check |
|---|---|---|
| 4.0 | Database Section 15 | Its check queries pass. The 3 sample leases have `bill_from_month` = **2026-11-01** and `auto_billing` = true. All existing charges show `source = 'manual'`. Automatic late fees are **off**. |
| 4.1 | Preview, in pgAdmin and on the Billing screen | `select * from preview_billing('2026-11-23')`, with late fees switched on for the test, returns only Riley's $100.00 November late fee. The previews for **Dec 1**, **Dec 7** and **Jan 1** match §7. With late fees **off**, the Nov 23 preview is **empty**. |
| 4.2 | Run now + run history | With late fees on, **Run now** creates Riley's $100.00 fee. His balance goes from $1,450.00 to **$1,550.00**, the history shows a successful run with 1 late fee, and the ledger shows the **Auto** label. A second **Run now** creates **0**. **Void** the fee (reason *Waived*); the next preview doesn't list it again. |
| 4.3 | Lease form fields + the activation warning | A new pending lease starting Sep 1, 2026 shows "Bill automatically from: Sep 2026". Activating it shows the back-billing warning naming Sep, Oct and Nov. Turning automatic billing off removes it from the preview. |
| 4.4 | Late-fee review prompt | A test payment dated inside the grace period of a month with an auto late fee shows the prompt, and the review list shows it. **Void late fee** clears it. |
| 4.5 | Daily schedule | The schedule is set up for your hosting (§4). The next morning the history shows a **schedule**-started run at about 6:00 am. Turn the scheduler off for one day, then on: the following run catches up. |
| 4.6 | Dashboard status line | Shows the last run. After faking an old last run in pgAdmin (test database only), the red "Billing hasn't run since…" warning appears. |

## 9. Done when
- Every check in §8 passes, and the previews match §7 exactly.
- **Running billing any number of times on the same day creates each charge only once.**
- **Voided charges are never re-created.**
- Automatic late fees are **off** until the landlord switches them on, after the Phase 5 attorney review.
- After any run, the ledger's final balance still equals `lease_balances` for every lease.
- `npm run build` finishes with no errors. `PROGRESS.md`, `SPEC.md` and the database script are up to date.

## 10. Decisions needed from you
1. **Scheduler**, which depends on hosting: Vercel Cron, Supabase pg_cron, or Windows Task Scheduler (§4). **Recommended:** pg_cron if your database is on Supabase, since it runs even when the app isn't.
2. **When a month's rent is created.** **Recommended: on the 1st of the month.** The alternative is a set number of days before the due date, for example 5 days early, so Part B reminder emails can quote the exact charge.
3. **Partial months.** **Recommended: prorate by days**, so a lease that ends Jan 6 is charged 6/31 of a month. The alternatives are always charging a full month, or creating no charge for partial months and flagging them for you to enter by hand.
4. **Leases that exist before Phase 4.** **Recommended: bill automatically from the month Section 15 is run.** Earlier months are assumed already handled. Otherwise the first run could back-bill months that were already charged by hand or settled.
5. **Minimum unpaid amount before a late fee.** **Recommended: $0.00**, meaning any unpaid amount, following the lease. You can set a small amount such as $25.00, so a few dollars short doesn't trigger a full fee, if your lease allows that.
6. **Automatic late fees off until the attorney review.** **Recommended: yes.** Georgia late-fee terms must come from the lease and be reasonable, and Phase 5 includes an attorney review of the lease and late-fee templates. Until then, the preview still shows which fees *would* be added, so you can add them by hand if you choose.
7. **Lease and late-fee terms** used by the automation (rent, due day, grace days, late fee) come only from each lease's record. **Please confirm** that each real lease's record will match the signed lease before automatic billing is turned on for it.
