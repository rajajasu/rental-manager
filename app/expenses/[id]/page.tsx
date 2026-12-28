import Link from "next/link";
import { VoidForm } from "@/components/void-form";
import { FileLinks } from "@/components/file-links";
import { UploadForm } from "@/components/upload-form";
import { ACCEPT } from "@/lib/files";
import { uploadFile } from "@/app/files/actions";
import {
  Badge,
  Card,
  Facts,
  Flash,
  LinkButton,
  Money,
  NotFound,
  PageHeader,
  Section,
} from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { getExpenseDetail } from "@/lib/db/expenses";
import { pick, type Params, type SearchParams } from "@/lib/params";
import { CATEGORY_LABELS, type Category } from "@/lib/validation/expenses";
import { voidExpenseAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ExpensePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const e = await getExpenseDetail(id);
  if (!e) return <NotFound what="expense" />;

  const link = "text-blue-700 hover:underline";
  const voided = e.voided_at != null;

  return (
    <>
      <Flash code={pick(sp, "saved")} />
      <PageHeader title={`${CATEGORY_LABELS[e.category as Category] ?? e.category} · ${e.property_name}`}>
        {!voided && <LinkButton href={`/expenses/${id}/edit`}>Edit</LinkButton>}
      </PageHeader>
      {voided && (
        <p className="mb-3 flex items-center gap-2 text-sm">
          <Badge tone="red">Voided</Badge> {e.void_reason}
        </p>
      )}

      <Card>
        <Facts
          items={[
            ["Date", formatDate(e.spent_on)],
            ["Amount", <Money key="a" cents={e.amount_cents} />],
            ["Property", <Link key="p" href={`/properties/${e.property_id}`} className={link}>{e.property_name}</Link>],
            ["Category", CATEGORY_LABELS[e.category as Category] ?? e.category],
            ["Vendor", e.vendor_id && <Link key="v" href={`/vendors/${e.vendor_id}`} className={link}>{e.vendor_name}</Link>],
            ["Note", e.note],
          ]}
        />
      </Card>

      {!voided && (
        <Section title="Correct a mistake">
          <VoidForm action={voidExpenseAction.bind(null, id)} />
        </Section>
      )}

      <Section title="Receipt">
        <FileLinks
          empty="No receipt attached."
          files={e.receipt_file ? [{ key: "r", path: e.receipt_file }] : []}
        />
        {!voided && (
          <div className="mt-2">
            <UploadForm
              action={uploadFile.bind(null, { kind: "receipt", id })}
              label={e.receipt_file ? "Replace receipt" : "Attach a receipt"}
              accept={ACCEPT}
            />
          </div>
        )}
      </Section>
    </>
  );
}
