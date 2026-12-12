// Every change to the database, oldest first. Each runs once on each database and is recorded there.
//
// The data in the database is kept for good, so:
//   • NEVER edit or remove a migration that has been deployed. Add a new one at the end.
//   • Only add things (tables, columns with a default, indexes). Don't DROP or DELETE.
//   • Change src/schema.ts to match; a test checks the two agree.
// Example of the next one:
//   { id: "006-step-links", statements: ["ALTER TABLE steps ADD COLUMN IF NOT EXISTS link text"] },

export type Migration = { id: string; statements: string[] };

const table = (name: string, columns: string) => `CREATE TABLE IF NOT EXISTS ${name} (${columns})`;

export const MIGRATIONS: Migration[] = [
  // The tables as they were when migrations began. "IF NOT EXISTS" adopts a database that already
  // has them, leaving its data alone.
  {
    id: "001-tables",
    statements: [
      table("paths", `id serial PRIMARY KEY, position_id text NOT NULL, team_id text NOT NULL,
        tier integer NOT NULL CHECK (tier BETWEEN 1 AND 5), published_at timestamptz,
        archived boolean NOT NULL DEFAULT false`),
      table("steps", `id serial PRIMARY KEY, owner_team_id text NOT NULL, title text NOT NULL,
        category text NOT NULL CHECK (category IN ('orientation','shadowing','skill','safety','milestone')),
        instructions text NOT NULL DEFAULT '', valid_months integer, archived boolean NOT NULL DEFAULT false`),
      table("path_steps", `path_id integer NOT NULL, step_id integer NOT NULL, position integer NOT NULL,
        checkpoint boolean NOT NULL DEFAULT false, PRIMARY KEY (path_id, step_id)`),
      table("assignments", `person_id text NOT NULL, path_id integer NOT NULL, assigned_by text NOT NULL,
        PRIMARY KEY (person_id, path_id)`),
      table("step_order", `person_id text NOT NULL, path_id integer NOT NULL, step_id integer NOT NULL,
        position integer NOT NULL, PRIMARY KEY (person_id, path_id, step_id)`),
      table("completions", `person_id text NOT NULL, step_id integer NOT NULL, signed_by text NOT NULL,
        signed_team_id text NOT NULL, signed_at timestamptz NOT NULL, PRIMARY KEY (person_id, step_id)`),
      table("cards", `person_id text NOT NULL, position_id text NOT NULL, tier integer NOT NULL,
        awarded_at timestamptz NOT NULL, reward_id integer NOT NULL, PRIMARY KEY (person_id, position_id, tier)`),
      table("checkpoints", `person_id text NOT NULL, path_id integer NOT NULL, step_id integer NOT NULL,
        reward_id integer NOT NULL, PRIMARY KEY (person_id, path_id, step_id)`),
      table("card_settings", `person_id text NOT NULL, position_id text NOT NULL, share_token text UNIQUE,
        frame text, PRIMARY KEY (person_id, position_id)`),
      table("xp_events", `id serial PRIMARY KEY, person_id text NOT NULL, amount integer NOT NULL,
        source_key text NOT NULL UNIQUE, reward_id integer NOT NULL`),
      table("rewards", `id serial PRIMARY KEY, person_id text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), opened_at timestamptz, extra jsonb`),
      table("awards", `person_id text NOT NULL, kind text NOT NULL, reward_id integer NOT NULL,
        PRIMARY KEY (person_id, kind)`),
      table("checkins", `person_id text NOT NULL, week text NOT NULL, PRIMARY KEY (person_id, week)`),
      "CREATE UNIQUE INDEX IF NOT EXISTS one_live_path ON paths (position_id, tier) WHERE NOT archived",
      // Versions of the app from before migrations erase everything unless they find this number.
      // It protects the data if someone rolls back to one.
      table("schema_version", "version integer NOT NULL"),
      "INSERT INTO schema_version (version) SELECT 3 WHERE NOT EXISTS (SELECT 1 FROM schema_version)",
    ],
  },
  // People who join while the app is running, since there's no Planning Center to add them to.
  {
    id: "002-demo-people",
    statements: [
      table("demo_people", `id serial PRIMARY KEY, first_name text NOT NULL, last_name text NOT NULL DEFAULT '',
        position_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()`),
    ],
  },
  // A week can be served, sat in a service, or both. Check-ins from before this were all serving.
  {
    id: "003-serve-and-sit",
    statements: [
      "ALTER TABLE checkins ADD COLUMN IF NOT EXISTS served boolean NOT NULL DEFAULT true",
      "ALTER TABLE checkins ADD COLUMN IF NOT EXISTS attended boolean NOT NULL DEFAULT false",
    ],
  },
  // Training for a whole team, or a group of its positions.
  {
    id: "004-team-paths",
    statements: [
      table("team_paths", `id serial PRIMARY KEY, team_id text NOT NULL, name text NOT NULL, family text,
        created_at timestamptz NOT NULL DEFAULT now()`),
    ],
  },
  // Positions a lead gives someone in the app, on top of what the invented Planning Center says.
  {
    id: "005-added-positions",
    statements: [
      table("added_positions", `person_id text NOT NULL, position_id text NOT NULL, added_by text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (person_id, position_id)`),
    ],
  },
];
