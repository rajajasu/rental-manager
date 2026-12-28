import { PageHeader } from "@/components/ui";
import { pick, type SearchParams } from "@/lib/params";
import { MaintenanceForm, maintenanceValues } from "../maintenance-form";
import { saveMaintenance } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewMaintenancePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const property_id = pick(sp, "property_id") ?? "";
  return (
    <>
      <PageHeader title="New maintenance request" />
      <MaintenanceForm
        action={saveMaintenance.bind(null, null)}
        values={maintenanceValues(null, { property_id })}
        cancelHref={property_id ? `/properties/${property_id}` : "/maintenance"}
      />
    </>
  );
}
