// The sample data, loaded from the real invented church. Broken data must block a deploy.

import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb } from "../src/db.ts";
import { DEMO_PEOPLE, DEMO_POSITIONS, DEMO_TEAMS } from "../src/demo.ts";
import { createDirectory, type Directory } from "../src/directory.ts";
import { openReward, signOff } from "../src/rewards.ts";
import * as schema from "../src/schema.ts";
import { seedIfEmpty } from "../src/seed.ts";
import { personView, positionStatuses } from "../src/view.ts";

const { volunteer, midway, multiTeam, veteran, lapsed, productionLead } = DEMO_PEOPLE;
const { camera3, graphics1 } = DEMO_POSITIONS;

let opened: Awaited<ReturnType<typeof openDb>>;
const directory = createDirectory();

beforeAll(async () => {
  opened = await openDb(undefined, "memory://");
});
afterAll(() => opened.close());

const tiersOf = async (personId: string) =>
  (await positionStatuses({ db: opened.db, directory }, personId)).map((p) => p.tier).sort();
const sealed = () => opened.db.select().from(schema.rewards).where(isNull(schema.rewards.openedAt));

describe("sample data", () => {
  it("leaves nothing behind when loading fails, so it can be retried", async () => {
    const broken: Directory = { ...directory, positionsOf: async () => { throw new Error("lookup failed"); } };
    await expect(seedIfEmpty({ db: opened.db, directory: broken })).rejects.toThrow("lookup failed");
    expect(await opened.db.select().from(schema.paths)).toHaveLength(0);
  });

  it("loads once", async () => {
    expect(await seedIfEmpty({ db: opened.db, directory })).toBe(true);
    expect(await seedIfEmpty({ db: opened.db, directory })).toBe(false);
  });

  it("publishes all five tiers for every Production position", async () => {
    const paths = (await opened.db.select().from(schema.paths).where(eq(schema.paths.teamId, DEMO_TEAMS.production)))
      .filter((p) => !p.positionId.startsWith("t")); // not the team path
    expect(paths).toHaveLength(10 * 5);
    expect(paths.every((p) => p.publishedAt)).toBe(true);
  });

  it("has veterans, people part way and newcomers", async () => {
    expect(await tiersOf(veteran)).toEqual([5, 5, 5, 5, 5, 5, 5]);
    expect((await tiersOf("1177")).filter((t) => t === 5)).toHaveLength(2);
    expect((await tiersOf("1132")).filter((t) => t === 5)).toHaveLength(2);
    expect(await tiersOf(midway)).toEqual([2, 3]);
    expect(new Set(await tiersOf("1090"))).toEqual(new Set([0])); // brand new, in two positions
    expect(await tiersOf("1009")).toEqual([0]);
  });

  it("has someone climbing on four teams at once", async () => {
    const statuses = await positionStatuses({ db: opened.db, directory }, multiTeam);
    expect(new Set(statuses.map((s) => s.teamName))).toEqual(new Set(["Production", "Celebration Kids", "Cafe", "Ushers"]));
    const tier = (name: string) => statuses.find((s) => s.positionName === name)!.tier;
    expect([tier("Usher"), tier("Cashier"), tier("Class Leader"), tier("Camera 5")]).toEqual([3, 1, 1, 2]);
  });

  it("has someone whose safety training has expired, and someone whose is about to", async () => {
    const statuses = await positionStatuses({ db: opened.db, directory }, lapsed);
    expect(statuses.map((s) => s.status)).toEqual(["Needs refresher"]);
    const soon = await positionStatuses({ db: opened.db, directory }, "1020");
    expect(soon.flatMap((p) => p.paths.flatMap((path) => path.steps.map((s) => s.status)))).toContain("expiring");
  });

  it("leaves only the demo volunteer with a sealed reward, holding a Graphics card", async () => {
    const waiting = await sealed();
    expect(waiting.map((r) => r.personId)).toEqual([volunteer]);
    const got = await openReward({ db: opened.db, directory }, volunteer, waiting[0]!.id);
    expect(got?.cards).toEqual([{ positionId: graphics1, tier: 1 }]);
    expect(got?.extra).toEqual({ kind: "sticker", name: "Golden headset" });
  });

  it("is one sign-off away from the demo volunteer's Camera 3 Bronze card", async () => {
    const [bronze] = await opened.db.select().from(schema.paths)
      .where(and(eq(schema.paths.positionId, camera3), eq(schema.paths.tier, 1)));
    const steps = await opened.db.select().from(schema.pathSteps).where(eq(schema.pathSteps.pathId, bronze!.id));
    const done = new Set((await opened.db.select().from(schema.completions)
      .where(eq(schema.completions.personId, volunteer))).map((c) => c.stepId));
    const open = steps.filter((s) => !done.has(s.stepId));
    expect(open).toHaveLength(1);

    const ctx = { db: opened.db, directory, drawExtra: () => null };
    const { rewardId } = await signOff(ctx,
      { personId: volunteer, pathId: bronze!.id, stepId: open[0]!.stepId, signerId: productionLead });
    expect((await openReward(ctx, volunteer, rewardId!))?.cards).toEqual([{ positionId: camera3, tier: 1 }]);
  });

  // Last, because it rewrites the veteran's history to look like an older database.
  it("tops up an older database with the camera set, once, without resetting it", async () => {
    await opened.db.execute(sql`DELETE FROM migrations WHERE id = 'sample-camera-set'`);
    const mine = eq(schema.completions.personId, veteran);
    await opened.db.delete(schema.cards).where(eq(schema.cards.personId, veteran));
    await opened.db.delete(schema.completions).where(mine);
    await opened.db.delete(schema.xpEvents).where(eq(schema.xpEvents.personId, veteran));
    const others = (await opened.db.select().from(schema.completions)).length;

    expect(await seedIfEmpty({ db: opened.db, directory })).toBe(false);
    expect(await tiersOf(veteran)).toEqual(expect.arrayContaining([5, 5, 5, 5]));
    const loaded = await opened.db.select().from(schema.completions);
    expect(loaded.filter((c) => c.personId !== veteran)).toHaveLength(others);

    await seedIfEmpty({ db: opened.db, directory });
    expect(await opened.db.select().from(schema.completions)).toHaveLength(loaded.length);
  });

  it("never brings back a sign-off a lead has since removed", async () => {
    await opened.db.delete(schema.cards).where(eq(schema.cards.personId, veteran));
    await opened.db.delete(schema.completions).where(eq(schema.completions.personId, veteran));
    await seedIfEmpty({ db: opened.db, directory }); // as on a restart
    expect(await opened.db.select().from(schema.completions)
      .where(eq(schema.completions.personId, veteran))).toHaveLength(0);
  });

  it("has a showcase with a card of every rank, all of Production at Diamond, past level 20", async () => {
    const view = await personView({ db: opened.db, directory }, (await directory.person(DEMO_PEOPLE.showcase))!);
    expect(view.level).toBeGreaterThanOrEqual(20);
    expect(new Set(view.cards.map((c) => c.tier))).toEqual(new Set([1, 2, 3, 4, 5]));
    const production = view.cards.filter((c) => c.teamName === "Production");
    expect(production.map((c) => c.tier)).toEqual(Array(10).fill(5));
    expect(new Set(view.cards.map((c) => c.teamName)).size).toBe(5);
    expect(view.snowflakes.length).toBeGreaterThanOrEqual(2);
    expect(view.awards).toHaveLength(4);
    expect(view.waiting).toEqual([]);
  });
});
