// The invented church in pco-data/ is what the app runs on, so broken data must block a deploy.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/db.ts";
import { DEMO_PEOPLE, DEMO_POSITIONS, DEMO_TEAMS } from "../src/demo.ts";
import { createDirectory, fullName } from "../src/directory.ts";
import { seedIfEmpty } from "../src/seed.ts";

const directory = createDirectory();

describe("mock Planning Center", () => {
  it("knows the demo people, their positions and who leads what", async () => {
    for (const id of Object.values(DEMO_PEOPLE)) expect(await directory.person(id)).toBeDefined();
    const held = (await directory.positionsOf(DEMO_PEOPLE.volunteer)).map((p) => p.id);
    expect(held).toEqual(expect.arrayContaining([DEMO_POSITIONS.camera3, DEMO_POSITIONS.audio]));
    const leadersOf = async (id: string) => (await directory.teams()).find((t) => t.id === id)!.leaderIds;
    expect(await leadersOf(DEMO_TEAMS.film)).toContain(DEMO_PEOPLE.filmLead);
    expect(await leadersOf(DEMO_TEAMS.production)).toContain(DEMO_PEOPLE.productionLead);
  });

  it("finds people by email and part of a name", async () => {
    const ava = await directory.findByEmail("Ava.Haddad@example.org");
    expect(ava?.id).toBe(DEMO_PEOPLE.volunteer);
    expect((await directory.search("ava had")).map(fullName)).toContain("Ava Haddad");
    expect(await directory.search("  ")).toEqual([]);
    expect(await directory.findByEmail("nobody@example.com")).toBeUndefined();
  });

  it("can load the sample data", async () => {
    const opened = await openDb(undefined, "memory://");
    expect(await seedIfEmpty({ db: opened.db, directory })).toBe(true);
    await opened.close();
  });

  it("leaves no way to call out from the app", () => {
    const src = new URL("../src/", import.meta.url);
    for (const file of readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"))) {
      expect(readFileSync(new URL(file, src), "utf8"), file).not.toMatch(/fetch\(|planningcenter|PCO_|node:https?/i);
    }
  });
});
