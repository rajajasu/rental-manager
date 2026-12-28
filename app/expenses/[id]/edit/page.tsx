import { Card, LinkButton, NotFound, PageHeader } from "@/components/ui";
import { getExpense } from "@/lib/db/expenses";
import type { Params } from "@/lib/params";
import { ExpenseForm, expenseValues } from "../../expense-form";
import { saveExpense } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EditExpensePage({ params }: { params: Params }) {
  const { id } = await params;
  const expense = await getExpense(id);
  if (!expense) return <NotFound what="expense" />;
  if (expense.voided_at) {
    return (
      <Card className="py-8 text-center">
        <p className="mb-3">This expense was voided and can&apos;t be changed.</p>
        <LinkButton href={`/expenses/${id}`}>Back to the expense</LinkButton>
      </Card>
    );
  }
  return (
    <>
      <PageHeader title="Edit expense" />
      <ExpenseForm
        action={saveExpense.bind(null, id)}
        values={expenseValues(expense)}
        cancelHref={`/expenses/${id}`}
      />
    </>
  );
}
