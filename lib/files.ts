// Private file storage on this computer (SPEC §8 decision 1: Postgres on your computer).
// Files live in a folder outside the web root and are only reachable through
// short-lived signed links served by app/files/route.ts.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const SIGNED_URL_SECONDS = 5 * 60;

const TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/heic": ".heic",
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};
export const ACCEPT = Object.keys(TYPES).join(",");

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function root(): string {
  return path.resolve(
    /* turbopackIgnore: true */ process.env.FILE_STORAGE_DIR ?? path.join(process.cwd(), "storage-data"),
  );
}

function secret(): string {
  const s = process.env.FILE_SIGNING_SECRET;
  if (!s || s.length < 16) throw new Error("FILE_SIGNING_SECRET is not set (see .env.example)");
  return s;
}

/** Returns a plain-English problem with the upload, or null if it is acceptable. */
export function checkUpload(file: File | null): string | null {
  if (!file || file.size === 0) return "Choose a file to upload.";
  if (!(file.type in TYPES)) return "Only JPG, PNG, WebP, HEIC photos, PDF, Word or Excel files can be uploaded.";
  if (file.size > MAX_FILE_BYTES) return "That file is larger than 10 MB.";
  return null;
}

function resolveInside(relPath: string): string {
  const full = path.resolve(root(), relPath);
  if (full !== root() && !full.startsWith(root() + path.sep)) throw new Error("Invalid file path");
  return full;
}

export async function saveFile(relPath: string, file: File): Promise<void> {
  const full = resolveInside(relPath);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, Buffer.from(await file.arrayBuffer()), { flag: "wx" });
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** A link that works for a few minutes, then stops working. */
export function signedUrl(relPath: string, now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ p: relPath, e: Math.floor(now / 1000) + SIGNED_URL_SECONDS }),
  ).toString("base64url");
  return `/files?t=${payload}.${sign(payload)}`;
}

/** The file path inside a valid, unexpired token; otherwise null. */
export function verifyToken(token: string, now = Date.now()): string | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { p, e } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { p: string; e: number };
    return typeof p === "string" && e * 1000 > now ? p : null;
  } catch {
    return null;
  }
}

export async function readStored(relPath: string): Promise<{ data: Buffer; contentType: string } | null> {
  try {
    const data = await readFile(/* turbopackIgnore: true */ resolveInside(relPath));
    const contentType = CONTENT_TYPES[path.extname(relPath).toLowerCase()] ?? "application/octet-stream";
    return { data, contentType };
  } catch {
    return null;
  }
}

/** "receipts/{id}/{uuid}-receipt.pdf" -> "receipt.pdf" */
export function displayName(relPath: string): string {
  const base = relPath.split("/").pop() ?? relPath;
  return base.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, "");
}
