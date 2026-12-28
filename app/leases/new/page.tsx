import { PageHeader } from "@/components/ui";
import { pick, type SearchParams } from "@/lib/params";
import { LeaseForm, leaseValues } from "../lease-form";
import { saveLease } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewLeasePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const property_id = pick(sp, "property_id") ?? "";
  return (
    <>
      <PageHeader title="New lease" />
      <LeaseForm
        action={saveLease.bind(null, null)}
        values={leaseValues(null, { property_id })}
        cancelHref={property_id ? `/properties/${property_id}` : "/leases"}
      />
    </>
  );
}
