// One database for local and deployed:
//   • Deployed: the Launchpad sets DATABASE_URL to your team's own Postgres database.
//   • On your laptop: no DATABASE_URL, so it uses PGlite, real Postgres running inside Node and
//     saved in ./.data (nothing to install). Set DATABASE_URL yourself to use any other Postgres.
// Data is kept across restarts and updates. Table changes go in src/migrations.ts.

import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import pg from "pg";
import { MIGRATIONS, type Migration } from "./migrations.ts";
import * as schema from "./schema.ts";

export type Db = ReturnType<typeof drizzlePglite<typeof schema>>;

/**
 * Runs `work` only if this database has never run it, and records that it has. Call it inside a
 * transaction: if the work fails, so does the record, and it's tried again on the next start.
 */
export async function runOnce(tx: Db, id: string, work: () => Promise<unknown>): Promise<boolean> {
  // Two copies of the app can start at once during an update. The second waits, then skips.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('serve-ready-run-once'))`);
  await tx.execute(sql`CREATE TABLE IF NOT EXISTS migrations
    (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  if ((await tx.execute(sql`SELECT 1 FROM migrations WHERE id = ${id}`)).rows.length) return false;
  await work();
  await tx.execute(sql`INSERT INTO migrations (id) VALUES (${id})`);
  return true;
}

/** Applies whichever migrations this database hasn't had yet. It never erases anything itself. */
export async function migrate(db: Db, migrations: Migration[] = MIGRATIONS): Promise<void> {
  await db.transaction(async (tx) => {
    for (const { id, statements } of migrations) {
      await runOnce(tx as unknown as Db, id, async () => {
        // One statement per call: the local database runs only one at a time.
        for (const statement of statements) await tx.execute(sql.raw(statement));
      });
    }
  });
}

function postgresPool(url: string): pg.Pool {
  // The Launchpad's database requires TLS. Its certificate isn't in Node's default list, and the
  // connection never leaves AWS's private network, so encrypt without verifying the certificate.
  const parsed = new URL(url);
  const needsTls = parsed.searchParams.get("sslmode") === "require";
  parsed.searchParams.delete("sslmode");
  return new pg.Pool({
    connectionString: parsed.toString(),
    ssl: needsTls ? { rejectUnauthorized: false } : undefined,
    max: 5,
  });
}

/** Open the database and bring its tables up to date. `dataDir` is for tests and checks. */
export async function openDb(
  databaseUrl = process.env.DATABASE_URL,
  dataDir = "./.data/pglite",
): Promise<{ db: Db; kind: "postgres" | "local"; close: () => Promise<void> }> {
  if (databaseUrl) {
    const pool = postgresPool(databaseUrl);
    const db = drizzlePg(pool, { schema }) as unknown as Db;
    await migrate(db);
    return { db, kind: "postgres", close: () => pool.end() };
  }
  if (!dataDir.includes("://")) mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzlePglite(client, { schema });
  await migrate(db);
  return { db, kind: "local", close: () => client.close() };
}
