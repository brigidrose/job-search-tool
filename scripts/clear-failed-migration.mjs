// One-time cleanup. A Dec 16 preview tried to run the Today activity migration
// under a new name (20261216120000_today_activity) on a database where it had
// already run as 20261211120000_today_activity. Prisma logged that try as a
// failed migration, which blocks every later `prisma migrate deploy` (P3009).
// This removes only that failed record, in both schemas, and changes nothing else.
// Safe to run any number of times; safe to delete once every deploy has run it.
import "dotenv/config";
import pg from "pg";

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
if (!url) process.exit(0);

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  for (const schema of ["public", "demo"]) {
    const exists = await client.query(
      "select 1 from information_schema.tables where table_schema = $1 and table_name = '_prisma_migrations'",
      [schema],
    );
    if (exists.rowCount === 0) continue;
    const res = await client.query(
      `delete from "${schema}"._prisma_migrations
        where migration_name = '20261216120000_today_activity' and finished_at is null`,
    );
    if (res.rowCount) console.log(`Cleared ${res.rowCount} failed migration record(s) in ${schema}.`);
  }
} finally {
  await client.end();
}
