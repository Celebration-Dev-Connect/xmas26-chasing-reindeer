// One database for local and deployed:
//   • Deployed: the Launchpad sets DATABASE_URL to your team's own Postgres database.
//   • On your laptop: no DATABASE_URL, so it uses PGlite, real Postgres running inside Node and
//     saved in ./.data (nothing to install). Set DATABASE_URL yourself to use any other Postgres.

import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import pg from "pg";
import * as schema from "./schema.ts";

export type Db = ReturnType<typeof drizzlePglite<typeof schema>>;

/** Bump this when a table or the sample data changes: the tables are dropped, recreated and reseeded. */
export const SCHEMA_VERSION = 3;

// All data is invented, so starting over beats writing migrations.
const TABLES: Record<string, string> = {
  paths: `id serial PRIMARY KEY, position_id text NOT NULL, team_id text NOT NULL,
    tier integer NOT NULL CHECK (tier BETWEEN 1 AND 5), published_at timestamptz,
    archived boolean NOT NULL DEFAULT false`,
  steps: `id serial PRIMARY KEY, owner_team_id text NOT NULL, title text NOT NULL,
    category text NOT NULL CHECK (category IN ('orientation','shadowing','skill','safety','milestone')),
    instructions text NOT NULL DEFAULT '', valid_months integer, archived boolean NOT NULL DEFAULT false`,
  path_steps: `path_id integer NOT NULL, step_id integer NOT NULL, position integer NOT NULL,
    checkpoint boolean NOT NULL DEFAULT false, PRIMARY KEY (path_id, step_id)`,
  assignments: `person_id text NOT NULL, path_id integer NOT NULL, assigned_by text NOT NULL,
    PRIMARY KEY (person_id, path_id)`,
  step_order: `person_id text NOT NULL, path_id integer NOT NULL, step_id integer NOT NULL,
    position integer NOT NULL, PRIMARY KEY (person_id, path_id, step_id)`,
  completions: `person_id text NOT NULL, step_id integer NOT NULL, signed_by text NOT NULL,
    signed_team_id text NOT NULL, signed_at timestamptz NOT NULL, PRIMARY KEY (person_id, step_id)`,
  cards: `person_id text NOT NULL, position_id text NOT NULL, tier integer NOT NULL,
    awarded_at timestamptz NOT NULL, reward_id integer NOT NULL, PRIMARY KEY (person_id, position_id, tier)`,
  checkpoints: `person_id text NOT NULL, path_id integer NOT NULL, step_id integer NOT NULL,
    reward_id integer NOT NULL, PRIMARY KEY (person_id, path_id, step_id)`,
  card_settings: `person_id text NOT NULL, position_id text NOT NULL, share_token text UNIQUE,
    frame text, PRIMARY KEY (person_id, position_id)`,
  xp_events: `id serial PRIMARY KEY, person_id text NOT NULL, amount integer NOT NULL,
    source_key text NOT NULL UNIQUE, reward_id integer NOT NULL`,
  rewards: `id serial PRIMARY KEY, person_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    opened_at timestamptz, extra jsonb`,
  awards: `person_id text NOT NULL, kind text NOT NULL, reward_id integer NOT NULL, PRIMARY KEY (person_id, kind)`,
  checkins: `person_id text NOT NULL, week text NOT NULL, PRIMARY KEY (person_id, week)`,
};

async function createTables(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS schema_version (version integer NOT NULL)`);
    const found = await tx.execute(sql`SELECT version FROM schema_version`);
    if (found.rows[0]?.version === SCHEMA_VERSION) return;

    // One statement per call: the local database runs only one at a time.
    for (const [name, columns] of Object.entries(TABLES)) {
      await tx.execute(sql.raw(`DROP TABLE IF EXISTS ${name}`));
      await tx.execute(sql.raw(`CREATE TABLE ${name} (${columns})`));
    }
    await tx.execute(sql`CREATE UNIQUE INDEX one_live_path ON paths (position_id, tier) WHERE NOT archived`);
    await tx.execute(sql`DELETE FROM schema_version`);
    await tx.execute(sql`INSERT INTO schema_version (version) VALUES (${SCHEMA_VERSION})`);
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

/** Open the database and make sure the tables exist. `dataDir` is for tests and checks. */
export async function openDb(
  databaseUrl = process.env.DATABASE_URL,
  dataDir = "./.data/pglite",
): Promise<{ db: Db; kind: "postgres" | "local"; close: () => Promise<void> }> {
  if (databaseUrl) {
    const pool = postgresPool(databaseUrl);
    const db = drizzlePg(pool, { schema }) as unknown as Db;
    await createTables(db);
    return { db, kind: "postgres", close: () => pool.end() };
  }
  if (!dataDir.includes("://")) mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzlePglite(client, { schema });
  await createTables(db);
  return { db, kind: "local", close: () => client.close() };
}
