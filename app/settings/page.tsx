import { EntityForm } from "@/components/entity-form";
import { Flash, PageHeader } from "@/components/ui";
import { getSettings } from "@/lib/db/settings";
import { pick, type SearchParams } from "@/lib/params";
import { saveSettingsAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const s = await getSettings();
  return (
    <>
      <Flash code={pick(sp, "saved")} />
      <PageHeader title="Settings" />
      <EntityForm
        action={saveSettingsAction}
        cancelHref="/"
        notice="These details are printed at the top of rent receipts."
        values={{
          business_name: s.business_name ?? "",
          phone: s.phone ?? "",
          mailing_address: s.mailing_address ?? "",
        }}
        fields={[
          { name: "business_name", label: "Name (landlord or business)" },
          { name: "phone", label: "Phone", type: "tel", required: true },
          { name: "mailing_address", label: "Mailing address", type: "textarea" },
        ]}
      />
    </>
  );
}
