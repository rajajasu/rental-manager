// Server-only Postgres connection. Importing this from a client component
// fails the build, thanks to the "server-only" package.
import "server-only";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set (see .env.example)");
}

function createClient() {
  return postgres(url!, {
    // Supabase's transaction pooler (port 6543) does not support prepared statements.
    prepare: false,
    max: 5,
    // Money columns are bigint (int8). Return them as JS numbers; cent amounts
    // stay far below Number.MAX_SAFE_INTEGER.
    types: {
      bigint: {
        to: 20,
        from: [20],
        serialize: (x: number) => String(x),
        parse: (x: string) => Number(x),
      },
      // Keep calendar dates as "YYYY-MM-DD" text so time zones can never shift them.
      date: {
        to: 1082,
        from: [1082],
        serialize: (x: string) => x,
        parse: (x: string) => x,
      },
    },
  });
}

// Reuse one pool across hot reloads in development.
const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof createClient> };
export const sql = globalForDb.sql ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;
