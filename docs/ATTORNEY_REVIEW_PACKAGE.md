# Attorney review package (PHASE5_SPEC §7)

Prepared 2026-11-24 for review by a Georgia attorney **before** any real tenant receives a document from this app or is charged automatically. This describes what the app does; it is not legal advice, and no decision about terms is made by the app. Export to PDF to send.

## 1. How the app applies lease terms
All amounts, due days, grace days and late fees come **only from each lease's record** in the app, which the landlord copies from the signed lease.

| Topic | What the app does |
|---|---|
| **Monthly rent** | If automatic rent is on, each active lease with automatic billing gets one rent charge per month, created on the 1st (or on the first run after). Due date = the lease's due day (1–28) in that month, or the lease start date if the lease starts after that day. A month that already has a rent charge, live or voided, is never created again. |
| **Partial months** | When "Prorate partial months" is on, the first or last month is charged as (days the lease covers ÷ days in the month) × monthly rent, rounded to the nearest cent (half a cent up). When off, a full month is charged. |
| **Late fee** | **Switched off by default.** When on, at most **one flat late fee per lease per month**, using the lease's late-fee amount (a lease with no late fee never gets one). It is added once the grace period has passed: late date = due date + grace days + 1. It is added only if rent was **still unpaid at the end of the grace period**: (all live charges due on or before that rent's due date) − (all live payments dated on or before the last grace day) is above a minimum (default $0.00). A payment dated after the grace period does not stop the fee. A late fee is **due on the late date**. It is never added for an ended lease, and never for months before the lease's "bill automatically from" month. A late fee the landlord voided (for example "Waived") is never added back. |
| **Late payment entered afterwards** | If a payment dated inside the grace period is saved after an automatic late fee was added, the app tells the landlord and offers to void the fee ("Charged in error"); it also lists these under "Late fees to review". The landlord decides. |
| **How payments are applied** | A lease's balance is all live charges minus all live payments. For display, payments are applied to the **oldest charge first**; a payment may also be linked to a specific charge. |
| **Credits** | If payments exceed charges the balance shows as a credit. The app warns before saving a payment that creates a credit. |
| **Voiding and corrections** | Charges and payments cannot be deleted or edited (amount, date, type, month). A mistake is **voided with a reason** and entered again. Voided entries stay visible and are excluded from balances. Every change is written to an audit log. |
| **Returned-check fee** | When a payment is voided as "Bounced", the app **offers** to add a charge; it is never added automatically. The amount is typed by the landlord. |
| **Security deposits** | The deposit amount is stored on the lease. The app does **not** hold deposits as ledger entries, track move-in/move-out inspections, or track the return deadline. Deposit handling is left to the landlord until the attorney advises (question 5). |
| **Notices and reminders** | The app **sends no emails or notices to tenants**. (Rent-due reminders and late notices are planned in Phase 4 Part B and are not built.) |
| **Tenants on a lease** | One primary tenant plus optional co-tenants share one lease, one ledger and one balance. A tenant can be on only one active lease at a time. |

## 2. Everything tenant-facing the app produces
Only one document exists today: the **rent receipt** (printable page). Its text:
- Heading "Rent Receipt", receipt number, and the landlord's name, phone and mailing address (from Settings).
- "Received from" (tenant name), "Date paid", "Property" (name and address).
- "Amount received" in figures and in words.
- "Method" (check, cash, bank transfer, other) with the reference, and "For" (the charge the payment was linked to, or "Rent payment (general)").
- An optional note, and "Lease balance after this payment".
- A voided payment's receipt is stamped **VOID** with the date and reason.

No other tenant-facing text exists. If reminder or notice emails are added (Phase 4 Part B), their wording will be added here before they are used.

## 3. Lease templates and the real leases (to provide)
- Your lease template(s): _(attach)_.
- A summary of each real lease as entered in the app (rent, due day, grace days, late fee, deposit, dates): _(generate after step 5.7, real data entry)_.

## 4. Questions for the attorney
These are questions to confirm, not answers.
1. Are the late-fee amounts and the grace period in my leases enforceable as written?
2. Is charging one flat late fee per month, after the grace period, consistent with my lease and Georgia law?
3. Is the returned-check fee I plan to charge allowed, and what is the maximum?
4. Is prorating partial months by days consistent with my lease?
5. What are my obligations for **security deposits** (holding, records, move-in and move-out inspection lists, and the deadline and method for returning them)? Does the app need to track anything more?
6. What must a **late notice** or **notice to pay** contain before any further action? Should the app send any notice at all, or should I send them myself?
7. Do I need to tell tenants how their information is stored and used?
8. How long should payment and lease records be kept?
9. Is the rent receipt above acceptable as written?
10. The app charges the late fee on the date after the grace period ends even if rent is later paid, unless the landlord voids it. Is that acceptable, or should it be waived automatically in some cases?

## 5. Outcome
Record the attorney's answers, in your words and with the date, in `docs/ATTORNEY_REVIEW_OUTCOME.md`. **Automatic late fees stay off in production until that file exists.**
