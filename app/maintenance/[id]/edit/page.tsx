import { NotFound, PageHeader } from "@/components/ui";
import { getMaintenance } from "@/lib/db/maintenance";
import type { Params } from "@/lib/params";
import { MaintenanceForm, maintenanceValues } from "../../maintenance-form";
import { saveMaintenance } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EditMaintenancePage({ params }: { params: Params }) {
  const { id } = await params;
  const request = await getMaintenance(id);
  if (!request) return <NotFound what="maintenance request" />;
  return (
    <>
      <PageHeader title="Edit maintenance request" />
      <MaintenanceForm
        action={saveMaintenance.bind(null, id)}
        values={maintenanceValues(request)}
        cancelHref={`/maintenance/${id}`}
      />
    </>
  );
}
