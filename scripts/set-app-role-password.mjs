// Gives the rental_app database role a password so the Next.js server can log in.
// Run after `supabase db reset` locally, and once against production.
//
//   ADMIN_DATABASE_URL=... RENTAL_APP_DB_PASSWORD=... node scripts/set-app-role-password.mjs
//
// Nothing secret is stored in the repo.
import postgres from "postgres";

const adminUrl = process.env.ADMIN_DATABASE_URL;
const password = process.env.RENTAL_APP_DB_PASSWORD;

if (!adminUrl || !password) {
  console.error("Set ADMIN_DATABASE_URL and RENTAL_APP_DB_PASSWORD first.");
  process.exit(1);
}
if (password.length < 16) {
  console.error("RENTAL_APP_DB_PASSWORD must be at least 16 characters.");
  process.exit(1);
}

const sql = postgres(adminUrl, { max: 1 });
try {
  // ALTER ROLE can't take a bind parameter, so quote the literal safely.
  const quoted = "'" + password.replace(/'/g, "''") + "'";
  await sql.unsafe(`alter role rental_app with login password ${quoted}`);
  console.log("rental_app can now log in.");
} finally {
  await sql.end();
}
