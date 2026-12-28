# Phase 2 Spec – Landlord Screens and Dashboard

_Version 1 · 2026-11-22 · Part of SPEC.md §7 (Phase 2). Status: **draft, waiting for owner approval of §8 decisions**._

## 1. Goal
Let the landlord manage everything from the browser instead of pgAdmin:
- **add, edit and archive** properties, tenants, vendors, leases, maintenance requests and expenses
- see a **dashboard** with this month's rent, occupancy, open repairs, year-to-date money and upcoming dates

## 2. In and out of scope

**In Phase 2**
- Screens for properties, tenants, vendors, leases, maintenance requests and expenses: a list, add, edit, a detail page, archive or un-archive, and delete where allowed.
- The dashboard.
- File uploads (receipts, lease PDFs, maintenance photos) in the last step, 2.9, once storage is decided (§8).

**Not in Phase 2**

| Item | Where it lives |
|---|---|
| Recording payments, voiding charges and payments, lease ledger | Phase 3 |
| Creating charges (monthly rent, late fees, deposits) | Phase 4 |
| Emails and reminders, reports, CSV/PDF export | Phase 4 |
| Login or passcode | Phase 5 decision |

Until Phase 3, payments and charges come only from the sample data. The dashboard reads them, but no screen creates them yet.

## 3. Rules for every screen

### Lists
- Show **active** records by default, with a **"Show archived"** switch. Archived rows are greyed out and labelled *Archived*.
- **On a phone:** one card per record. **On a computer:** a table.
- Each list has a search box (name, address, email or phone, as relevant) and the filters listed for that screen.
- Empty list: a short message and an **Add** button.
- Each row opens that record's **detail page**.

### Add and edit forms
- One form is used for both adding and editing.
- Required fields are marked `*`.
- **Money is typed in dollars** (for example `2,100` or `2100.00`) and stored as cents. It's shown as `$2,100.00`.
- Dates use a date picker. "Today" means today in Georgia.
- **Save** goes back to the detail page with a green "Saved" message. **Cancel** goes back without saving.
- **Errors appear in plain English at the top of the form.** The form keeps what was typed. Every database rule (SPEC §5) has a matching message. Examples:

  | Database refusal | Message shown |
  |---|---|
  | Second active lease on a property | "This property already has an active lease. End that lease first." |
  | Zip format | "Zip must be 5 digits, like 30040." |
  | End date before start date | "End date must be after the start date." |
  | Delete of a record with history | "This record has history, so it can't be deleted. Archive it instead." (with an **Archive** button) |

- Validation runs in the browser for quick feedback, but **the server always checks again**, so the database rules are the final word.

### Archive and delete
- **Archive** hides a record from lists and drop-downs but keeps all its history. **Un-archive** brings it back.
- **Delete** is offered only for properties, tenants, vendors and maintenance requests, and asks "Are you sure?" first. If the record has history, the database refuses, and the error message above is shown.
- Leases and expenses are never deleted (SPEC §5).

### Drop-downs
Drop-downs (property, tenant, vendor) list **active records only**, sorted A–Z. When you edit an old record that points at an archived one, the archived name is still shown.

### Technical rules (for Claude Code)
- All reads happen in server components; all writes happen in **server actions**. The browser never touches the database.
- All queries go through `lib/db/` with parameters, never by joining strings together.
- Each table gets one query file (`lib/db/properties.ts` and so on) and one form-checking file (`lib/validation/…`).
- Dates come from `lib/dates.ts` (Georgia time). Money comes from `lib/money.ts`.
- Pages show the newest data (no caching) after every save.

## 4. Screens

### 4.1 Properties (step 2.2)

