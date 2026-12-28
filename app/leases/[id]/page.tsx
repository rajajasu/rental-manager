import Link from "next/link";
import { ActionButton } from "@/components/confirm-controls";
import { BalanceSummary, balanceText, LedgerView } from "@/components/ledger-view";
import {
  Badge,
  btn,
  btnDanger,
  Card,
  Facts,
  Flash,
  LinkButton,
  Money,
  NotFound,
  PageHeader,
  PriorityBadge,
  RowList,
  Section,
} from "@/components/ui";
import { formatDate, formatMonth, todayGA, daysBetween, relativeDays } from "@/lib/dates";
import { activationWarning, effectiveBillFrom } from "@/lib/billing";
import { getBillingSettings, openLateFeeReviews } from "@/lib/db/billing";
import { dismissReview, voidLateFee } from "@/app/billing/actions";
import { coTenantsForLease, getLeaseDetail, repairsDuringLease, tenantsToAdd } from "@/lib/db/leases";
import { AddCoTenantForm } from "@/components/add-co-tenant-form";
import {
  auditForRows,
  chargesForLedger,
  getChargeFull,
  getPaymentFull,
  paymentsForLedger,
} from "@/lib/db/ledger";
import { buildLedger } from "@/lib/ledger";
import { formatCents } from "@/lib/money";
import { documentsForLease } from "@/lib/db/documents";
import { FileLinks } from "@/components/file-links";
import { UploadForm } from "@/components/upload-form";
import { ACCEPT } from "@/lib/files";
import { uploadFile } from "@/app/files/actions";
import { pick, type Params, type SearchParams } from "@/lib/params";
import { LEASE_STATUS_LABELS, type LeaseStatus } from "@/lib/validation/leases";
import { MAINT_STATUS_LABELS, type MaintStatus } from "@/lib/validation/maintenance";
import { activateLease, addCoTenantAction, endLease, removeCoTenantAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function LeasePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const lease = await getLeaseDetail(id);
  if (!lease) return <NotFound what="lease" />;

  const today = todayGA();
  const showVoided = pick(sp, "show_voided") === "1";
  const paidId = pick(sp, "paid");
  const after = pick(sp, "after");

  const [charges, payments, repairs, docs, billingSettings, reviews, coTenants, addableTenants] = await Promise.all([
    chargesForLedger(id),
    paymentsForLedger(id),
    repairsDuringLease(lease),
    documentsForLease(id),
    getBillingSettings(),
    paidId ? openLateFeeReviews(id, paidId) : Promise.resolve([]),
    coTenantsForLease(id),
    tenantsToAdd(id),
  ]);
  const canEditTenants = lease.status === "pending" || lease.status === "active";
  const activationNote =
    lease.status === "pending" && billingSettings.auto_rent_enabled
      ? activationWarning(
          lease,
          today,
          charges.filter((c) => c.type === "rent" && c.period).map((c) => c.period as string),
        )
      : null;
  const full = buildLedger(charges, payments, today);
  const ledger = { ...full, rows: showVoided ? full.rows : full.rows.filter((r) => !r.voided) };
  const audit = await auditForRows(full.rows.map((r) => r.id));
  const history = new Map<string, typeof audit>();
  for (const a of audit) history.set(a.row_id, [...(history.get(a.row_id) ?? []), a]);

  // Follow-up banners after recording a payment or voiding an entry
  const paidPayment = paidId ? await getPaymentFull(paidId) : null;
  const [afterKind, afterId] = (after ?? "").split(":");
  const afterPayment = afterKind === "payment" && afterId ? await getPaymentFull(afterId) : null;
  const afterCharge = afterKind === "charge" && afterId ? await getChargeFull(afterId) : null;

  const link = "text-blue-700 hover:underline";
  const left = daysBetween(today, lease.end_date);
  const endsSoon = lease.status === "active" && left >= 0 && left <= 60;
  const owed =
    full.balanceCents > 0 ? ` ${formatCents(full.balanceCents)} is still owed on this lease.` : "";
  const toggleHref = `/leases/${id}${showVoided ? "" : "?show_voided=1"}#ledger`;

  return (
    <>
      <Flash code={pick(sp, "saved")} />
      {reviews.map((r) => (
        <div key={r.id} role="status" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>
            A late fee was added for {formatMonth(r.period)}, but this payment is dated within the grace period. If
            rent is now fully paid on time, void the late fee.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <ActionButton
              action={voidLateFee.bind(null, r.charge_id, `/leases/${id}#ledger`)}
              className={btnDanger}
              confirm="Void this late fee?"
            >
              Void late fee
            </ActionButton>
            <ActionButton action={dismissReview.bind(null, r.id, `/leases/${id}#ledger`)}>Keep the late fee</ActionButton>
          </div>
        </div>
      ))}
      {paidPayment && paidPayment.lease_id === id && (
        <div role="status" className="mb-4 rounded-md border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-800">
          Payment of {formatCents(paidPayment.amount_cents)} recorded. Balance now {balanceText(full.balanceCents)}.{" "}
          <Link href={`/payments/${paidPayment.id}/receipt`} className="font-medium underline">
            Print receipt
          </Link>
        </div>
      )}
      {afterPayment && afterPayment.lease_id === id && afterPayment.voided_at && (
        <div role="status" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>Payment voided. Balance now {balanceText(full.balanceCents)}.</p>
          {afterPayment.void_reason?.startsWith("Wrong") && (
            <p className="mt-1">
              <Link href={`/payments/new?copy=${afterPayment.id}`} className="font-medium underline">
                Enter the correct payment
              </Link>
            </p>
          )}
          {afterPayment.void_reason?.startsWith("Bounced") && (
            <p className="mt-1">
              Add a returned-check fee?{" "}
              <Link
                href={`/charges/new?lease_id=${id}&type=other&description=${encodeURIComponent(
                  `Returned check fee${afterPayment.reference ? ` – check #${afterPayment.reference.replace(/^#/, "")}` : ""}`,
                )}`}
                className="font-medium underline"
              >
                Yes, add a charge
              </Link>
            </p>
          )}
        </div>
      )}
      {afterCharge && afterCharge.lease_id === id && afterCharge.voided_at && (
        <div role="status" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>Charge voided. Balance now {balanceText(full.balanceCents)}.</p>
          {afterCharge.void_reason?.startsWith("Wrong") && (
            <p className="mt-1">
              <Link href={`/charges/new?copy=${afterCharge.id}`} className="font-medium underline">
                Enter the correct charge
              </Link>
            </p>
          )}
        </div>
      )}

      <PageHeader title={`${lease.property_name} — ${lease.tenant_name}`}>
        <LinkButton href={`/leases/${id}/edit`}>Edit</LinkButton>
        {lease.status === "pending" && (
          <ActionButton
            action={activateLease.bind(null, id)}
            className={btn}
            confirm={activationNote ?? undefined}
          >
            Activate
          </ActionButton>
        )}
        {lease.status === "active" && (
          <ActionButton
            action={endLease.bind(null, id)}
            className={btnDanger}
            confirm={`End this lease?${owed}`}
          >
            End lease
          </ActionButton>
        )}
      </PageHeader>

      <p className="mb-3 flex flex-wrap gap-2">
        <Badge tone={lease.status === "active" ? "green" : lease.status === "pending" ? "amber" : "gray"}>
          {LEASE_STATUS_LABELS[lease.status as LeaseStatus] ?? lease.status}
        </Badge>
        {endsSoon && <Badge tone="amber">Ends {relativeDays(left)}</Badge>}
      </p>

      <Card>
        <Facts
          items={[
            ["Property", <Link key="p" href={`/properties/${lease.property_id}`} className={link}>{lease.property_name}</Link>],
            ["Primary tenant", <Link key="t" href={`/tenants/${lease.tenant_id}`} className={link}>{lease.tenant_name}</Link>],
            ["Term", `${formatDate(lease.start_date)} – ${formatDate(lease.end_date)}`],
            ["Monthly rent", <Money key="r" cents={lease.monthly_rent_cents} />],
            ["Rent due day", String(lease.rent_due_day)],
            ["Grace days", String(lease.grace_days)],
            ["Late fee", lease.late_fee_cents == null ? "No late fee" : <Money key="lf" cents={lease.late_fee_cents} />],
            ["Security deposit", <Money key="sd" cents={lease.security_deposit_cents} />],
            ["Automatic billing", lease.auto_billing ? "On" : "Off (bill by hand)"],
            [
              "Bill automatically from",
              lease.auto_billing ? formatMonth(effectiveBillFrom(lease).slice(0, 7)) : "",
            ],
          ]}
        />
      </Card>

      <section id="tenants" className="mt-6 scroll-mt-4">
        <h2 className="mb-2 text-lg font-semibold">Tenants</h2>
        <ul className="divide-y rounded-lg border bg-white">
          <li className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
            <Link href={`/tenants/${lease.tenant_id}`} className={link}>
              {lease.tenant_name}
            </Link>
            <Badge tone="blue">Primary</Badge>
          </li>
          {coTenants.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
              <Link href={`/tenants/${t.tenant_id}`} className={link}>
                {t.full_name}
              </Link>
              <span className="flex items-center gap-3">
                <Badge>Co-tenant</Badge>
                {canEditTenants && (
                  <ActionButton action={removeCoTenantAction.bind(null, t.id, `/leases/${id}`)} confirm={`Remove ${t.full_name} from this lease?`}>
                    Remove
                  </ActionButton>
                )}
              </span>
            </li>
          ))}
        </ul>
        {canEditTenants && (
          <div className="mt-2">
            <AddCoTenantForm action={addCoTenantAction.bind(null, id, `/leases/${id}`)} options={addableTenants} />
          </div>
        )}
        <p className="mt-1 text-xs text-gray-500">
          The primary tenant is set in Edit. Rent and the ledger belong to the lease, so everyone on it shares one balance.
        </p>
      </section>

      <section id="ledger" className="mt-6 scroll-mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Ledger</h2>
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`/payments/new?lease_id=${id}`} primary>
              Record payment
            </LinkButton>
            <LinkButton href={`/charges/new?lease_id=${id}`}>Add charge</LinkButton>
          </div>
        </div>
        <BalanceSummary ledger={full} />
        <LedgerView ledger={ledger} history={history} highlightId={paidId} />
        <p className="mt-2 text-sm">
          <Link href={toggleHref} className={link}>
            {showVoided ? "Hide voided" : "Show voided"}
          </Link>
        </p>
      </section>

      <Section title="Lease documents">
        <FileLinks
          empty="No documents yet."
          files={docs.map((d) => ({ key: d.id, path: d.file_path, name: d.file_name }))}
        />
        <div className="mt-2">
          <UploadForm
            action={uploadFile.bind(null, { kind: "lease", id })}
            label="Attach a signed lease or other document"
            accept={ACCEPT}
          />
        </div>
      </Section>

      <Section title="Maintenance during this lease">
        <RowList
          empty="No maintenance requests during this lease."
          items={repairs.map((r) => ({
            key: r.id,
            href: `/maintenance/${r.id}`,
            left: (
              <span className="flex items-center gap-2">
                <PriorityBadge priority={r.priority} /> {r.title}
              </span>
            ),
            right: MAINT_STATUS_LABELS[r.status as MaintStatus] ?? r.status,
          }))}
        />
      </Section>
    </>
  );
}
