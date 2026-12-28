import { NotFound, PageHeader } from "@/components/ui";
import { currentPropertiesLabel, getTenant } from "@/lib/db/tenants";
import type { Params } from "@/lib/params";
import { TenantForm, tenantValues } from "../../tenant-form";
import { saveTenant } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EditTenantPage({ params }: { params: Params }) {
  const { id } = await params;
  const tenant = await getTenant(id);
  if (!tenant) return <NotFound what="tenant" />;
  const currentProperty = await currentPropertiesLabel(id);
  return (
    <>
      <PageHeader title={`Edit ${tenant.full_name}`} />
      <TenantForm
        action={saveTenant.bind(null, id)}
        values={tenantValues(tenant, currentProperty)}
        cancelHref="/tenants"
      />
    </>
  );
}