**List columns:** Name · City · Current tenant · Rent · Status (**Occupied** if there's an active lease, otherwise **Vacant**)
**Filters:** city; Occupied/Vacant.

**Form**

| Field | Required | Rules |
|---|---|---|
| Name | ✓ | e.g. "Maple Ridge House" |
| Address | ✓ | |
| City | ✓ | |
| State | ✓ | 2 letters, default **GA** |
| Zip | ✓ | 12345 or 12345-6789 |
| Purchase date | | |
| Purchase price | | dollars ≥ 0 |
| Market rent | | dollars ≥ 0 |
| Property tax due date | | |
| Insurance due date | | |
| Insurance policy no. | | |
| Notes | | |

**Detail page**
- Address, all fields, the current lease and tenant
- Lease history
- Open maintenance requests
- This year's expenses and their total
- Buttons: **Edit**, **Archive**, **New lease**, **New maintenance request**, **New expense**

### 4.2 Tenants (step 2.3)

**List columns:** Name · Phone · Email · Current property (or "No active lease")

**Form**

| Field | Required | Rules |
|---|---|---|
| Full name | ✓ | |
| Phone | | |
| Email | | must look like an email |
| Emergency contact | | name and phone, free text |

**Detail page:**
- All fields
- Current lease with its balance (from `lease_balances`)
- Lease history
- Maintenance requests they reported
- Phone and email as tap-to-call and tap-to-email links

### 4.3 Vendors (step 2.4)

**List columns:** Name · Trade · Phone · Open jobs
**Filter:** trade.

**Form**

| Field | Required | Rules |
|---|---|---|
| Name | ✓ | |
| Trade | | free text (plumbing, HVAC, electrical…) |
| Phone | | |
| Email | | must look like an email |
| Notes | | |

**Detail page:** all fields, their maintenance jobs, and expenses paid to them this year (with total).

### 4.4 Leases (step 2.5)

**List columns:** Property · Tenant · Rent · Start – End · Status · Balance
**Filters:** status (default **Active**), property. If an active lease ends within 60 days, it shows a badge, for example "Ends in 45 days".

**Form**

| Field | Required | Rules |
|---|---|---|
| Property | ✓ | active properties |
| Tenant | ✓ | active tenants |
| Start date | ✓ | |
| End date | ✓ | after start date |
| Monthly rent | ✓ | dollars > 0 |
| Rent due day | ✓ | 1–28, default **1** |
| Grace days | ✓ | 0–31, default **5** (§8) |
| Late fee | | dollars > 0; blank = no late fee |
| Security deposit | ✓ | dollars ≥ 0, default $0 |
| Status | ✓ | Pending / Active / Ended, default **Pending** |

**Actions**
- **Activate**: from Pending to Active. Refused if the property already has an active lease.
- **End lease**: from Active to Ended. It asks for confirmation and shows the current balance as a warning if money is still owed.
- **No delete.** A wrong lease is set to Ended and gets a note (see §8).

**Detail page**
- The terms
- The balance (charged, paid, balance) from `lease_balances`
- A read-only list of charges and payments (the full ledger comes in Phase 3)
- Maintenance requests for the property during the lease

**Changes are logged.** Editing rent or late-fee terms on an active lease writes an audit log entry automatically (SPEC §5). The form says so beside the rent fields.

### 4.5 Maintenance requests (step 2.6)

**List columns:** Priority · Title · Property · Status · Vendor · Scheduled
**Sort order:** emergency, then high, medium, low; within each, oldest first.
**Filters:** status (default **Open + In progress**), property, priority.

**Form**

| Field | Required | Rules |
|---|---|---|
| Property | ✓ | active properties |
| Reported by (tenant) | | tenants on that property's active lease are listed first |
| Title | ✓ | |
| Description | | |
| Priority | ✓ | Low / Medium / High / Emergency, default **Medium** |
| Status | ✓ | Open / In progress / Done, default **Open** |
| Vendor | | active vendors |
| Cost | | dollars ≥ 0 |
| Scheduled for | | date |

**Quick actions on the detail page:** **Start** (In progress), **Mark done** and **Reopen**.
- **Mark done** fills in the completed date automatically, and **Reopen** clears it, so the database rule "completed only when done" always holds.
- **Mark done** with a cost offers "Also record this as an expense?". Yes opens the expense form already filled in. It never creates the expense on its own.

### 4.6 Expenses (step 2.7)

**List columns:** Date · Property · Category · Vendor · Amount · Note
**Filters:** year (default **this year**), property, category. **The filtered list shows its total at the bottom.**

**Form**

| Field | Required | Rules |
|---|---|---|
| Property | ✓ | active properties |
| Date | ✓ | default today (Georgia) |
| Category | ✓ | Repairs / Taxes / Insurance / Utilities / Mortgage / Management / Other |
| Amount | ✓ | dollars > 0 |
| Vendor | | active vendors |
| Note | | |
| Receipt | | upload added in step 2.9 |

**Corrections:**
- Edits are allowed and recorded in the audit log.
- Expenses can't be deleted, and there's no void yet (see §8).

## 5. Dashboard (step 2.8)

All amounts are in dollars. "This month" and "this year" mean in Georgia time. Voided charges and payments are always ignored. Archived properties are excluded.

| Tile | Exact definition |
|---|---|
| **Rent expected (this month)** | Sum of live charges with `type = rent` and `period = this month` |
| **Collected (this month)** | Sum of live payments with `paid_on` in this month (all payment types) |
| **Outstanding** | Sum of each lease's balance, **counting only balances above $0**. Covers all time, not just this month. A tenant who paid ahead doesn't hide another tenant's debt. |
| **Occupancy** | Properties with an active lease ÷ active properties, shown as "3 of 3 · 100%" |
| **Open maintenance** | Count of requests that are Open or In progress, with a red note "N urgent" for High + Emergency |
| **Income (year to date)** | Sum of live payments with `paid_on` in this year |
| **Expenses (year to date)** | Sum of expenses with `spent_on` in this year |
| **Net (year to date)** | Income − Expenses. Shown in red if negative. |
| **Coming up (next 60 days)** | One list, soonest first:<br>• active leases whose end date is from today to today + 60 days<br>• active properties whose tax due date or insurance due date falls in that window<br>Each item shows its date, "in N days", and a link to the record. |

**Tiles link to their lists.** For example, Outstanding opens Leases sorted by balance, and Open maintenance opens the open requests.

### Expected numbers on the sample data (check for step 2.8)
When checked on **Nov 22, 2026**, with sample data loaded and nothing else changed:

| Tile | Expected |
|---|---|
| Rent expected | **$6,500.00** |
| Collected | **$3,100.00** |
| Outstanding | **$3,400.00** (Riley $1,450 + Morgan $1,950) |
| Occupancy | **3 of 3 · 100%** |
| Open maintenance | **1** · 1 urgent |
| Income YTD | **$3,100.00** |
| Expenses YTD | **$2,239.00** |
| Net YTD | **$861.00** |
| Coming up | **5 items:**<br>• Dec 15: property tax × 3 (one per property)<br>• Jan 1, 2027: insurance for Maple Ridge House<br>• Jan 6, 2027: Jordan Avery's lease ends |

Sample dates are relative to the day the sample data was loaded. If it was loaded on another day, the insurance and lease-end dates move by the same number of days.

## 6. Steps and checks
One step at a time. Each step is delivered with a list of what changed and a check to run.

| Step | Delivers | Check |
|---|---|---|
| 2.1 ✓ sent | App shell: menu, shared UI, Georgia dates, placeholders | Menu works; dashboard shows 3 / 3 / $3,400.00 |
| 2.2 | Properties | The 3 sample homes are listed as Occupied. Add a test home, then edit, archive and un-archive it. Delete a new home with no history. Try to delete Maple Ridge: blocked, with Archive offered. Bad zip "3004": message shown. |
| 2.3 | Tenants | The 3 tenants are listed with their homes. Add, edit and archive. A bad email gives a message. Riley's page shows balance **$1,450.00**. |
| 2.4 | Vendors | The 2 vendors are listed. Sample HVAC shows 1 open job. Add, edit and archive. |
| 2.5 | Leases | 3 active leases. Jordan's shows "Ends in 45 days". Creating a 2nd active lease on Maple Ridge is refused with a clear message. Pending → Activate works on a vacant test home. End lease asks for confirmation. Changing rent writes an audit row (check in pgAdmin). |
| 2.6 | Maintenance | The AC request shows at the top as High. Start → Mark done fills the completed date; Reopen clears it. The "record as expense" prompt appears. |
| 2.7 | Expenses | 4 sample expenses, total **$2,239.00**. Filter by Maple Ridge: **$475.00**. Add one and the total updates. |
| 2.8 | Dashboard | Every tile matches §5. Then add a $100 test expense: Expenses YTD becomes $2,339.00 and Net becomes $761.00. |
| 2.9 | File uploads | Attach a receipt to an expense and a photo to a maintenance request; both open through a short-lived link. Depends on §8 decision 1. |

## 7. Done when
- Every check in §6 passes on the sample data.
- Every dashboard tile matches §5 exactly.
- Every database refusal shows a plain-English message; there are no blank error screens.
- Everything works at phone width (about 380 px) as well as on a computer.
- `npm run build` finishes with no errors.
- `PROGRESS.md` and `db/phase1_database_final.sql` are up to date.

## 8. Decisions needed from you
1. **Where do uploaded files go?** Needed only for step 2.9.
   - If your database is on **Supabase**, use its private storage (already set up in Section 10).
   - If it's **Postgres on your computer**, the options are a private folder on your computer, which only works while the app runs on your computer, or a cloud bucket.
2. **A way to cancel a wrong expense.** Expenses can't be deleted, so a duplicate or wrong one stays in the totals forever. **Recommended:** add "void with a reason" to expenses, like charges and payments. That's a small database change (a new Section 13) and would be added in step 2.7.
3. **A way to cancel a lease entered by mistake.** **Recommended:** a fourth status, **Cancelled**, for leases that never really happened, so they don't appear in lease history as Ended. Small database change (Section 13).
4. **Default grace days for new leases:** 5 days? (Georgia law doesn't set a grace period; the lease does. The attorney review in Phase 5 covers late-fee terms.)
5. **What "Collected (this month)" counts.** Recommended: all money received this month, even if it pays an older balance. The alternative is only payments toward this month's rent.
