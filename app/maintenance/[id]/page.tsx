import Link from "next/link";
import { ActionButton, DeleteControl } from "@/components/confirm-controls";
import {
  Badge,
  btn,
  btnPrimary,
  Card,
  Facts,
  Flash,
  LinkButton,
  Money,
  NotFound,
  PageHeader,
  PriorityBadge,
  Section,
} from "@/components/ui";
import { formatDate, todayGA } from "@/lib/dates";
import { getMaintenanceDetail } from "@/lib/db/maintenance";
import { documentsForMaintenance } from "@/lib/db/documents";
import { FileLinks } from "@/components/file-links";
import { UploadForm } from "@/components/upload-form";
import { ACCEPT } from "@/lib/files";
import { uploadFile } from "@/app/files/actions";
import { centsToInput } from "@/lib/money";
import { pick, type Params, type SearchParams } from "@/lib/params";
import { MAINT_STATUS_LABELS, type MaintStatus } from "@/lib/validation/maintenance";
import { deleteMaintenance, markDone, reopenRequest, startRequest } from "../actions";

export const dynamic = "force-dynamic";

const STATUS_TONE = { open: "amber", in_progress: "blue", done: "green" } as const;

export default async function MaintenancePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const m = await getMaintenanceDetail(id);
  if (!m) return <NotFound what="maintenance request" />;
  const docs = await documentsForMaintenance(id);

  const link = "text-blue-700 hover:underline";
  const status = m.status as MaintStatus;
  const askExpense = pick(sp, "prompt") === "expense" && status === "done" && (m.cost_cents ?? 0) > 0;
  const expenseHref =
    `/expenses/new?property_id=${m.property_id}&amount=${centsToInput(m.cost_cents)}` +
    `&category=repairs&note=${encodeURIComponent(m.title)}` +
    (m.vendor_id ? `&vendor_id=${m.vendor_id}` : "");

  return (
    <>
      <Flash code={pick(sp, "saved")} />
      {askExpense && (
        <Card className="mb-4 border-blue-300 bg-blue-50">
          <p className="mb-3 text-sm">Also record this as an expense?</p>
          <div className="flex gap-2">
            <LinkButton href={expenseHref} primary>
              Yes, record expense
            </LinkButton>
            <LinkButton href={`/maintenance/${id}`}>No thanks</LinkButton>
          </div>
        </Card>
      )}
      <PageHeader title={m.title}>
        <LinkButton href={`/maintenance/${id}/edit`}>Edit</LinkButton>
        {status === "open" && (
          <ActionButton action={startRequest.bind(null, id)} className={btn}>
            Start
          </ActionButton>
        )}
        {status !== "done" && (
          <ActionButton action={markDone.bind(null, id)} className={btnPrimary}>
            Mark done
          </ActionButton>
        )}
        {status === "done" && (
          <ActionButton action={reopenRequest.bind(null, id)} className={btn}>
            Reopen
          </ActionButton>
        )}
      </PageHeader>

      <p className="mb-3 flex gap-2">
        <PriorityBadge priority={m.priority} />
        <Badge tone={STATUS_TONE[status] ?? "gray"}>{MAINT_STATUS_LABELS[status] ?? m.status}</Badge>
      </p>

      <Card>
        <Facts
          items={[
            ["Property", <Link key="p" href={`/properties/${m.property_id}`} className={link}>{m.property_name}</Link>],
            ["Reported by", m.tenant_id && <Link key="t" href={`/tenants/${m.tenant_id}`} className={link}>{m.tenant_name}</Link>],
            ["Vendor", m.vendor_id && <Link key="v" href={`/vendors/${m.vendor_id}`} className={link}>{m.vendor_name}</Link>],
            ["Cost", m.cost_cents == null ? null : <Money key="c" cents={m.cost_cents} />],
            ["Scheduled for", m.scheduled_for ? formatDate(m.scheduled_for) : null],
            ["Completed", m.completed_at ? formatDate(todayGA(m.completed_at)) : null],
            ["Description", m.description],
          ]}
        />
      </Card>

      <Section title="Photos and files">
        <FileLinks
          empty="No photos or files yet."
          files={docs.map((d) => ({ key: d.id, path: d.file_path, name: d.file_name }))}
        />
        <div className="mt-2">
          <UploadForm
            action={uploadFile.bind(null, { kind: "photo", id })}
            label="Add a photo or file"
            accept={ACCEPT}
          />
        </div>
      </Section>

      <Section title="Delete">
        <DeleteControl
          noun="maintenance request"
          deleteAction={deleteMaintenance.bind(null, id)}
        />
      </Section>
    </>
  );
}
