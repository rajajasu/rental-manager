// Restore test (PHASE5_SPEC §6):  npm run restore-test
// Decrypts the newest database backup into a temporary database, compares record counts and the
// lease balance totals with the live database, then drops the temporary database.
// Write the printed result and date in docs/RUNBOOK.md. Exit code 1 if anything doesn't match.
import { execFileSync } from "node:child_process";
import { createDecipheriv, scryptSync } from "node:crypto";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { findTool } from "./backup.mjs";

function decrypt(buf, password) {
  if (buf.subarray(0, 4).toString() !== "RMB1") throw new Error("Not a Rental Manager backup file.");
  const salt = buf.subarray(4, 20);
  const iv = buf.subarray(20, 32);
  const tag = buf.subarray(buf.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", scryptSync(password, salt, 32), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(buf.subarray(32, buf.length - 16)), decipher.final()]);
}

const dir = process.env.BACKUP_DIR;
const password = process.env.BACKUP_PASSWORD;
const live = process.env.BACKUP_DATABASE_URL ?? process.env.ADMIN_DATABASE_URL;
if (!dir || !password || !live) {
  console.error("Set BACKUP_DIR, BACKUP_PASSWORD and ADMIN_DATABASE_URL (see .env.example).");
  process.exit(1);
}
const newest = readdirSync(dir).filter((f) => f.startsWith("rental-db-") && f.endsWith(".enc")).sort().pop();
if (!newest) {
  console.error("No database backup found in", dir);
  process.exit(1);
}

const tmpName = `restore_test_${Date.now()}`;
const tmpUrl = live.replace(/\/[^/?]+(\?|$)/, `/${tmpName}$1`);
const dumpFile = path.join(dir, `.restore-${process.pid}.dump`);
const admin = postgres(live, { max: 1, onnotice: () => {} });
let failed = false;
try {
  writeFileSync(dumpFile, decrypt(readFileSync(path.join(dir, newest)), password));
  await admin.unsafe(`create database ${tmpName}`);
  try {
    execFileSync(findTool("pg_restore"), ["--no-owner", `--dbname=${tmpUrl}`, dumpFile], { stdio: "pipe" });
  } catch (e) {
    // pg_restore warns about harmless things (e.g. missing Supabase roles); real failures show in the counts below.
    console.log("pg_restore reported warnings:", String(e.stderr ?? e.message).split("\n").slice(0, 3).join(" | "));
  }
  const restored = postgres(tmpUrl, { max: 1, onnotice: () => {} });
  const counts = async (db) => {
    const out = {};
    for (const t of ["properties", "tenants", "leases", "lease_tenants", "charges", "payments", "expenses", "audit_log"]) {
      out[t] = (await db.unsafe(`select count(*)::int n from public.${t}`))[0].n;
    }
    const [b] = await db`select coalesce(sum(charged_cents),0)::text c, coalesce(sum(paid_cents),0)::text p, coalesce(sum(balance_cents),0)::text b from public.lease_balances`;
    out.lease_balances = `${b.c}/${b.p}/${b.b}`;
    return out;
  };
  const a = await counts(admin);
  const b = await counts(restored);
  await restored.end();
  console.log(`Backup file: ${newest}`);
  for (const k of Object.keys(a)) {
    const same = String(a[k]) === String(b[k]);
    if (!same) failed = true;
    console.log(`${same ? "match   " : "MISMATCH"} ${k}: live ${a[k]} | restored ${b[k]}`);
  }
} catch (e) {
  failed = true;
  console.error("Restore test FAILED:", e.message);
} finally {
  rmSync(dumpFile, { force: true });
  await admin.unsafe(`drop database if exists ${tmpName} with (force)`).catch(() => {});
  await admin.end();
}
console.log(failed ? "RESTORE TEST FAILED" : `RESTORE TEST PASSED on ${new Date().toISOString().slice(0, 10)}`);
process.exit(failed ? 1 : 0);
