// The invented church in pco-data/ is what the app runs on, so broken data must block a deploy.

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_PEOPLE, DEMO_POSITIONS, DEMO_TEAMS } from "../src/demo.ts";
import { createDirectory, fullName } from "../src/directory.ts";

const directory = createDirectory();

describe("mock Planning Center", () => {
  it("knows the demo people, the Production positions and who leads the team", async () => {
    for (const id of Object.values(DEMO_PEOPLE)) expect(await directory.person(id)).toBeDefined();
    const production = (await directory.positions()).filter((p) => p.teamId === DEMO_TEAMS.production);
    expect(production.map((p) => p.name)).toEqual([
      "Video Director",
      ...[1, 2, 3, 4, 5, 6].map((n) => `Camera ${n}`),
      ...[1, 2, 3].map((n) => `Graphics ${n}`),
    ]);
    const held = (await directory.positionsOf(DEMO_PEOPLE.volunteer)).map((p) => p.id);
    expect(held).toEqual(expect.arrayContaining([DEMO_POSITIONS.camera3, DEMO_POSITIONS.graphics1]));
    const team = (await directory.teams()).find((t) => t.id === DEMO_TEAMS.production)!;
    expect(team.leaderIds).toEqual([DEMO_PEOPLE.productionLead]);
  });

  it("finds people by email and part of a name", async () => {
    const ava = await directory.findByEmail("Ava.Haddad@example.org");
    expect(ava?.id).toBe(DEMO_PEOPLE.volunteer);
    expect((await directory.search("ava had")).map(fullName)).toContain("Ava Haddad");
    expect(await directory.search("  ")).toEqual([]);
    expect(await directory.findByEmail("nobody@example.com")).toBeUndefined();
  });

  it("leaves no way to call out from the app", () => {
    const src = new URL("../src/", import.meta.url);
    for (const file of readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"))) {
      expect(readFileSync(new URL(file, src), "utf8"), file).not.toMatch(/fetch\(|planningcenter|PCO_|node:https?/i);
    }
  });
});
