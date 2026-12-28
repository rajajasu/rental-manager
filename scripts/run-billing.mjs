// Runs today's billing from the command line: `npm run billing`.
// Windows Task Scheduler calls this every morning (see scripts/register-billing-task.ps1).
// It uses the same database function as the Run now button, so missed days are caught up.
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (see .env.example).");
  process.exit(1);
}

const sql = postgres(url, { max: 1, prepare: false });
try {
  const [run] = await sql`select * from run_billing(null::date, 'schedule')`;
  const when = new Date().toISOString();
  console.log(
    `${when} billing ${run.status} for ${run.run_date.toISOString().slice(0, 10)}: ` +
      `${run.rent_count} rent, ${run.late_fee_count} late fee(s)${run.error ? `, error: ${run.error}` : ""}`,
  );
  if (run.status !== "success") process.exitCode = 1;
} catch (err) {
  console.error("Billing could not run:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
