import { PageHeader } from "@/components/ui";
import { pick, type SearchParams } from "@/lib/params";
import { ExpenseForm, expenseValues } from "../expense-form";
import { saveExpense } from "../actions";

export const dynamic = "force-dynamic";

export default async function NewExpensePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const defaults = {
    property_id: pick(sp, "property_id") ?? "",
    category: pick(sp, "category") ?? "",
    amount: pick(sp, "amount") ?? "",
    vendor_id: pick(sp, "vendor_id") ?? "",
    note: pick(sp, "note") ?? "",
  };
  return (
    <>
      <PageHeader title="New expense" />
      <ExpenseForm
        action={saveExpense.bind(null, null)}
        values={expenseValues(null, defaults)}
        cancelHref={defaults.property_id ? `/properties/${defaults.property_id}` : "/expenses"}
      />
    </>
  );
}
