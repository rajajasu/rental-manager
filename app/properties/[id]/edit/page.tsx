import { NotFound, PageHeader } from "@/components/ui";
import { getProperty } from "@/lib/db/properties";
import type { Params } from "@/lib/params";
import { PropertyForm, propertyValues } from "../../property-form";
import { saveProperty } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EditPropertyPage({ params }: { params: Params }) {
  const { id } = await params;
  const property = await getProperty(id);
  if (!property) return <NotFound what="property" />;
  return (
    <>
      <PageHeader title={`Edit ${property.name}`} />
      <PropertyForm
        action={saveProperty.bind(null, id)}
        values={propertyValues(property)}
        cancelHref="/properties"
      />
    </>
  );
}
