"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { allow, clientKey } from "@/lib/rate-limit";
import { insertDocument } from "@/lib/db/documents";
import { friendlyDbError } from "@/lib/db/errors";
import { setReceipt } from "@/lib/db/expenses";
import { checkUpload, saveFile } from "@/lib/files";
import { buildPath } from "@/lib/storage";
import { uploadToGoogleDrive } from "@/lib/google-drive";
import { isUuid } from "@/lib/validation/common";

export type UploadState = { error: string | null };

type Target =
  | { kind: "receipt"; id: string }
  | { kind: "photo"; id: string }
  | { kind: "lease"; id: string };

const FOLDERS = { receipt: "receipts", photo: "maintenance", lease: "leases" } as const;
const BASES = { receipt: "/expenses", photo: "/maintenance", lease: "/leases" } as const;

export async function uploadFile(
  target: Target,
  _prev: UploadState,
  fd: FormData,
): Promise<UploadState> {
  if (!allow(`upload:${clientKey(await headers())}`, 30, 600_000)) {
    return { error: "Too many uploads in a short time. Please wait a few minutes." };
  }
  const file = fd.get("file");
  const problem = checkUpload(file instanceof File ? file : null);
  if (problem) return { error: problem };
  if (!(file instanceof File) || !isUuid(target.id)) return { error: "That record could not be found." };

  try {
    const path = buildPath(FOLDERS[target.kind], target.id, file.name);
    await saveFile(path, file);
    if (process.env.GOOGLE_DRIVE_FOLDER_ID) {
      await uploadToGoogleDrive(file, process.env.GOOGLE_DRIVE_FOLDER_ID);
    }
    if (target.kind === "receipt") await setReceipt(target.id, path);
    else if (target.kind === "photo")
      await insertDocument({ maintenance_request_id: target.id, type: "photo", file_path: path, file_name: file.name });
    else await insertDocument({ lease_id: target.id, type: "lease", file_path: path, file_name: file.name });
  } catch (err) {
    return { error: friendlyDbError(err) };
  }
  redirect(`${BASES[target.kind]}/${target.id}?saved=uploaded`);
}
