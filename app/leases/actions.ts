"use server";

import { redirect } from "next/navigation";
import { type DeleteState } from "@/lib/actions/helpers";
import { friendlyDbError } from "@/lib/db/errors";
import { addCoTenant, findTenantConflict, getLease, removeCoTenant, transitionLease } from "@/lib/db/leases";
import { parseLease } from "@/lib/validation/leases";
import { Checker, toValues, type FormState } from "@/lib/validation/common";
import { checkUpload, saveFile } from "@/lib/files";
import { buildPath } from "@/lib/storage";
import { insertDocument, documentsForLease } from "@/lib/db/documents";
import { insertRow, updateRow } from "@/lib/db/records";
import { uploadToGoogleDrive } from "@/lib/google-drive";

export async function saveLease(
  id: string | null,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const values = toValues(fd);
  const { errors, data } = parseLease(values);
  if (errors.length) return { errors, values };

  if ((data.status === "pending" || data.status === "active") && data.tenant_id && data.property_id) {
    const c = await findTenantConflict(id, data.tenant_id, data.property_id, data.status);
    if (c) {
      return {
        errors: [
          `${c.tenant_name} is already on an active lease at ${c.property_name} (as ${c.role}). ` +
            `A tenant can only be on one property at a time, so end that lease first or choose a different tenant.`,
        ],
        values,
      };
    }
  }

  const existing = id ? await getLease(id) : null;
  if (id && !existing) return { errors: ["That lease could not be found."], values };

  const file = fd.get("lease_document");
  const hasFile = file instanceof File && file.size > 0;
  if (hasFile) {
    const problem = checkUpload(file);
    if (problem) return { errors: [problem], values };
  }

  if (data.status === "active") {
    const docs = id ? await documentsForLease(id) : [];
    if (!hasFile && docs.length === 0) {
      return {
        errors: ["A signed lease document is required before this lease can be Active."],
        values,
      };
    }
  }

  let savedId: string;
  try {
    if (id) {
      if (!(await updateRow("leases", id, data))) {
        return { errors: ["That record could not be found."], values };
      }
      savedId = id;
    } else {
      savedId = await insertRow("leases", data);
    }

    if (hasFile) {
      const path = buildPath("leases", savedId, file.name);
      await saveFile(path, file);
      if (process.env.GOOGLE_DRIVE_FOLDER_ID) {
        await uploadToGoogleDrive(file, process.env.GOOGLE_DRIVE_FOLDER_ID);
      }
      await insertDocument({ lease_id: savedId, type: "lease", file_path: path, file_name: file.name });
    }
  } catch (err) {
    return { errors: [friendlyDbError(err)], values };
  }
  redirect(`/leases/${savedId}?saved=1`);
}

async function move(
  id: string,
  from: "pending" | "active",
  to: "active" | "ended",
  notAllowed: string,
): Promise<DeleteState> {
  try {
    if (!(await transitionLease(id, from, to))) return { error: notAllowed };
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(`/leases/${id}?saved=${to === "active" ? "activated" : "ended"}`);
}

export async function activateLease(id: string): Promise<DeleteState> {
  try {
    const docs = await documentsForLease(id);
    if (docs.length === 0) {
      return { error: "A signed lease document is required before this lease can be activated." };
    }
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  return move(id, "pending", "active", "Only a pending lease can be activated.");
}

export async function endLease(id: string): Promise<DeleteState> {
  return move(id, "active", "ended", "Only an active lease can be ended.");
}

export async function addCoTenantAction(
  leaseId: string,
  back: string,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const values = toValues(fd);
  const c = new Checker(values);
  const tenantId = c.id("tenant_id", "Tenant", true);
  if (!tenantId) return { errors: c.errors, values };
  try {
    await addCoTenant(leaseId, tenantId);
  } catch (err) {
    return { errors: [friendlyDbError(err)], values };
  }
  redirect(`${safeBack(back)}?saved=cotenant#tenants`);
}

export async function removeCoTenantAction(id: string, back: string): Promise<DeleteState> {
  let removed: string | null;
  try {
    removed = await removeCoTenant(id);
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  if (!removed) return { error: "That co-tenant was already removed." };
  redirect(`${safeBack(back)}?saved=cotenant-removed#tenants`);
}

// Only same-site paths are allowed as a place to return to.
const safeBack = (back: string) => (/^\/(?!\/)/.test(back) ? back : "/leases");
