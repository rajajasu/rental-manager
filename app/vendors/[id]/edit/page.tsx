import { NotFound, PageHeader } from "@/components/ui";
import { getVendor } from "@/lib/db/vendors";
import type { Params } from "@/lib/params";
import { VendorForm, vendorValues } from "../../vendor-form";
import { saveVendor } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EditVendorPage({ params }: { params: Params }) {
  const { id } = await params;
  const vendor = await getVendor(id);
  if (!vendor) return <NotFound what="vendor" />;
  return (
    <>
      <PageHeader title={`Edit ${vendor.name}`} />
      <VendorForm
        action={saveVendor.bind(null, id)}
        values={vendorValues(vendor)}
        cancelHref={`/vendors/${id}`}
      />
    </>
  );
}
