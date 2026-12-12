// Saved data has to survive restarts and updates.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { afterAll, describe, expect, it } from "vitest";
import { migrate, openDb } from "../src/db.ts";
import { MIGRATIONS } from "../src/migrations.ts";
import * as schema from "../src/schema.ts";

const dir = mkdtempSync(join(tmpdir(), "serve-ready-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const open = () => openDb(undefined, join(dir, "db"));
const titles = async (db: Awaited<ReturnType<typeof open>>["db"]) =>
  (await db.select().from(schema.steps)).map((s) => s.title);

describe("the database", () => {
  it("keeps what was saved across a restart", async () => {
    const first = await open();
    await first.db.insert(schema.steps).values({ ownerTeamId: "2", title: "My own step", category: "skill" });
    await first.close();

    const again = await open();
    expect(await titles(again.db)).toEqual(["My own step"]);
    await again.close();
  });

  it("adopts a database made before migrations without touching its data", async () => {
    const old = await open();
    await old.db.execute(sql`DROP TABLE migrations`);
    await old.close();

    const updated = await open();
    expect(await titles(updated.db)).toEqual(["My own step"]);
    expect((await updated.db.execute(sql`SELECT version FROM schema_version`)).rows).toEqual([{ version: 3 }]);
    await updated.close();
  });

  it("applies a new migration once, keeping the rows", async () => {
    const { db, close } = await open();
    const next = [...MIGRATIONS, { id: "test-add-column", statements: ["ALTER TABLE steps ADD COLUMN note text"] }];
    await migrate(db, next);
    await migrate(db, next); // adding the column twice would fail
    expect(await titles(db)).toEqual(["My own step"]);
    await close();
  });

  it("has every table and column the code expects", async () => {
    const { db, close } = await openDb(undefined, "memory://");
    const tables = Object.values(schema).filter((value) => is(value, PgTable)) as PgTable[];
    expect(tables.length).toBeGreaterThan(10);
    for (const table of tables) {
      await expect(db.select().from(table).limit(0), getTableName(table)).resolves.toEqual([]);
    }
    await close();
  });

  it("has no migration that erases anything", () => {
    const statements = MIGRATIONS.flatMap((m) => m.statements);
    for (const statement of statements) expect(statement).not.toMatch(/\b(DROP|TRUNCATE|DELETE|UPDATE)\b/i);
    expect(new Set(MIGRATIONS.map((m) => m.id)).size).toBe(MIGRATIONS.length);
  });
});
