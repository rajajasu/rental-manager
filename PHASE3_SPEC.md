# Phase 3 Spec – Rent Ledger: Payments, Voids and Lease Ledger

_Version 1 · 2026-11-22 · Part of SPEC.md §7 (Phase 3). Status: **draft, waiting for owner approval of §9 decisions**. Starts after Phase 2 is approved._

## 1. Goal
Let the landlord keep each lease's money record complete and correct from the browser:
- **record payments** (check, cash, bank transfer, other)
- **add one-off charges** (deposit, a missed rent month, a fee)
- **void mistakes** in either, always with a reason, never by deleting
- see each lease's **ledger**: every charge and payment in date order, with a **running balance**

## 2. In and out of scope

**In Phase 3**
- The lease ledger, recording payments, adding charges by hand, and voiding payments and charges.
- A "Rent" screen listing all payments, plus a "Who owes" list.
- A printable receipt.
- An emailed receipt (optional, §9).

**Not in Phase 3**

| Item | Where it lives |
|---|---|
| Automatic monthly rent charges and automatic late fees | Phase 4 |
| Reminder and late-notice emails | Phase 4 |
| Rent roll and year-end reports | Phase 4 |
| Online payments (tenants paying through the app) | Out of scope for v1 |

_Note: the Phase 2 spec said "creating charges" is Phase 4. Adding charges **by hand** moves to Phase 3, because fixing a wrong rent charge means "void it, then enter the right one". Automatic charges stay in Phase 4._

## 3. Money rules
These build on SPEC §5. Rules marked **[DB]** are already enforced by the database; the others are enforced by the app.

**Balance and amounts**
1. **Balance = live charges − live payments** for a lease **[DB view `lease_balances`]**. The ledger's final running balance must always equal this number.
2. Amounts are greater than $0 and entered in dollars, stored as cents **[DB]**.

**Mistakes are voided, never edited or deleted**
3. **No changes to money fields after saving.** Amount, date, lease, type and period of a charge or payment can't be edited. To fix one, void it and enter it again. Only **reference** and **note** can be edited afterwards. (The database already freezes voided rows; §9 decision 2 would make it freeze these fields on live rows too.)
4. **Voiding needs a reason** **[DB]** and is final: a voided entry can't be edited or un-voided **[DB]**. Every void is written to the audit log **[DB]**.
5. **Nothing is ever deleted** **[DB]**.

**Charges**
6. **One live rent charge per lease per month**, and the same for late fees **[DB]**. Adding a second shows: "November 2026 rent is already charged on this lease. Void it first if it's wrong."
7. A payment linked to a charge must be on the same lease **[DB]**.

**Payments**
8. A payment date can't be in the future (Georgia time).
9. **Credits are allowed.** A payment larger than the balance leaves a negative balance, shown as **"Credit $X"**. Before saving, the form warns: "This leaves a credit of $X. Continue?"
10. Payments are allowed on **pending, active and ended** leases, for example a deposit before move-in, or old rent after move-out.

## 4. The lease ledger (step 3.1)
This is a new **Ledger** section on the lease detail page (Phase 2, §4.4). It's also reached from the tenant page and from "Who owes".

**Summary at the top:** Charged · Paid · **Balance** (or **Credit**). The balance is shown large: red if owed, green if zero or a credit. Below it are the **Record payment** and **Add charge** buttons.

**Ledger table, oldest first:**

| Date | Description | Charge | Payment | Balance |
|---|---|---|---|---|
| Nov 1, 2026 | Rent – November 2026 | $2,450.00 | | $2,450.00 |
| Nov 1, 2026 | Payment – bank transfer (Zelle conf TEST123) | | $1,000.00 | **$1,450.00** |

**How the rows are built**
- **Date:** the due date for a charge, and the paid date for a payment.
- **Order:** by date. On the same date, charges come before payments, and then the order they were entered.
- **Running balance:** the previous balance + charge − payment. Voided rows are skipped.
- **Description:**
  - a charge shows its type and description (for example "Rent – November 2026", "Late fee – November 2026", "Security deposit")
  - a payment shows its method and reference

