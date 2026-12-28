import { PageHeader } from "@/components/ui";
import { VendorForm, vendorValues } from "../vendor-form";
import { saveVendor } from "../actions";

export const dynamic = "force-dynamic";

export default function NewVendorPage() {
  return (
    <>
      <PageHeader title="Add vendor" />
      <VendorForm action={saveVendor.bind(null, null)} values={vendorValues()} cancelHref="/vendors" />
    </>
  );
}
