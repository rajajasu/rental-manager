// Encrypted backup of the database and the uploaded files (PHASE5_SPEC §6).  npm run backup
// Needs BACKUP_DIR, BACKUP_PASSWORD and a database URL (BACKUP_DATABASE_URL, else ADMIN_DATABASE_URL).
// Makes, in BACKUP_DIR:
//   rental-db-YYYY-MM-DD.dump.enc      pg_dump of the database, AES-256 encrypted
//   rental-files-YYYY-MM-DD.tar.gz.enc the uploaded files folder, AES-256 encrypted
// Keeps the 8 newest copies plus the newest copy of each of the last 12 months, then pings
// BACKUP_PING_URL (if set) so a missed backup raises an alert. Exit code 1 on any failure.
import { execFileSync } from "node:child_process";
import { createCipheriv, randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

export function findTool(name) {
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  if (process.env.PG_BIN && existsSync(path.join(process.env.PG_BIN, exe))) return path.join(process.env.PG_BIN, exe);
  if (process.platform === "win32") {
    const root = "C:\\Program Files\\PostgreSQL";
    if (existsSync(root)) {
      for (const v of readdirSync(root).sort().reverse()) {
        const p = path.join(root, v, "bin", exe);
        if (existsSync(p)) return p;
      }
    }
  }
  return name; // hope it is on PATH
}

/** Encrypted file layout: "RMB1" + salt(16) + iv(12) + ciphertext + authTag(16). */
export function encrypt(plain, password) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", scryptSync(password, salt, 32), iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from("RMB1"), salt, iv, body, cipher.getAuthTag()]);
}

export function prune(dir, prefix) {
  const files = readdirSync(dir).filter((f) => f.startsWith(prefix)).sort().reverse(); // newest first
  const keep = new Set(files.slice(0, 8));
  const months = new Set();
  for (const f of files) {
    const m = f.match(/(\d{4}-\d{2})-\d{2}/)?.[1];
    if (m && !months.has(m) && months.size < 12) {
      months.add(m);
      keep.add(f);
    }
  }
  for (const f of files) if (!keep.has(f)) rmSync(path.join(dir, f));
}

async function main() {
  const dir = process.env.BACKUP_DIR;
  const password = process.env.BACKUP_PASSWORD;
  const dbUrl = process.env.BACKUP_DATABASE_URL ?? process.env.ADMIN_DATABASE_URL;
  if (!dir || !password || password.length < 12 || !dbUrl) {
    throw new Error("Set BACKUP_DIR, BACKUP_PASSWORD (12+ characters) and ADMIN_DATABASE_URL (see .env.example).");
  }
  mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  const tmp = path.join(dir, `.tmp-${process.pid}`);
  try {
    execFileSync(findTool("pg_dump"), ["--format=custom", "--no-owner", `--file=${tmp}.dump`, `--dbname=${dbUrl}`], { stdio: "pipe" });
    writeFileSync(path.join(dir, `rental-db-${day}.dump.enc`), encrypt(readFileSync(`${tmp}.dump`), password));

    const files = path.resolve(process.env.FILE_STORAGE_DIR ?? "storage-data");
    if (existsSync(files) && readdirSync(files).length > 0) {
      execFileSync("tar", ["-czf", `${tmp}.tar.gz`, "-C", files, "."], { stdio: "pipe" });
      writeFileSync(path.join(dir, `rental-files-${day}.tar.gz.enc`), encrypt(readFileSync(`${tmp}.tar.gz`), password));
    }
  } finally {
    rmSync(`${tmp}.dump`, { force: true });
    rmSync(`${tmp}.tar.gz`, { force: true });
  }
  prune(dir, "rental-db-");
  prune(dir, "rental-files-");
  const size = statSync(path.join(dir, `rental-db-${day}.dump.enc`)).size;
  writeFileSync(path.join(dir, "backup-status.json"), JSON.stringify({ ok: true, at: new Date().toISOString(), dbBytes: size }));
  console.log(`Backup OK: rental-db-${day}.dump.enc (${size} bytes) in ${dir}`);
  if (process.env.BACKUP_PING_URL) await fetch(process.env.BACKUP_PING_URL).catch(() => {});
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  main().catch(async (e) => {
    console.error("Backup FAILED:", e.message);
    if (process.env.BACKUP_PING_URL) await fetch(`${process.env.BACKUP_PING_URL.replace(/\/$/, "")}/fail`).catch(() => {});
    process.exit(1);
  });
}