**Voided rows**
- They're hidden by default. A **"Show voided"** switch shows them struck through and greyed out, with "Voided Nov 25 – bounced check".
- They never count toward the balance.

**Each row has**
- **Void**, on live rows only
- **History**, which shows the audit log entries for that row (who changed what isn't recorded, since there's no login; when and what is)
- **Receipt**, on payments only (step 3.7)

**Charge status labels** (for display only): **Paid**, **Part paid ($X left)** or **Unpaid**.
- Live payments are applied to the **oldest live charges first**, whatever charge a payment was linked to (see §9 decision 3).
- Charges that aren't due yet show **Upcoming**.

**On a phone,** each row becomes a card with the date, description, amount (+ for a charge, − for a payment) and the running balance.

**Check:** the ledger's final balance equals `lease_balances.balance_cents` for every lease.

## 5. Record a payment (step 3.2)
**Where:**
- the **Record payment** button on the lease ledger
- the tenant's page, for their active lease
- the **Who owes** list
- a **+ Payment** button on the dashboard, which asks for the lease first

**Form**

| Field | Required | Rules |
|---|---|---|
| Lease | ✓ | Pre-filled when started from a lease. Otherwise a drop-down: "Property – Tenant", active leases first, then pending, then ended. |
| Amount | ✓ | Dollars > 0. A **"Pay full balance"** link fills in the current balance. |
| Date paid | ✓ | Default **today (Georgia)**; no future dates. |
| Method | ✓ | Check / Cash / Bank transfer / Other |
| Reference | **✓ for check and bank transfer** | The check number, or the Zelle/ACH confirmation. Optional for cash and other. |
| For charge | | Optional: open charges on the lease, oldest first, such as "Rent – Nov 2026 ($1,450.00 left)". Leave it blank for a general payment. |
| Note | | |

**Warnings** (you can continue after each):
- **Possible duplicate:** a live payment already exists on this lease with the same amount and date, or the same reference. "This looks like a payment already recorded on Nov 1 for $1,000.00. Record anyway?"
- **Creates a credit:** the amount is more than the balance (rule 9).
- **Date outside the lease:** the paid date is more than 30 days before the lease start, or more than 90 days after its end.

**After saving:**
- the ledger opens with the new row highlighted and the message "Payment of $1,450.00 recorded. Balance now $0.00"
- links to **Print receipt** and, if decided (§9), **Email receipt**

## 6. Add a charge by hand (step 3.4)
**Where:** the **Add charge** button on the lease ledger.

**Form**

| Field | Required | Rules |
|---|---|---|
| Type | ✓ | Rent / Late fee / Deposit / Other |
| Amount | ✓ | Dollars > 0. For **Rent**, it's pre-filled with the lease's monthly rent. For **Late fee**, it's pre-filled with the lease's late fee; if the lease has no late fee, a late fee can't be added. For **Deposit**, it's pre-filled with the lease's security deposit. |
| Due date | ✓ | For rent, it defaults to the lease's due day in the chosen month. |
| Month (period) | ✓ for rent and late fee | Month picker. Defaults to the month of the due date. |
| Description | ✓ for Other | Pre-filled for the other types, such as "Rent – December 2026" or "Security deposit". |

**Warnings** (you can continue after each):
- the due date is outside the lease dates
- a deposit charge already exists on this lease

## 7. Voiding (steps 3.3 and 3.5)
**Where:** the **Void** button on a ledger row, or on the payment or charge detail.

**The void screen shows:**
- the entry: date, description and amount
- **the effect on the balance**, for example "Balance will change from $0.00 to $1,450.00"
- **Reason** (required):
  - for payments: **Bounced / returned check · Entered twice · Wrong amount · Wrong lease · Wrong date · Other**
  - for charges: **Charged in error · Wrong amount · Wrong month · Waived · Other**
  - "Other" needs a short explanation, and any reason can have extra detail added
