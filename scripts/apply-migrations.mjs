// Applies supabase/migrations/*.sql, in order, to a database that doesn't have them yet.
//   npm run db:migrate                 uses ADMIN_DATABASE_URL (or the URL given as --url=...)
//   npm run db:migrate -- --baseline   records every file as already applied WITHOUT running it
//                                      (for a database that was built by hand, like the development one)
// It never runs supabase/seed.sql (the sample data), so it is safe for a production database.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

const urlArg = process.argv.find((a) => a.startsWith("--url="))?.slice(6);
const url = urlArg ?? process.env.ADMIN_DATABASE_URL;
const baseline = process.argv.includes("--baseline");
if (!url) {
  console.error("Set ADMIN_DATABASE_URL (the admin connection), or pass --url=...");
  process.exit(1);
}

const dir = path.join(process.cwd(), "supabase", "migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  await sql`create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  // Same lockout as every other table: nobody but the admin connection can touch it.
  await sql`alter table public.schema_migrations enable row level security`;
  await sql.unsafe(`do $$ begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
      revoke all on public.schema_migrations from anon, authenticated;
    end if;
  end $$`);
  const done = new Set((await sql`select name from public.schema_migrations`).map((r) => r.name));
  let ran = 0;
  for (const f of files) {
    if (done.has(f)) continue;
    if (baseline) {
      await sql`insert into public.schema_migrations (name) values (${f})`;
      console.log("recorded (not run):", f);
      continue;
    }
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(path.join(dir, f), "utf8"));
      await tx`insert into public.schema_migrations (name) values (${f})`;
    });
    console.log("applied:", f);
    ran++;
  }
  console.log(ran === 0 && !baseline ? "Nothing to do: the database is up to date." : "Done.");
} catch (e) {
  console.error("Migration failed:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
