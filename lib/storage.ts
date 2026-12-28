// Server-only access to the private "files" bucket.
import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "files";
const SIGNED_URL_SECONDS = 60 * 5;

type Folder = "properties" | "leases" | "maintenance" | "receipts";

function storage() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set");
  return createClient(url, key, { auth: { persistSession: false } }).storage.from(BUCKET);
}

/** Builds a safe storage path like maintenance/{id}/{uuid}-photo.jpg */
export function buildPath(folder: Folder, parentId: string, fileName: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(parentId)) throw new Error("Invalid parent id");
  const safe = fileName.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-80) || "file";
  return `${folder}/${parentId}/${randomUUID()}-${safe}`;
}

export async function uploadFile(path: string, file: File): Promise<void> {
  const { error } = await storage().upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
}

/** Short-lived link for viewing a private file. */
export async function signedUrl(path: string): Promise<string> {
  const { data, error } = await storage().createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}