- **Void** and **Cancel** buttons, with a final "This can't be undone." confirmation

**After voiding:**
- the ledger reloads and the row disappears (it's visible with "Show voided")
- for **Wrong amount / Wrong date / Wrong lease / Wrong month**, a link appears: **"Enter the correct payment"** (or charge), which opens the form pre-filled from the voided entry so only the wrong field needs changing

**Special cases:**
- **Bounced check:** after voiding the payment, the app offers **"Add a returned-check fee?"**. Yes opens the Add charge form with type Other and description "Returned check fee – check #1042". The amount is left for you to fill in (see §9 decision 5).
- **Voiding a charge that payments are linked to:** allowed. The warning reads: "2 payments were linked to this charge. They stay on the lease and will count toward other charges." The links are kept for history.
- **Waiving a late fee:** void the late-fee charge with the reason **Waived**.

## 8. Other screens

### 8.1 Rent screen: all payments (step 3.6)
A new **Rent** item in the menu, between Leases and Maintenance.

**Payments list:**
- **Columns:** Date · Property · Tenant · Method · Reference · Amount
- **Filters:** month (default **this month**), property, method, and "Show voided"
- **Footer:** the total of the live payments shown, plus a count by method, such as "Check $2,100.00 · Bank transfer $1,000.00"

**Who owes tab:** leases with a balance above $0, largest first. Columns: Property · Tenant · Balance · Oldest unpaid charge (date, and how many days ago) · **Record payment** button.

### 8.2 Receipt (step 3.7)
`/payments/[id]/receipt` is a clean, printable page, sized for letter paper.
- **It shows:**
  - "Rent Receipt" and the receipt number (the first 8 characters of the payment id)
  - the landlord's name and phone (from §9 decision 6)
  - the tenant, property address and date paid
  - the amount in numbers and in words
  - the method and reference
  - what it was for, if linked to a charge
  - the lease balance after this payment
- A **Print / Save as PDF** button, using the browser's print.
- A voided payment's receipt shows a large **VOID** mark and the void reason.

### 8.3 Email receipt (step 3.8, optional, §9 decision 4)
- An **Email receipt** button appears only when the tenant has an email address.
- Before sending, it shows a preview: the subject "Rent receipt – $1,450.00 received Nov 22, 2026", and the same content as the printable receipt.
- It's sent through **Resend**. Each send writes a `notifications` row (recipient, type `payment_receipt`, the payment id, sent time).
- If sending fails, the payment is still saved and a message says so. Emails are **never sent automatically** in Phase 3.

### 8.4 Dashboard links
- The **Outstanding** tile now opens **Who owes**.
- The **Collected** tile opens **Rent** for this month.
- The **+ Payment** button is added to the dashboard.

## 9. Decisions needed from you
1. **Moving "add a charge by hand" into Phase 3** (§2 note). **Recommended: yes**, otherwise a wrong rent charge can be voided but not replaced until Phase 4.
2. **Make the database freeze money fields on live charges and payments** (amount, date, lease, type, period), leaving only reference, note and voiding changeable. **Recommended: yes.** Today the app would enforce rule 3, but someone in pgAdmin could still change an amount (the change would be logged). This is a small database addition (**Section 14**).
3. **How charge status (Paid / Part paid / Unpaid) is worked out.** **Recommended: oldest charge first, for display only.** The "For charge" link on a payment is kept as a note of intent, but doesn't change balances or status. The alternative is to honour the link and pay that exact charge first, which is more complex and can show odd results when payments aren't linked.
4. **Email receipts (step 3.8): include or skip?** They need a free Resend account and an email address on a domain you own (for example receipts@yourdomain.com); otherwise emails often land in spam. **Recommended: skip for now.** Printable receipts cover it, and email can be set up in Phase 4 together with reminders.
5. **Returned-check fee.** The app only **offers** to add one, and you type the amount. Fee limits for returned checks are set by Georgia law and your lease, and should be confirmed in the Phase 5 attorney review before you charge one to a real tenant.
6. **Landlord name and phone on receipts.** These aren't stored anywhere yet. **Recommended:** a small **Settings** page (business name, phone, mailing address) stored in a one-row `settings` table, also part of **Section 14**.

## 10. Steps and checks
One step at a time. Each check uses the sample data. On the sample data, Riley Chen's lease balance starts at **$1,450.00**, Morgan Patel's at **$1,950.00**, and dashboard Collected at **$3,100.00**.

| Step | Delivers | Check |
|---|---|---|
| 3.0 | Database Section 14 (if decisions 2 and 6 are yes) | Its check query shows the new rules. In pgAdmin, `update payments set amount_cents = 1 where …` on a live payment is refused. |
| 3.1 | Lease ledger (read-only) | **Riley's ledger:**<br>Nov 1 Rent $2,450.00 → balance $2,450.00<br>Nov 1 Payment $1,000.00 → **$1,450.00**<br>The rent charge shows **Part paid ($1,450.00 left)**. Jordan's balance is $0.00 and his rent shows **Paid**. Morgan's is **$1,950.00**, **Unpaid**. Every final balance matches `lease_balances`. |
| 3.2 | Record payment | Record **$1,450.00 bank transfer**, reference "TEST-2", for Riley. Riley's balance becomes **$0.00**, his rent shows **Paid**, and the dashboard shows Collected **$4,550.00** and Outstanding **$1,950.00**. Recording the same amount, date and reference again shows the duplicate warning. Entering $2,000.00 on Morgan's lease warns about a **$50.00 credit**; choose **Cancel** at the warning to keep the sample data. |
| 3.3 | Void payment | Void Riley's $1,450.00 payment with reason "Entered twice". His balance goes back to **$1,450.00**, Collected to **$3,100.00**, and the row appears struck through under "Show voided". pgAdmin shows an `audit_log` row with action `void`. The Void button no longer appears on that row. The bounced-check reason offers the fee charge. |
| 3.4 | Add charge | On Morgan's lease, add a **Deposit** charge: the amount is pre-filled as $1,950.00 and the balance becomes **$3,900.00**. Adding a second **November 2026 rent** charge is refused with the plain-English message. Adding a **Late fee** on Morgan's lease isn't offered, because his lease has no late fee. |
| 3.5 | Void charge | Void Morgan's deposit charge with reason "Charged in error". The balance returns to **$1,950.00**. Voiding Riley's November rent, which has a linked payment, shows the linked-payments warning. **Cancel instead of voiding**, to keep the sample data. |
| 3.6 | Rent screen + Who owes | The November 2026 payment list shows live payments totalling **$3,100.00** (Check $2,100.00 · Bank transfer $1,000.00, plus any test payments still live). **Who owes** lists Morgan **$1,950.00**, then Riley **$1,450.00**. The dashboard tiles link to these lists. |
| 3.7 | Printable receipt | Jordan's $2,100.00 check receipt shows "Two thousand one hundred and 00/100 dollars", check #1042, Maple Ridge House, and balance after **$0.00**. Print preview fits one page. A voided payment's receipt shows **VOID**. |
| 3.8 | Email receipt (only if decision 4 = yes) | The email arrives at a test address you control, and a `notifications` row is created. |

_Test entries made during the checks stay on the sample leases as voided rows; that's expected. They never count toward balances._

## 11. Done when
- Every check in §10 passes.
- **For every lease, the ledger's final balance equals `lease_balances`**, including with voided rows present. Spot-check all three sample leases in pgAdmin.
- Money fields can't be changed after saving: in the app always, and in pgAdmin too if decision 2 is yes.
- Every void has a reason and an `audit_log` row.
- Every refusal and warning is shown in plain English.
- Everything works at phone width (about 380 px) and prints cleanly on letter paper.
- `npm run build` finishes with no errors.
- `PROGRESS.md`, `SPEC.md` and the database script are up to date.
