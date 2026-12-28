import { ChargeForm } from "@/components/charge-form";
import { Card, NotFound, PageHeader } from "@/components/ui";
import { dueDateIn, formatMonth, periodOf, todayGA } from "@/lib/dates";
import { getLeaseDetail } from "@/lib/db/leases";
import { getChargeFull } from "@/lib/db/ledger";
import { centsToInput } from "@/lib/money";
import { pick, type SearchParams } from "@/lib/params";
import { isUuid } from "@/lib/validation/common";
import { CHARGE_TYPES } from "@/lib/validation/charges";
import { saveCharge } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewChargePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const copyId = pick(sp, "copy");
  const copy = copyId ? await getChargeFull(copyId) : null;
  const leaseId = copy?.lease_id ?? pick(sp, "lease_id");
  if (!leaseId || !isUuid(leaseId)) return <NotFound what="lease" />;

  const lease = await getLeaseDetail(leaseId);
  if (!lease) return <NotFound what="lease" />;

  const wanted = pick(sp, "type");
  const type = copy?.type ?? (CHARGE_TYPES.includes(wanted as never) ? (wanted as string) : "rent");
  const needsPeriod = type === "rent" || type === "late_fee";
  const period = copy?.period ?? (needsPeriod ? periodOf(todayGA()) : "");
  const amountDefault =
    type === "rent" ? lease.monthly_rent_cents
    : type === "late_fee" ? lease.late_fee_cents
    : type === "deposit" ? lease.security_deposit_cents
    : null;

  const values = {
    lease_id: leaseId,
    type,
    amount: centsToInput(copy?.amount_cents ?? amountDefault),
    period,
    due_date: copy?.due_date ?? (period ? dueDateIn(period, lease.rent_due_day) : ""),
    description:
      copy?.description ??
      pick(sp, "description") ??
      (type === "deposit"
        ? "Security deposit"
        : needsPeriod && period
          ? `${type === "rent" ? "Rent" : "Late fee"} – ${formatMonth(period)}`
          : ""),
  };

  return (
    <>
      <PageHeader title="Add charge" />
      {copy && (
        <Card className="mb-3 border-amber-300 bg-amber-50 text-sm">
          Pre-filled from the voided charge. Change whatever was wrong, then save.
        </Card>
      )}
      <ChargeForm
        action={saveCharge}
        values={values}
        leaseLabel={`${lease.property_name} – ${lease.tenant_name}`}
        lease={{
          rentCents: lease.monthly_rent_cents,
          lateFeeCents: lease.late_fee_cents,
          depositCents: lease.security_deposit_cents,
          dueDay: lease.rent_due_day,
        }}
        cancelHref={`/leases/${leaseId}#ledger`}
      />
    </>
  );
}
