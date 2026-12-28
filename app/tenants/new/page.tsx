import { PageHeader } from "@/components/ui";
import { TenantForm, tenantValues } from "../tenant-form";
import { saveTenant } from "../actions";

export const dynamic = "force-dynamic";

export default function NewTenantPage() {
  return (
    <>
      <PageHeader title="Add tenant" />
      <TenantForm action={saveTenant.bind(null, null)} values={tenantValues()} cancelHref="/tenants" />
    </>
  );
}
