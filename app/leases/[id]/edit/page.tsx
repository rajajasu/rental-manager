import { NotFound, PageHeader } from "@/components/ui";
import { getLease } from "@/lib/db/leases";
import type { Params } from "@/lib/params";
import { LeaseForm, leaseValues } from "../../lease-form";
import { saveLease } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EditLeasePage({ params }: { params: Params }) {
  const { id } = await params;
  const lease = await getLease(id);
  if (!lease) return <NotFound what="lease" />;
  return (
    <>
      <PageHeader title="Edit lease" />
      <LeaseForm
        action={saveLease.bind(null, id)}
        values={leaseValues(lease)}
        cancelHref={`/leases/${id}`}
      />
    </>
  );
}
