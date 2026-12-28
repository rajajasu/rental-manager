import { PageHeader } from "@/components/ui";
import { PropertyForm, propertyValues } from "../property-form";
import { saveProperty } from "../actions";

export const dynamic = "force-dynamic";

export default function NewPropertyPage() {
  return (
    <>
      <PageHeader title="Add property" />
      <PropertyForm
        action={saveProperty.bind(null, null)}
        values={propertyValues()}
        cancelHref="/properties"
      />
    </>
  );
}
